import {
  aliBalance, aliSentTotal, formatDate, formatMoney, overviewRows,
  regularCost, sortedTabs,
} from './calculations';
import type { AppData, BackupMeta, ChangeLog, Settings } from './types';

/* ------------------------------------------------------------------ */
/* Hardcoded personal settings                                         */
/* ------------------------------------------------------------------ */

/** Public OAuth client ID. Paste it here, or set VITE_GOOGLE_CLIENT_ID. */
const HARDCODED_CLIENT_ID = '';
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || HARDCODED_CLIENT_ID;

export const NOTIFY_EMAIL = 'ahmad.abu.siam.pro@gmail.com';
export const FOLDER_NAME = 'Finishing Tracker Backups';

const BACKUP_PREFIX = 'finishing-tracker-';
const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
].join(' ');
const API = 'https://www.googleapis.com';
const GIS_SCRIPT = 'https://accounts.google.com/gsi/client';

const TOKEN_KEY = 'ft_google_token';
const GRANT_KEY = 'ft_google_granted';
const FOLDER_KEY = 'ft_google_folder_id';
const MOCK_KEY = 'ft_google_mock_backups';
const MAIL_KEY_PREFIX = 'ft_mail_count_';
const MAX_MAILS_PER_DAY = 20;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type GoogleAuthState = 'mock' | 'signed-out' | 'connected';

interface StoredToken {
  value: string;
  expiresAt: number;
}

interface DriveFile {
  id: string;
  name?: string;
  createdTime?: string;
  date?: string;
  webViewLink?: string;
}

export interface GoogleSaveResult {
  mock: boolean;
  fileId: string;
  url: string;
  emailed: boolean;
  emailError?: string;
}

export interface GoogleListResult {
  mock: boolean;
  backups: BackupMeta[];
}

export interface GoogleGetResult {
  mock: boolean;
  data: AppData;
}

export class GoogleAuthRequiredError extends Error {
  constructor() {
    super('سجّل الدخول إلى Google لتفعيل النسخ والإيميل');
    this.name = 'GoogleAuthRequiredError';
  }
}

export function isAuthRequiredError(error: unknown): boolean {
  return error instanceof GoogleAuthRequiredError;
}

/* ------------------------------------------------------------------ */
/* Tiny safe storage helpers                                           */
/* ------------------------------------------------------------------ */

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private browsing / storage disabled */
  }
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Sign-in / access token (Google Identity Services, no client secret)  */
/* ------------------------------------------------------------------ */

function readToken(): StoredToken | null {
  const raw = safeGet(TOKEN_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredToken;
    if (typeof parsed.value === 'string' && typeof parsed.expiresAt === 'number') return parsed;
  } catch {
    /* ignore malformed token */
  }
  return null;
}

function validToken(): string | null {
  const token = readToken();
  return token && token.expiresAt > Date.now() + 60000 ? token.value : null;
}

function writeToken(value: string, expiresAt: number): void {
  safeSet(TOKEN_KEY, JSON.stringify({ value, expiresAt } satisfies StoredToken));
}

function clearToken(): void {
  safeRemove(TOKEN_KEY);
}

const authListeners = new Set<(state: GoogleAuthState) => void>();

export function getGoogleAuthState(): GoogleAuthState {
  if (!CLIENT_ID) return 'mock';
  return validToken() ? 'connected' : 'signed-out';
}

export function subscribeGoogleAuth(fn: (state: GoogleAuthState) => void): () => void {
  authListeners.add(fn);
  fn(getGoogleAuthState());
  return () => authListeners.delete(fn);
}

function emitAuth(): void {
  const state = getGoogleAuthState();
  authListeners.forEach((fn) => fn(state));
}

let gisPromise: Promise<any> | null = null;

function loadGis(): Promise<any> {
  const win = window as any;
  if (win.google?.accounts?.oauth2) return Promise.resolve(win.google);
  if (gisPromise) return gisPromise;

  gisPromise = new Promise<any>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT}"]`);
    const script = existing || document.createElement('script');
    if (!existing) {
      script.src = GIS_SCRIPT;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    const done = () => {
      if (win.google?.accounts?.oauth2) resolve(win.google);
      else reject(new Error('تعذر تحميل Google Identity Services'));
    };
    script.addEventListener('load', done, { once: true });
    script.addEventListener('error', () => reject(new Error('تعذر تحميل Google Identity Services')), { once: true });
    if (win.google?.accounts?.oauth2) done();
  }).catch((error) => {
    gisPromise = null;
    throw error;
  });

  return gisPromise;
}

let tokenPromise: Promise<string> | null = null;

function requestToken(prompt: '' | 'consent'): Promise<string> {
  if (tokenPromise) return tokenPromise;
  tokenPromise = (async () => {
    if (!CLIENT_ID) throw new Error('أضف Google OAuth Client ID في src/google.ts أو .env.local');
    const google = await loadGis();
    return new Promise<string>((resolve, reject) => {
      try {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID,
          scope: SCOPES,
          callback: (response: any) => {
            if (response?.error) {
              reject(new Error(String(response.error_description || response.error)));
              return;
            }
            if (!response?.access_token) {
              reject(new Error('لم يتم الحصول على رمز وصول من Google'));
              return;
            }
            const seconds = Number(response.expires_in) || 3600;
            writeToken(response.access_token, Date.now() + seconds * 1000);
            safeSet(GRANT_KEY, '1');
            emitAuth();
            resolve(response.access_token);
          },
        });
        client.requestAccessToken({ prompt });
      } catch (error) {
        reject(error);
      }
    });
  })().finally(() => {
    tokenPromise = null;
  });
  return tokenPromise;
}

async function getAccessToken(interactive: boolean): Promise<string> {
  const cached = validToken();
  if (cached) return cached;

  const previouslyGranted = safeGet(GRANT_KEY) === '1';
  if (!previouslyGranted) {
    if (!interactive) throw new GoogleAuthRequiredError();
    return requestToken('consent');
  }

  try {
    return await requestToken('');
  } catch (error) {
    if (interactive) return requestToken('consent');
    throw new GoogleAuthRequiredError();
  }
}

export async function signInGoogle(): Promise<string> {
  return requestToken('consent');
}

export function signOutGoogle(): void {
  const token = readToken()?.value;
  clearToken();
  safeRemove(GRANT_KEY);
  emitAuth();
  const google = (window as any).google;
  if (token && google?.accounts?.oauth2?.revoke) {
    try {
      google.accounts.oauth2.revoke(token, () => undefined);
    } catch {
      /* ignore revoke errors; local token is already cleared */
    }
  }
}

export function isGoogleConfigured(): boolean {
  return Boolean(CLIENT_ID);
}

/* ------------------------------------------------------------------ */
/* Google API helpers                                                  */
/* ------------------------------------------------------------------ */

async function apiFetch(path: string, init: RequestInit, token: string, retry = true): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${API}${path}`, { ...init, headers });

  if (response.status === 401 && retry) {
    clearToken();
    emitAuth();
    const fresh = await getAccessToken(false);
    return apiFetch(path, init, fresh, false);
  }
  if (!response.ok) {
    let detail = '';
    try {
      detail = (await response.clone().text()).slice(0, 200);
    } catch {
      /* ignore */
    }
    throw new Error(`Google API (${response.status}) ${detail}`.trim());
  }
  return response;
}

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function dayStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

async function ensureFolder(token: string): Promise<string> {
  const stored = safeGet(FOLDER_KEY);
  if (stored) {
    try {
      const check = await apiFetch(`/drive/v3/files/${encodeURIComponent(stored)}?fields=id`, {}, token, false);
      if (check.ok) return stored;
    } catch {
      safeRemove(FOLDER_KEY);
    }
  }

  const query = `name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const search = await apiFetch(
    `/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id)&pageSize=1`,
    {},
    token,
  );
  const found = (await search.json()) as { files?: DriveFile[] };
  if (found.files?.[0]?.id) {
    safeSet(FOLDER_KEY, found.files[0].id);
    return found.files[0].id;
  }

  const create = await apiFetch('/drive/v3/files?fields=id,name,webViewLink', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  }, token);
  const created = (await create.json()) as DriveFile;
  if (!created.id) throw new Error('لم يتم إنشاء مجلد Google Drive');
  safeSet(FOLDER_KEY, created.id);
  return created.id;
}

async function saveDriveBackup(token: string, data: AppData): Promise<DriveFile> {
  const folderId = await ensureFolder(token);
  const name = `${BACKUP_PREFIX}${stamp()}.json`;
  const metadata = { name, parents: [folderId], mimeType: 'application/json' };
  const boundary = `ft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(data),
    `--${boundary}--`,
    '',
  ].join('\r\n');

  const response = await apiFetch(
    '/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime,webViewLink',
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    },
    token,
  );
  const file = (await response.json()) as DriveFile;
  if (!file.id) throw new Error('لم يتم حفظ النسخة في Google Drive');
  return { ...file, name: file.name || name, date: file.createdTime || new Date().toISOString() };
}

async function listDriveBackups(token: string): Promise<BackupMeta[]> {
  const folderId = await ensureFolder(token);
  const query = `'${folderId}' in parents and name starts with '${BACKUP_PREFIX}' and trashed = false`;
  const response = await apiFetch(
    `/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,createdTime,webViewLink)&orderBy=createdTime%20desc&pageSize=50`,
    {},
    token,
  );
  const result = (await response.json()) as { files?: DriveFile[] };
  return (result.files || []).map((file) => ({
    id: file.id,
    name: file.name || file.id,
    date: file.createdTime || '',
    url: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
  }));
}

async function getDriveBackup(token: string, id: string): Promise<AppData> {
  const response = await apiFetch(`/drive/v3/files/${encodeURIComponent(id)}?alt=media`, {}, token);
  return (await response.json()) as AppData;
}

/* ------------------------------------------------------------------ */
/* Email report                                                        */
/* ------------------------------------------------------------------ */

export function escapeHtml(value: unknown): string {
  const map: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  };
  return String(value ?? '').replace(/[&<>"']/g, (ch) => map[ch]);
}

function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function base64UrlUtf8(value: string): string {
  return base64Utf8(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function buildReport(data: AppData, change: ChangeLog | null, backupUrl: string) {
  const currency = data.settings?.currency;
  const money = (value: number) => formatMoney(value, currency);
  const time = new Date().toLocaleString('ar-JO');
  const regular = regularCost(data);
  const sent = aliSentTotal(data);
  const balance = aliBalance(data);
  const lastChange = change?.summary || '—';

  const plain = [
    'تقرير متتبع تكاليف التشطيب',
    `الوقت: ${time}`,
    `إجمالي التكاليف: ${money(regular)}`,
    `المرسل لعلي: ${money(sent)}`,
    `رصيد علي: ${money(balance)}`,
    `آخر تغيير: ${lastChange}`,
    backupUrl ? `نسخة احتياطية: ${backupUrl}` : '',
  ].filter(Boolean).join('\n');

  let html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#0f172a">';
  html += `<h2>تقرير تكاليف التشطيب</h2><p>الوقت: ${escapeHtml(time)}</p>`;
  html += '<table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>البند</th><th>القيمة</th></tr>';
  html += `<tr><td>إجمالي التكاليف</td><td>${escapeHtml(money(regular))}</td></tr>`;
  html += `<tr><td>المرسل لعلي</td><td>${escapeHtml(money(sent))}</td></tr>`;
  html += `<tr><td>رصيد علي</td><td>${escapeHtml(money(balance))}</td></tr>`;
  html += `<tr><td>آخر تغيير</td><td>${escapeHtml(lastChange)}</td></tr>`;
  html += '</table>';

  html += '<h3>التبويبات</h3><table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>التبويب</th><th>عدد العناصر</th><th>المجموع</th></tr>';
  for (const row of overviewRows(data)) {
    html += `<tr><td>${escapeHtml(row.name)}</td><td>${row.count}</td><td>${escapeHtml(money(row.total))}</td></tr>`;
  }
  html += '</table>';

  for (const tab of sortedTabs(data)) {
    const rows = data.items.filter((item) => item.tabId === tab.id);
    html += `<h3>${escapeHtml(tab.name)}</h3><table border="1" cellpadding="5" style="border-collapse:collapse">`;
    html += '<tr><th>التاريخ</th><th>المبلغ</th><th>الملاحظة</th></tr>';
    for (const item of rows) {
      html += `<tr><td>${escapeHtml(formatDate(item.date))}</td><td>${escapeHtml(money(item.cost))}</td><td>${escapeHtml(item.note)}</td></tr>`;
    }
    html += '</table>';
  }
  if (backupUrl) html += `<p>نسخة احتياطية: <a href="${escapeHtml(backupUrl)}">Google Drive</a></p>`;
  html += '</div>';

  return {
    subject: `تقرير التشطيب - ${money(balance)}`,
    plain,
    html,
  };
}

export function buildRawEmail(to: string, subject: string, plain: string, html: string): string {
  const boundary = `ftMail_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  const encodedSubject = `=?UTF-8?B?${base64Utf8(subject)}?=`;
  const message = [
    'From: me',
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Utf8(plain),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Utf8(html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
  return base64UrlUtf8(message);
}

function shouldEmail(settings: Settings | undefined): boolean {
  if (settings?.emailCap === false) return true;
  const key = `${MAIL_KEY_PREFIX}${dayStamp()}`;
  const count = Number(safeGet(key) || 0);
  if (count >= MAX_MAILS_PER_DAY) return false;
  safeSet(key, String(count + 1));
  return true;
}

async function sendReport(
  token: string,
  data: AppData,
  change: ChangeLog | null,
  backupUrl: string,
): Promise<boolean> {
  if (!shouldEmail(data.settings)) return false;
  const report = buildReport(data, change, backupUrl);
  const raw = buildRawEmail(NOTIFY_EMAIL, report.subject, report.plain, report.html);
  await apiFetch('/gmail/v1/users/me/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw }),
  }, token);
  return true;
}

/* ------------------------------------------------------------------ */
/* Local mock (used until a client ID is configured)                    */
/* ------------------------------------------------------------------ */

interface MockBackup extends BackupMeta {
  data: AppData;
}

function readMock(): MockBackup[] {
  try {
    const parsed = JSON.parse(safeGet(MOCK_KEY) || '[]');
    return Array.isArray(parsed) ? (parsed as MockBackup[]) : [];
  } catch {
    return [];
  }
}

function writeMock(list: MockBackup[]): void {
  safeSet(MOCK_KEY, JSON.stringify(list.slice(-50)));
}

function mockSave(data: AppData, _change: ChangeLog | null): GoogleSaveResult {
  const list = readMock();
  const id = `local-${Date.now()}-${list.length}`;
  const backup: MockBackup = {
    id,
    name: `${BACKUP_PREFIX}${stamp()}.json`,
    date: new Date().toISOString(),
    url: '',
    data,
  };
  writeMock([...list, backup]);
  console.log(`[google-mock] backup saved: ${backup.name}`);
  console.log(`[google-mock] report email would be sent to ${NOTIFY_EMAIL}`);
  return { mock: true, fileId: id, url: '', emailed: true };
}

function mockList(): GoogleListResult {
  return {
    mock: true,
    backups: readMock().slice(-50).reverse().map(({ data: _data, ...meta }) => meta),
  };
}

function mockGet(id: string): GoogleGetResult | null {
  const found = readMock().find((backup) => backup.id === id);
  return found ? { mock: true, data: found.data } : null;
}

/* ------------------------------------------------------------------ */
/* Public high-level API                                               */
/* ------------------------------------------------------------------ */

export async function googleSave(
  data: AppData,
  change: ChangeLog | null,
  interactive = false,
): Promise<GoogleSaveResult> {
  if (!CLIENT_ID) return mockSave(data, change);

  const token = await getAccessToken(interactive);
  const file = await saveDriveBackup(token, data);
  let emailed = false;
  let emailError = '';
  try {
    emailed = await sendReport(token, data, change, file.webViewLink || '');
    if (emailed) console.info(`[gmail] report sent to ${NOTIFY_EMAIL}`);
    else console.info('[gmail] report skipped (daily email cap reached)');
  } catch (error) {
    emailError = error instanceof Error ? error.message : String(error);
    console.error('[gmail] report failed:', emailError);
  }
  return {
    mock: false,
    fileId: file.id,
    url: file.webViewLink || '',
    emailed,
    ...(emailError ? { emailError } : {}),
  };
}

export async function googleList(interactive = false): Promise<GoogleListResult> {
  if (!CLIENT_ID) return mockList();
  const token = await getAccessToken(interactive);
  return { mock: false, backups: await listDriveBackups(token) };
}

export async function googleGet(id: string, interactive = false): Promise<GoogleGetResult> {
  if (!CLIENT_ID) {
    const result = mockGet(id);
    if (!result) throw new Error('النسخة غير موجودة في الوضع التجريبي');
    return result;
  }
  const token = await getAccessToken(interactive);
  return { mock: false, data: await getDriveBackup(token, id) };
}

import type { AppData, ChangeLog, Settings } from './types';
import { getBackup as readBackup, listBackups as readBackups, saveBackup } from './backups';
import { buildReport } from './report';

export interface SyncStatus {
  state: 'idle' | 'saving' | 'saving-now' | 'saved' | 'error' | 'offline';
  message?: string;
  at?: string;
}

const PENDING_KEY = 'ft_pending_change';
const MAIL_KEY_PREFIX = 'ft_mail_count_';
const MAX_MAILS_PER_DAY = 20;

let status: SyncStatus = { state: 'idle' };
const listeners = new Set<(s: SyncStatus) => void>();
let getData: (() => AppData) | null = null;
let getChange: (() => ChangeLog | null) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let pending: ChangeLog | null = null;
let retries = 0;
let inFlight = false;

function emit(next: SyncStatus) {
  status = next;
  listeners.forEach((fn) => fn(next));
}

export function getSyncStatus(): SyncStatus {
  return status;
}

export function subscribeSync(fn: (s: SyncStatus) => void): () => void {
  listeners.add(fn);
  fn(status);
  return () => listeners.delete(fn);
}

function readPending(): ChangeLog | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as ChangeLog) : null;
  } catch {
    return null;
  }
}

function writePending(change: ChangeLog | null) {
  try {
    if (change) localStorage.setItem(PENDING_KEY, JSON.stringify(change));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* storage may be disabled; in-memory still works */
  }
}

function dayStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

function shouldEmail(settings: Settings | undefined): boolean {
  if (settings?.emailCap === false) return true;
  const key = `${MAIL_KEY_PREFIX}${dayStamp()}`;
  let count = 0;
  try {
    count = Number(localStorage.getItem(key) || 0);
    if (count >= MAX_MAILS_PER_DAY) return false;
    localStorage.setItem(key, String(count + 1));
  } catch {
    /* ignore storage errors and still send */
  }
  return true;
}

export function initSync(dataFn: () => AppData, changeFn: () => ChangeLog | null) {
  getData = dataFn;
  getChange = changeFn;
  pending = readPending();
  window.addEventListener('online', () => void flush());
  if (pending) scheduleSync(pending, 1000);
}

export function scheduleSync(change: ChangeLog, delay = 12000) {
  pending = change;
  writePending(change);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
  emit({ state: 'saving', message: 'سيتم الحفظ والإرسال بعد قليل' });
}

async function callApi(report: ReturnType<typeof buildReport>): Promise<{ ok?: boolean; mock?: boolean; error?: string }> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ report }),
  });
  if (!res.ok) throw new Error(`فشل الاتصال بالخادم (${res.status})`);
  const json = (await res.json()) as { ok?: boolean; mock?: boolean; error?: string };
  if (json.ok === false) throw new Error(String(json.error || 'فشل إرسال التقرير'));
  return json;
}

export async function flush(now = false): Promise<boolean> {
  if (inFlight || !getData) return false;
  if (navigator.onLine === false) {
    emit({ state: 'offline', message: 'لا يوجد اتصال — التغييرات محفوظة محلياً وستُرسل لاحقاً' });
    return false;
  }
  if (now && retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  inFlight = true;
  const data = getData();
  const currentChange = pending || getChange?.() || null;
  try {
    saveBackup(data);
    const emailAllowed = shouldEmail(data.settings);
    let mock = false;
    if (emailAllowed) {
      const result = await callApi(buildReport(data, currentChange));
      mock = Boolean(result.mock);
    }
    pending = null;
    writePending(null);
    retries = 0;
    const message = !emailAllowed
      ? 'تم الحفظ محلياً — تم تجاوز الإيميل (الحد اليومي)'
      : mock
        ? 'تم الحفظ محلياً — الإيميل مُسجّل في console فقط (أضف App Password)'
        : 'تم الحفظ محلياً وإرسال التقرير إلى البريد';
    emit({ state: 'saved', at: new Date().toISOString(), message });
    return true;
  } catch (error) {
    emit({ state: 'error', message: error instanceof Error ? error.message : String(error) });
    const delay = Math.min(30000 * Math.pow(2, retries), 300000);
    retries += 1;
    retryTimer = setTimeout(() => void flush(), delay);
    return false;
  } finally {
    inFlight = false;
  }
}

export function listBackups(_interactive = false): ReturnType<typeof readBackups> {
  return readBackups();
}

export function getBackup(id: string, _interactive = false): AppData {
  return readBackup(id);
}

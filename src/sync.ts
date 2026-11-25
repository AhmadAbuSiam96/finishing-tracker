import type { AppData, ChangeLog } from './types';

export interface SyncStatus {
  state: 'idle' | 'saving' | 'saving-now' | 'saved' | 'error' | 'offline';
  message?: string;
  at?: string;
}

const PENDING_KEY = 'ft_pending_change';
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
  emit({ state: 'saving', message: 'سيتم الحفظ في Drive وإرسال البريد بعد قليل' });
}

async function callApi(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`فشل الاتصال بالخادم (${res.status})`);
  const json = (await res.json()) as Record<string, unknown>;
  if (json.ok === false) throw new Error(String(json.error || 'فشل المزامنة'));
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
  const currentChange = pending || getChange?.() || null;
  try {
    const result = await callApi({ action: 'save', data: getData(), change: currentChange });
    pending = null;
    writePending(null);
    retries = 0;
    emit({
      state: 'saved',
      at: new Date().toISOString(),
      message: result.mock
        ? 'تم الحفظ في الوضع التجريبي محلياً — لم يُرسل إلى Google'
        : 'تم الحفظ في Google Drive وإرسال التقرير',
    });
    return true;
  } catch (err) {
    emit({ state: 'error', message: err instanceof Error ? err.message : String(err) });
    const delay = Math.min(30000 * Math.pow(2, retries), 300000);
    retries += 1;
    retryTimer = setTimeout(() => void flush(), delay);
    return false;
  } finally {
    inFlight = false;
  }
}

export async function listBackups(): Promise<Array<{ id: string; name: string; date: string; url: string }>> {
  const res = await callApi({ action: 'list' });
  return (res.backups || []) as Array<{ id: string; name: string; date: string; url: string }>;
}

export async function getBackup(id: string): Promise<AppData> {
  const res = await callApi({ action: 'get', id });
  return res.data as AppData;
}

export async function ping(): Promise<boolean> {
  try {
    await callApi({ action: 'ping' });
    return true;
  } catch {
    return false;
  }
}

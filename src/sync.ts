import type { AppData, ChangeLog } from './types';
import { googleGet, googleList, googleSave, isAuthRequiredError } from './google';

export interface SyncStatus {
  state: 'idle' | 'saving' | 'saving-now' | 'saved' | 'error' | 'offline' | 'needs-auth';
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

/** `now` means the user pressed the sync button, so Google may show a sign-in popup. */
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
    const result = await googleSave(getData(), currentChange, now);
    pending = null;
    writePending(null);
    retries = 0;
    const message = result.mock
      ? 'تم الحفظ في الوضع التجريبي محلياً — لم يُرسل إلى Google'
      : result.emailError
        ? `تم الحفظ في Google Drive؛ تعذر إرسال الإيميل: ${result.emailError}`
        : result.emailed
          ? 'تم الحفظ في Google Drive وإرسال التقرير'
          : 'تم الحفظ في Google Drive — تم تجاوز الإيميل (الحد اليومي)';
    emit({ state: 'saved', at: new Date().toISOString(), message });
    return true;
  } catch (error) {
    if (isAuthRequiredError(error)) {
      emit({ state: 'needs-auth', message: error instanceof Error ? error.message : String(error) });
      return false;
    }
    emit({ state: 'error', message: error instanceof Error ? error.message : String(error) });
    const delay = Math.min(30000 * Math.pow(2, retries), 300000);
    retries += 1;
    retryTimer = setTimeout(() => void flush(), delay);
    return false;
  } finally {
    inFlight = false;
  }
}

export async function listBackups(interactive = false): Promise<Array<{ id: string; name: string; date: string; url: string }>> {
  const result = await googleList(interactive);
  if (!interactive && status.state === 'needs-auth') emit({ state: 'needs-auth' });
  return result.backups;
}

export async function getBackup(id: string, interactive = false): Promise<AppData> {
  const result = await googleGet(id, interactive);
  return result.data;
}

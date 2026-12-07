import type { AppData, DocPhoto, Item, Tab, Tombstone } from './types';

/**
 * Shared multi-user state. The server keeps one document:
 *   { data, revision, updatedAt }
 * Every client merges that document with its own local data, so two devices
 * editing different tabs never erase each other. Deletions are kept as
 * tombstones so an old copy cannot resurrect a deleted tab or item.
 *
 * The module is deliberately independent from the email sync in sync.ts.
 */

export interface SharedState {
  data: AppData;
  revision: number;
  updatedAt: string;
}

export type SharedStatusState = 'connecting' | 'live' | 'error' | 'offline';

export interface SharedStatus {
  state: SharedStatusState;
  message?: string;
  at?: string;
}

const POLL_MS = 3000;
const PUSH_DELAY = 700;
const MAX_TOMBSTONES = 5000;
const REQUEST_TIMEOUT = 10000;

let getData: (() => AppData) | null = null;
let applyData: ((data: AppData) => void) | null = null;
let revision = 0;
let started = false;
let inFlight = false;
let pushWanted = false;
let pushTimer: number | null = null;
let status: SharedStatus = { state: 'connecting' };
const listeners = new Set<(s: SharedStatus) => void>();

function emit(next: SharedStatus) {
  status = next;
  listeners.forEach((fn) => fn(next));
}

export function getSharedStatus(): SharedStatus {
  return status;
}

export function subscribeShared(fn: (s: SharedStatus) => void): () => void {
  listeners.add(fn);
  fn(status);
  return () => {
    listeners.delete(fn);
  };
}

function time(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** JSON with sorted object keys, so two equal documents always match. */
export function stableStringify(value: unknown): string {
  const seen = new WeakSet<object>();
  const walk = (input: unknown): unknown => {
    if (input === null || typeof input !== 'object') return input;
    if (seen.has(input as object)) return null;
    seen.add(input as object);
    if (Array.isArray(input)) return input.map(walk);
    const record = input as Record<string, unknown>;
    return Object.keys(record)
      .sort()
      .reduce<Record<string, unknown>>((out, key) => {
        out[key] = walk(record[key]);
        return out;
      }, {});
  };
  return JSON.stringify(walk(value));
}

/** Shared part only; per-device settings (theme, â€¦) are never sent back. */
export function sharedSignature(data: AppData): string {
  return stableStringify({
    tabs: data.tabs,
    items: data.items,
    docs: data.docs ?? [],
    changeLog: data.changeLog,
    tombstones: data.tombstones ?? [],
  });
}

function pickNewer<T>(a: T, b: T, stamp: (value: T) => string | undefined): T {
  const ta = time(stamp(a));
  const tb = time(stamp(b));
  if (ta !== tb) return ta > tb ? a : b;
  // Deterministic tie-break: every client chooses the same version.
  return stableStringify(a) >= stableStringify(b) ? a : b;
}

function tombstoneDeleted(entry: Tombstone): boolean {
  return entry.deleted !== false;
}

export function mergeTombstones(a: Tombstone[] = [], b: Tombstone[] = []): Tombstone[] {
  const map = new Map<string, Tombstone>();
  for (const entry of [...a, ...b]) {
    if (!entry || !entry.id || (entry.kind !== 'tab' && entry.kind !== 'item' && entry.kind !== 'doc')) continue;
    const key = `${entry.kind}:${entry.id}`;
    const previous = map.get(key);
    const marker: Tombstone = {
      id: entry.id,
      kind: entry.kind,
      at: entry.at || new Date(0).toISOString(),
      deleted: tombstoneDeleted(entry),
    };
    if (!previous) {
      map.set(key, marker);
      continue;
    }
    const delta = time(marker.at) - time(previous.at);
    // Same timestamp: a deletion wins, so a restore never hides a real delete.
    if (delta > 0 || (delta === 0 && tombstoneDeleted(marker) && !tombstoneDeleted(previous))) {
      map.set(key, marker);
    }
  }
  return [...map.values()]
    .sort((x, y) => time(y.at) - time(x.at) || `${x.kind}:${x.id}`.localeCompare(`${y.kind}:${y.id}`))
    .slice(0, MAX_TOMBSTONES);
}

/**
 * Merge two documents. Tabs and items use their own `updatedAt`; the newest
 * version wins. A tombstone always wins, so deletions stay deleted.
 */
export function mergeData(local: AppData, remote: AppData): AppData {
  const tombstones = mergeTombstones(local.tombstones, remote.tombstones);
  const deadTabs = new Set(
    tombstones.filter((t) => t.kind === 'tab' && tombstoneDeleted(t)).map((t) => t.id),
  );
  const deadItems = new Set(
    tombstones.filter((t) => t.kind === 'item' && tombstoneDeleted(t)).map((t) => t.id),
  );
  const deadDocs = new Set(
    tombstones.filter((t) => t.kind === 'doc' && tombstoneDeleted(t)).map((t) => t.id),
  );

  const tabs = new Map<string, Tab>();
  for (const tab of [...(local.tabs || []), ...(remote.tabs || [])]) {
    if (!tab?.id || deadTabs.has(tab.id)) continue;
    const previous = tabs.get(tab.id);
    tabs.set(tab.id, previous ? pickNewer(previous, tab, (t) => t.updatedAt) : tab);
  }
  const orderedTabs = [...tabs.values()]
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ar'))
    .map((tab, index) => (tab.order === index ? tab : { ...tab, order: index }));
  const liveTabs = new Set(orderedTabs.map((tab) => tab.id));

  const items = new Map<string, Item>();
  for (const item of [...(local.items || []), ...(remote.items || [])]) {
    if (!item?.id || deadItems.has(item.id) || !liveTabs.has(item.tabId)) continue;
    const previous = items.get(item.id);
    items.set(item.id, previous ? pickNewer(previous, item, (i) => i.updatedAt) : item);
  }

  const docs = new Map<string, DocPhoto>();
  for (const doc of [...(local.docs || []), ...(remote.docs || [])]) {
    if (!doc?.id || deadDocs.has(doc.id) || !liveTabs.has(doc.tabId)) continue;
    const previous = docs.get(doc.id);
    docs.set(doc.id, previous ? pickNewer(previous, doc, (d) => d.updatedAt) : doc);
  }

  const changeLog = new Map<string, AppData['changeLog'][number]>();
  for (const entry of [...(local.changeLog || []), ...(remote.changeLog || [])]) {
    if (!entry?.id) continue;
    const previous = changeLog.get(entry.id);
    changeLog.set(entry.id, previous ? pickNewer(previous, entry, (c) => c.at) : entry);
  }
  const log = [...changeLog.values()]
    .sort((a, b) => time(b.at) - time(a.at) || a.id.localeCompare(b.id))
    .slice(0, 300);

  return {
    ...local,
    version: Math.max(local.version || 0, remote.version || 0),
    // Settings stay per device (theme, mail limit).
    settings: local.settings,
    tabs: orderedTabs,
    items: [...items.values()].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    ),
    docs: [...docs.values()].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    ),
    changeLog: log,
    tombstones,
  };
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    return await fetch(path, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readState(): Promise<SharedState | null> {
  const res = await request('/api/state', {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`state ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) throw new Error('state unsupported');
  const json = (await res.json()) as { ok?: boolean; state?: SharedState | null; error?: string };
  if (json.ok === false) throw new Error(json.error || 'state error');
  if (!json.state || !json.state.data) return null;
  return {
    data: json.state.data,
    revision: Number(json.state.revision) || 0,
    updatedAt: String(json.state.updatedAt || ''),
  };
}

interface WriteResult {
  ok: boolean;
  state?: SharedState;
  conflict?: boolean;
  error?: string;
}

async function writeState(data: AppData, baseRevision: number): Promise<WriteResult> {
  const res = await request('/api/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseRevision, data }),
  });
  const json = (await res.json().catch(() => null)) as WriteResult | null;
  if (!json) throw new Error(`state ${res.status}`);
  if (res.status === 409 && json.state) return { ok: false, conflict: true, state: json.state };
  if (!res.ok) throw new Error(json.error || `state ${res.status}`);
  if (json.ok === false) return { ok: false, conflict: Boolean(json.conflict), state: json.state, error: json.error };
  return json;
}

function offline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

async function pull(): Promise<void> {
  if (!getData || inFlight) return;
  if (offline()) {
    emit({ state: 'offline' });
    return;
  }
  inFlight = true;
  try {
    const remote = await readState();
    if (!remote) {
      emit({ state: 'connecting' });
      pushWanted = true;
      return;
    }
    revision = remote.revision;
    const local = getData();
    const merged = mergeData(local, remote.data);
    if (sharedSignature(merged) !== sharedSignature(local)) applyData?.(merged);
    if (sharedSignature(merged) !== sharedSignature(remote.data)) pushWanted = true;
    emit({ state: 'live', at: new Date().toISOString() });
  } catch {
    emit({ state: 'error' });
  } finally {
    inFlight = false;
    if (pushWanted) scheduleSharedPush(0);
  }
}

async function push(): Promise<boolean> {
  if (!getData) return false;
  if (inFlight) {
    pushWanted = true;
    return false;
  }
  if (offline()) {
    emit({ state: 'offline' });
    pushWanted = true;
    return false;
  }
  inFlight = true;
  pushWanted = false;
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let remote: SharedState | null;
      try {
        remote = await readState();
      } catch {
        throw new Error('state unreachable');
      }
      if (remote) revision = remote.revision;

      const local = getData();
      const merged = remote ? mergeData(local, remote.data) : local;
      if (sharedSignature(merged) !== sharedSignature(local)) applyData?.(merged);

      const result = await writeState(merged, remote ? remote.revision : revision);
      if (result.ok && result.state) {
        revision = result.state.revision;
        emit({ state: 'live', at: new Date().toISOString() });
        return true;
      }
      if (result.conflict && result.state) {
        revision = result.state.revision;
        continue;
      }
      throw new Error(result.error || 'state write failed');
    }
    pushWanted = true;
    return false;
  } catch (error) {
    emit({ state: 'error', message: error instanceof Error ? error.message : String(error) });
    pushWanted = true;
    return false;
  } finally {
    inFlight = false;
    if (pushWanted) scheduleSharedPush(2500);
  }
}

export function scheduleSharedPush(delay = PUSH_DELAY): void {
  pushWanted = true;
  if (typeof window === 'undefined') return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => {
    pushTimer = null;
    void push();
  }, delay);
}

/** Push right away (used by Â«Ù…Ø²Ø§Ù…Ù†Ø©Â» and by tests). */
export async function flushShared(): Promise<boolean> {
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  return push();
}

export function initSharedSync(dataFn: () => AppData, applyFn: (data: AppData) => void): void {
  getData = dataFn;
  applyData = applyFn;
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('online', () => {
    emit({ state: 'connecting' });
    void pull();
  });
  window.addEventListener('offline', () => emit({ state: 'offline' }));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void pull();
  });
  void pull();
  window.setInterval(() => void pull(), POLL_MS);
}


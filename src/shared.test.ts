import { describe, expect, it } from 'vitest';
import { mergeData, mergeTombstones, sharedSignature } from './shared';
import type { AppData, Item, Tab } from './types';

function tab(id: string, name: string, order = 0, updatedAt?: string): Tab {
  return {
    id,
    name,
    color: '#2563eb',
    icon: '📁',
    order,
    kind: 'normal',
    fieldLabels: { date: 'تاريخ', cost: 'مبلغ', note: 'ملاحظة' },
    extraFields: [],
    updatedAt,
  };
}

function item(id: string, tabId: string, cost: number, updatedAt: string, note = ''): Item {
  return { id, tabId, date: '2026-11-30', cost, note, extras: {}, createdAt: updatedAt, updatedAt };
}

function data(overrides: Partial<AppData> = {}): AppData {
  return {
    version: 7,
    settings: { currency: 'JOD', dateFormat: 'dd/mm/yyyy', theme: 'light', lastSyncAt: null, emailCap: true },
    tabs: [tab('t1', 'عظم', 0, '2026-01-01T00:00:00.000Z')],
    items: [],
    changeLog: [],
    tombstones: [],
    ...overrides,
  };
}

describe('shared merge', () => {
  it('keeps items added on both devices', () => {
    const local = data({ items: [item('a', 't1', 10, '2026-01-02T00:00:00.000Z')] });
    const remote = data({ items: [item('b', 't1', 20, '2026-01-02T00:00:01.000Z')] });

    const merged = mergeData(local, remote);
    expect(merged.items.map((i) => i.id).sort()).toEqual(['a', 'b']);
  });

  it('uses the newest item version', () => {
    const local = data({ items: [item('a', 't1', 10, '2026-01-02T00:00:00.000Z', 'قديم')] });
    const remote = data({ items: [item('a', 't1', 99, '2026-01-03T00:00:00.000Z', 'جديد')] });

    const merged = mergeData(local, remote);
    expect(merged.items).toHaveLength(1);
    expect(merged.items[0].cost).toBe(99);
    expect(merged.items[0].note).toBe('جديد');
  });

  it('never resurrects deleted items or tabs', () => {
    const deletedItem = data({
      items: [],
      tombstones: [{ id: 'a', kind: 'item', at: '2026-02-01T00:00:00.000Z' }],
    });
    const oldCopy = data({ items: [item('a', 't1', 50, '2026-01-01T00:00:00.000Z')] });
    expect(mergeData(deletedItem, oldCopy).items).toHaveLength(0);

    const deletedTab = data({
      tabs: [],
      tombstones: [{ id: 't1', kind: 'tab', at: '2026-02-01T00:00:00.000Z' }],
    });
    const merged = mergeData(deletedTab, oldCopy);
    expect(merged.tabs).toHaveLength(0);
    expect(merged.items).toHaveLength(0);
  });

  it('unions activity without duplicates and keeps the newest first', () => {
    const local = data({ changeLog: [{ id: '1', at: '2026-01-01T00:00:00.000Z', action: 'add', summary: 'أ' }] });
    const remote = data({
      changeLog: [
        { id: '1', at: '2026-01-01T00:00:00.000Z', action: 'add', summary: 'أ' },
        { id: '2', at: '2026-01-02T00:00:00.000Z', action: 'edit', summary: 'ب' },
      ],
    });

    const merged = mergeData(local, remote);
    expect(merged.changeLog.map((c) => c.id)).toEqual(['2', '1']);
  });

  it('converges to the same result in both directions', () => {
    const a = data({
      tabs: [tab('t1', 'عظم', 0, '2026-01-01T00:00:00.000Z'), tab('t2', 'دهان', 1, '2026-01-01T00:00:00.000Z')],
      items: [item('x', 't1', 5, '2026-01-01T00:00:00.000Z')],
    });
    const b = data({
      tabs: [tab('t1', 'عظم محدث', 1, '2026-01-04T00:00:00.000Z')],
      items: [item('y', 't1', 7, '2026-01-04T00:00:00.000Z')],
      tombstones: [{ id: 't2', kind: 'tab', at: '2026-01-05T00:00:00.000Z' }],
    });

    expect(sharedSignature(mergeData(a, b))).toBe(sharedSignature(mergeData(b, a)));
  });

  it('keeps per-device settings local', () => {
    const local = data({ settings: { ...data().settings, theme: 'dark' } });
    const remote = data({ settings: { ...data().settings, theme: 'light' } });
    expect(mergeData(local, remote).settings.theme).toBe('dark');
  });

  it('dedupes tombstones by kind and id', () => {
    const merged = mergeTombstones(
      [{ id: 'a', kind: 'item', at: '2026-01-01T00:00:00.000Z' }],
      [{ id: 'a', kind: 'item', at: '2026-01-05T00:00:00.000Z' }, { id: 'a', kind: 'tab', at: '2026-01-01T00:00:00.000Z' }],
    );
    expect(merged).toHaveLength(2);
    expect(merged.find((t) => t.kind === 'item')?.at).toBe('2026-01-05T00:00:00.000Z');
  });

  it('lets an explicit restore override an older deletion', () => {
    const deleted = data({
      tabs: [],
      items: [],
      tombstones: [{ id: 't1', kind: 'tab', at: '2026-02-01T00:00:00.000Z', deleted: true }],
    });
    const restored = data({
      tabs: [tab('t1', 'عظم', 0, '2026-03-01T00:00:00.000Z')],
      tombstones: [{ id: 't1', kind: 'tab', at: '2026-03-01T00:00:00.000Z', deleted: false }],
    });

    const merged = mergeData(deleted, restored);
    expect(merged.tabs.map((t) => t.id)).toEqual(['t1']);
    expect(merged.tombstones?.find((t) => t.id === 't1')?.deleted).toBe(false);
  });

  it('keeps a newer deletion over an older restore', () => {
    const restored = data({
      tabs: [tab('t1', 'عظم', 0, '2026-02-01T00:00:00.000Z')],
      tombstones: [{ id: 't1', kind: 'tab', at: '2026-02-01T00:00:00.000Z', deleted: false }],
    });
    const deleted = data({
      tabs: [],
      tombstones: [{ id: 't1', kind: 'tab', at: '2026-03-01T00:00:00.000Z', deleted: true }],
    });

    const merged = mergeData(restored, deleted);
    expect(merged.tabs).toHaveLength(0);
    expect(merged.tombstones?.find((t) => t.id === 't1')?.deleted).toBe(true);
  });
});

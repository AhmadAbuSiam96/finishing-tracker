import { create } from 'zustand';
import { loadData, saveData } from './db';
import { todayISO, uid } from './defaults';
import { migrateData } from './migrate';
import { initSync, scheduleSync, flush, getSyncStatus } from './sync';
import { flushShared, initSharedSync, mergeTombstones, scheduleSharedPush } from './shared';
import type { AppData, ChangeAction, ChangeLog, Item, Settings, Tab, Tombstone } from './types';

interface StoreState {
  data: AppData;
  ready: boolean;
  currentTab: string;
  toast: string | null;
  hydrate: () => Promise<void>;
  setToast: (message: string | null) => void;
  setCurrentTab: (id: string) => void;
  addTab: () => void;
  updateTab: (id: string, patch: Partial<Tab>) => void;
  deleteTab: (id: string) => void;
  moveTab: (id: string, direction: -1 | 1) => void;
  addExtraField: (tabId: string, name: string) => void;
  removeExtraField: (tabId: string, fieldId: string) => void;
  addItem: (tabId: string) => void;
  updateItem: (id: string, patch: Partial<Item>) => void;
  deleteItem: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  replaceData: (data: AppData) => void;
  syncNow: () => Promise<boolean>;
}

function makeChange(action: ChangeAction, summary: string, tabId?: string, itemId?: string): ChangeLog {
  return { id: uid(), at: new Date().toISOString(), action, tabId, itemId, summary };
}

function appendChange(data: AppData, change: ChangeLog): AppData {
  const last = data.changeLog[0];
  const coalesce =
    change.action === 'edit' &&
    last?.action === 'edit' &&
    last.itemId === change.itemId &&
    Date.now() - new Date(last.at).getTime() < 60000;
  const log = coalesce
    ? [{ ...change, id: last.id }, ...data.changeLog.slice(1)]
    : [change, ...data.changeLog];
  return { ...data, changeLog: log.slice(0, 300) };
}

function sorted(data: AppData): Tab[] {
  return [...data.tabs].sort((a, b) => a.order - b.order);
}

function stamps(...entries: Tombstone[]): Tombstone[] {
  return mergeTombstones(entries);
}

export const useStore = create<StoreState>((set, get) => {
  const commit = async (data: AppData, change: ChangeLog) => {
    const next = appendChange(data, change);
    set({ data: next });
    await saveData(next);
    scheduleSync(change);
    scheduleSharedPush();
  };

  /** Data came from the shared server; keep it local but do not email it back. */
  const applyShared = (incoming: AppData) => {
    const current = get().data;
    const currentTab = get().currentTab;
    if (currentTab !== 'overview' && !incoming.tabs.some((t) => t.id === currentTab)) {
      set({ data: incoming, currentTab: 'overview' });
    } else {
      set({ data: incoming });
    }
    void saveData(incoming);
  };

  return {
    data: {
      version: 1,
      settings: { currency: 'JOD', dateFormat: 'dd/mm/yyyy', theme: 'light', lastSyncAt: null, emailCap: true },
      tabs: [],
      items: [],
      changeLog: [],
    },
    ready: false,
    currentTab: 'overview',
    toast: null,

    hydrate: async () => {
      const data = await loadData();
      set({ data, ready: true, currentTab: 'overview' });
      initSync(() => get().data, () => get().data.changeLog[0] || null);
      initSharedSync(() => get().data, applyShared);
    },

    setToast: (message) => set({ toast: message }),
    setCurrentTab: (id) => set({ currentTab: id }),

    addTab: () => {
      const data = get().data;
      const order = data.tabs.length;
      const id = uid();
      const tab: Tab = {
        id,
        name: `تبويب ${order + 1}`,
        color: '#2563eb',
        icon: '📁',
        order,
        kind: 'normal',
        fieldLabels: { date: 'تاريخ', cost: 'مبلغ', note: 'ملاحظة' },
        extraFields: [],
        updatedAt: new Date().toISOString(),
      };
      void commit({ ...data, tabs: [...data.tabs, tab] }, makeChange('tab', `إضافة تبويب: ${tab.name}`, id));
      set({ currentTab: id });
    },

    updateTab: (id, patch) => {
      const data = get().data;
      const tab = data.tabs.find((t) => t.id === id);
      if (!tab) return;
      const now = new Date().toISOString();
      void commit(
        { ...data, tabs: data.tabs.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: now } : t)) },
        makeChange('tab', `تعديل: ${tab.name}`, id),
      );
    },

    deleteTab: (id) => {
      const data = get().data;
      const tab = data.tabs.find((t) => t.id === id);
      if (!tab || tab.kind !== 'normal') return;
      const now = new Date().toISOString();
      const nextTabs = sorted(data)
        .filter((t) => t.id !== id)
        .map((t, i) => ({ ...t, order: i }));
      const removedItems = data.items.filter((i) => i.tabId === id);
      const tombstones = stamps(
        ...(data.tombstones ?? []),
        { id: tab.id, kind: 'tab', at: now, deleted: true },
        ...removedItems.map((item) => ({ id: item.id, kind: 'item' as const, at: now, deleted: true })),
      );
      void commit(
        {
          ...data,
          tabs: nextTabs,
          items: data.items.filter((i) => i.tabId !== id),
          tombstones,
        },
        makeChange('tab', `حذف: ${tab.name}`),
      );
      if (get().currentTab === id) set({ currentTab: 'overview' });
    },

    moveTab: (id, direction) => {
      const data = get().data;
      const list = sorted(data);
      const index = list.findIndex((t) => t.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= list.length) return;
      const swapped = [...list];
      [swapped[index], swapped[target]] = [swapped[target], swapped[index]];
      const now = new Date().toISOString();
      const reordered = swapped.map((t, i) => ({ ...t, order: i, updatedAt: now }));
      void commit({ ...data, tabs: reordered }, makeChange('tab', 'ترتيب تبويبات'));
    },

    addExtraField: (tabId, name) => {
      const clean = name.trim();
      if (!clean) return;
      const data = get().data;
      const tab = data.tabs.find((t) => t.id === tabId);
      if (!tab) return;
      const now = new Date().toISOString();
      void commit(
        {
          ...data,
          tabs: data.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  extraFields: [...t.extraFields, { id: uid(), name: clean, type: 'text' as const }],
                  updatedAt: now,
                }
              : t,
          ),
        },
        makeChange('tab', `إضافة حقل: ${clean}`, tabId),
      );
    },

    removeExtraField: (tabId, fieldId) => {
      const data = get().data;
      const now = new Date().toISOString();
      void commit(
        {
          ...data,
          tabs: data.tabs.map((t) =>
            t.id === tabId
              ? { ...t, extraFields: t.extraFields.filter((f) => f.id !== fieldId), updatedAt: now }
              : t,
          ),
        },
        makeChange('tab', 'حذف حقل', tabId),
      );
    },

    addItem: (tabId) => {
      const data = get().data;
      const tab = data.tabs.find((t) => t.id === tabId);
      const now = new Date().toISOString();
      const item: Item = {
        id: uid(),
        tabId,
        date: todayISO(),
        cost: 0,
        note: '',
        extras: Object.fromEntries((tab?.extraFields || []).map((f) => [f.id, ''])),
        createdAt: now,
        updatedAt: now,
      };
      void commit({ ...data, items: [...data.items, item] }, makeChange('add', `إضافة: ${tab?.name || ''}`, tabId, item.id));
    },

    updateItem: (id, patch) => {
      const data = get().data;
      const item = data.items.find((i) => i.id === id);
      if (!item) return;
      const tab = data.tabs.find((t) => t.id === item.tabId);
      void commit(
        {
          ...data,
          items: data.items.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: new Date().toISOString() } : i)),
        },
        makeChange('edit', `تعديل: ${tab?.name || ''}`, item.tabId, id),
      );
    },

    deleteItem: (id) => {
      const data = get().data;
      const item = data.items.find((i) => i.id === id);
      if (!item) return;
      const tab = data.tabs.find((t) => t.id === item.tabId);
      const now = new Date().toISOString();
      const tombstones = stamps(...(data.tombstones ?? []), { id: item.id, kind: 'item', at: now, deleted: true });
      void commit(
        { ...data, items: data.items.filter((i) => i.id !== id), tombstones },
        makeChange('delete', `حذف: ${tab?.name || ''}`, item.tabId, id),
      );
    },

    updateSettings: (patch) => {
      const data = get().data;
      void commit({ ...data, settings: { ...data.settings, ...patch } }, makeChange('settings', 'تعديل إعدادات'));
    },

    replaceData: (incoming) => {
      const previous = get().data;
      const migrated = migrateData(incoming);
      const now = new Date().toISOString();
      const safe: AppData = {
        version: migrated.version,
        settings: { ...previous.settings, ...migrated.settings },
        // A restore is authoritative, so its content wins over remote edits.
        tabs: (Array.isArray(migrated.tabs) ? migrated.tabs : []).map((t) => ({ ...t, updatedAt: now })),
        items: (Array.isArray(migrated.items) ? migrated.items : []).map((i) => ({ ...i, updatedAt: now })),
        changeLog: Array.isArray(migrated.changeLog) ? migrated.changeLog : [],
      };
      const tabIds = new Set(safe.tabs.map((t) => t.id));
      const itemIds = new Set(safe.items.map((i) => i.id));
      const restored: Tombstone[] = [
        ...safe.tabs.map((t) => ({ id: t.id, kind: 'tab' as const, at: now, deleted: false })),
        ...safe.items.map((i) => ({ id: i.id, kind: 'item' as const, at: now, deleted: false })),
      ];
      const removed: Tombstone[] = [
        ...previous.tabs
          .filter((t) => !tabIds.has(t.id))
          .map((t) => ({ id: t.id, kind: 'tab' as const, at: now, deleted: true })),
        ...previous.items
          .filter((i) => !itemIds.has(i.id))
          .map((i) => ({ id: i.id, kind: 'item' as const, at: now, deleted: true })),
      ];
      safe.tombstones = stamps(
        ...(previous.tombstones ?? []),
        ...(migrated.tombstones ?? []),
        ...restored,
        ...removed,
      );
      void commit(safe, makeChange('restore', 'استعادة'));
      set({ currentTab: 'overview' });
    },

    syncNow: async () => {
      const shared = await flushShared();
      const ok = await flush(true);
      const message = getSyncStatus().message;
      set({
        toast: ok
          ? message || 'تم الحفظ'
          : shared
            ? 'تمت المزامنة — البريد خطأ'
            : message || 'خطأ — إعادة',
      });
      return ok || shared;
    },
  };
});

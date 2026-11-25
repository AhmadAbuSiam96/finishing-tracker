import { create } from 'zustand';
import { loadData, saveData } from './db';
import { todayISO, uid } from './defaults';
import { migrateData } from './migrate';
import { hashPin, newSalt, verifyPin } from './auth';
import { initSync, scheduleSync, flush, getSyncStatus } from './sync';
import type { AppData, ChangeAction, ChangeLog, Item, Settings, Tab } from './types';

interface StoreState {
  data: AppData;
  ready: boolean;
  unlocked: boolean;
  currentTab: string;
  toast: string | null;
  hydrate: () => Promise<void>;
  setToast: (message: string | null) => void;
  setCurrentTab: (id: string) => void;
  unlock: (pin: string) => Promise<boolean>;
  setPin: (pin: string) => Promise<void>;
  lock: () => void;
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

export const useStore = create<StoreState>((set, get) => {
  const commit = async (data: AppData, change: ChangeLog) => {
    const next = appendChange(data, change);
    set({ data: next });
    await saveData(next);
    scheduleSync(change);
  };

  return {
    data: {
      version: 1,
      settings: { pinHash: '', salt: '', currency: 'JOD', dateFormat: 'dd/mm/yyyy', theme: 'light', lastSyncAt: null, emailCap: true },
      tabs: [],
      items: [],
      changeLog: [],
    },
    ready: false,
    unlocked: false,
    currentTab: 'overview',
    toast: null,

    hydrate: async () => {
      const data = await loadData();
      set({ data, ready: true, currentTab: 'overview' });
      initSync(() => get().data, () => get().data.changeLog[0] || null);
    },

    setToast: (message) => set({ toast: message }),
    setCurrentTab: (id) => set({ currentTab: id }),

    unlock: async (pin) => {
      const { settings } = get().data;
      if (!settings.pinHash) return false;
      const ok = await verifyPin(pin, settings.salt, settings.pinHash);
      if (ok) set({ unlocked: true });
      return ok;
    },

    setPin: async (pin) => {
      const salt = newSalt();
      const pinHash = await hashPin(pin, salt);
      const data = get().data;
      await commit(
        { ...data, settings: { ...data.settings, salt, pinHash } },
        makeChange('settings', 'تم ضبط رمز الدخول'),
      );
      set({ unlocked: true });
    },

    lock: () => set({ unlocked: false }),

    addTab: () => {
      const data = get().data;
      const order = data.tabs.length;
      const id = uid();
      const tab: Tab = {
        id,
        name: `تبويب جديد ${order + 1}`,
        color: '#2563eb',
        icon: '📁',
        order,
        kind: 'normal',
        fieldLabels: { date: 'التاريخ', cost: 'المبلغ (د.أ)', note: 'الملاحظة' },
        extraFields: [],
      };
      void commit({ ...data, tabs: [...data.tabs, tab] }, makeChange('tab', `إنشاء تبويب: ${tab.name}`, id));
      set({ currentTab: id });
    },

    updateTab: (id, patch) => {
      const data = get().data;
      const tab = data.tabs.find((t) => t.id === id);
      if (!tab) return;
      void commit(
        { ...data, tabs: data.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)) },
        makeChange('tab', `تعديل التبويب: ${tab.name}`, id),
      );
    },

    deleteTab: (id) => {
      const data = get().data;
      const tab = data.tabs.find((t) => t.id === id);
      if (!tab || tab.kind !== 'normal') return;
      const nextTabs = sorted(data)
        .filter((t) => t.id !== id)
        .map((t, i) => ({ ...t, order: i }));
      void commit(
        { ...data, tabs: nextTabs, items: data.items.filter((i) => i.tabId !== id) },
        makeChange('tab', `حذف التبويب: ${tab.name}`),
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
      const reordered = swapped.map((t, i) => ({ ...t, order: i }));
      void commit({ ...data, tabs: reordered }, makeChange('tab', 'تغيير ترتيب التبويبات'));
    },

    addExtraField: (tabId, name) => {
      const clean = name.trim();
      if (!clean) return;
      const data = get().data;
      const tab = data.tabs.find((t) => t.id === tabId);
      if (!tab) return;
      void commit(
        {
          ...data,
          tabs: data.tabs.map((t) =>
            t.id === tabId ? { ...t, extraFields: [...t.extraFields, { id: uid(), name: clean, type: 'text' as const }] } : t,
          ),
        },
        makeChange('tab', `إضافة حقل: ${clean}`, tabId),
      );
    },

    removeExtraField: (tabId, fieldId) => {
      const data = get().data;
      void commit(
        {
          ...data,
          tabs: data.tabs.map((t) =>
            t.id === tabId ? { ...t, extraFields: t.extraFields.filter((f) => f.id !== fieldId) } : t,
          ),
        },
        makeChange('tab', 'حذف حقل إضافي', tabId),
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
      void commit({ ...data, items: [...data.items, item] }, makeChange('add', `إضافة عنصر في: ${tab?.name || ''}`, tabId, item.id));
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
        makeChange('edit', `تعديل عنصر في: ${tab?.name || ''}`, item.tabId, id),
      );
    },

    deleteItem: (id) => {
      const data = get().data;
      const item = data.items.find((i) => i.id === id);
      if (!item) return;
      const tab = data.tabs.find((t) => t.id === item.tabId);
      void commit(
        { ...data, items: data.items.filter((i) => i.id !== id) },
        makeChange('delete', `حذف عنصر من: ${tab?.name || ''}`, item.tabId, id),
      );
    },

    updateSettings: (patch) => {
      const data = get().data;
      void commit({ ...data, settings: { ...data.settings, ...patch } }, makeChange('settings', 'تعديل الإعدادات'));
    },

    replaceData: (incoming) => {
      const migrated = migrateData(incoming);
      const safe: AppData = {
        version: migrated.version,
        settings: { ...get().data.settings, ...migrated.settings },
        tabs: Array.isArray(migrated.tabs) ? migrated.tabs : [],
        items: Array.isArray(migrated.items) ? migrated.items : [],
        changeLog: Array.isArray(incoming.changeLog) ? incoming.changeLog : [],
      };
      void commit(safe, makeChange('restore', 'استعادة نسخة احتياطية'));
      set({ currentTab: 'overview' });
    },

    syncNow: async () => {
      const ok = await flush(true);
      const message = getSyncStatus().message;
      set({
        toast: ok
          ? message || 'تم الحفظ والإرسال الآن'
          : message || 'تعذر الإرسال — ستتم إعادة المحاولة تلقائياً',
      });
      return ok;
    },
  };
});

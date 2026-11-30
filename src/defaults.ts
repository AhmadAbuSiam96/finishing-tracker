import type { AppData, FieldLabels, Tab } from './types';

export const DEFAULT_LABELS: FieldLabels = {
  date: 'تاريخ',
  cost: 'مبلغ',
  note: 'ملاحظة',
};

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function todayISO(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

function tab(id: string, name: string, color: string, icon: string, order: number, kind: Tab['kind']): Tab {
  return {
    id,
    name,
    color,
    icon,
    order,
    kind,
    fieldLabels: { ...DEFAULT_LABELS },
    extraFields: [],
  };
}

export function defaultData(): AppData {
  return {
    version: 7,
    settings: {
      currency: 'JOD',
      dateFormat: 'dd/mm/yyyy',
      theme: 'light',
      lastSyncAt: null,
      emailCap: true,
    },
    tabs: [
      tab('ali_sent', 'متعهد', '#3f7d74', '↗️', 0, 'aliSent'),
      tab('tab_foundation', 'عظم', '#8a6f5c', '🏗️', 1, 'normal'),
      tab('tab_plaster', 'قصارة', '#5b7fa6', '🎨', 2, 'normal'),
      tab('tab_tiles', 'بلاط داخلي', '#4b8a8a', '🧱', 3, 'normal'),
      tab('tab_tiles_out', 'بلاط خارجي', '#6f8f6a', '🪨', 4, 'normal'),
      tab('tab_plumb', 'سباكة', '#4f86a3', '🚿', 5, 'normal'),
      tab('tab_electric', 'كهرباء', '#b08642', '⚡', 6, 'normal'),
      tab('tab_paint', 'دهان', '#a06f9c', '🖌️', 7, 'normal'),
      tab('tab_alum_windows', 'شبابيك', '#6b7f96', '🪟', 8, 'normal'),
      tab('tab_alum_kitchens', 'مطابخ', '#8a7f6d', '🍳', 9, 'normal'),
      tab('tab_wood', 'أبواب', '#7a6b53', '🚪', 10, 'normal'),
      tab('tab_other', 'أخرى', '#777f86', '📦', 11, 'normal'),
    ],
    items: [],
    changeLog: [],
    tombstones: [],
  };
}

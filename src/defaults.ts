import type { AppData, FieldLabels, Tab } from './types';

export const DEFAULT_LABELS: FieldLabels = {
  date: 'التاريخ',
  cost: 'المبلغ (د.أ)',
  note: 'الملاحظة',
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
    version: 2,
    settings: {
      pinHash: '',
      salt: '',
      currency: 'JOD',
      dateFormat: 'dd/mm/yyyy',
      theme: 'light',
      lastSyncAt: null,
      emailCap: true,
    },
    tabs: [
      tab('ali_sent', 'المبلغ المرسل لعلي', '#3f7d74', '↗️', 0, 'aliSent'),
      tab('ali_paid', 'مدفوعات علي', '#7c6a9c', '↙️', 1, 'aliPayouts'),
      tab('tab_foundation', 'بناء العظم', '#8a6f5c', '🏗️', 2, 'normal'),
      tab('tab_plaster', 'القصارة', '#5b7fa6', '🎨', 3, 'normal'),
      tab('tab_tiles', 'البلاط الداخلي', '#4b8a8a', '🧱', 4, 'normal'),
      tab('tab_tiles_out', 'البلاط الخارجي', '#6f8f6a', '🪨', 5, 'normal'),
      tab('tab_plumb', 'التمديدات الصحية', '#4f86a3', '🚿', 6, 'normal'),
      tab('tab_electric', 'الكهرباء', '#b08642', '⚡', 7, 'normal'),
      tab('tab_paint', 'الدهان', '#a06f9c', '🖌️', 8, 'normal'),
      tab('tab_alum_windows', 'المنيوم الشبابيك', '#6b7f96', '🪟', 9, 'normal'),
      tab('tab_alum_kitchens', 'المنيوم المطابخ', '#8a7f6d', '🍳', 10, 'normal'),
      tab('tab_wood', 'الأبواب', '#7a6b53', '🚪', 11, 'normal'),
      tab('tab_other', 'أخرى', '#777f86', '📦', 12, 'normal'),
    ],
    items: [],
    changeLog: [],
  };
}

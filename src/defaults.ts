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
    version: 1,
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
      tab('ali_sent', 'المبلغ المرسل لعلي', '#0f766e', '↗️', 0, 'aliSent'),
      tab('ali_paid', 'مدفوعات علي', '#7c3aed', '↙️', 1, 'aliPayouts'),
      tab('tab_plaster', 'قصارة ودهان', '#2563eb', '🎨', 2, 'normal'),
      tab('tab_tiles', 'سيراميك وبلاط', '#0891b2', '🧱', 3, 'normal'),
      tab('tab_plumb', 'سباكة وكهرباء', '#d97706', '🔧', 4, 'normal'),
      tab('tab_wood', 'نجارة وأبواب', '#65a30d', '🚪', 5, 'normal'),
      tab('tab_gypsum', 'جبس بورد وسقف', '#db2777', '🏗️', 6, 'normal'),
      tab('tab_marble', 'رخام وديكور', '#475569', '✨', 7, 'normal'),
    ],
    items: [],
    changeLog: [],
  };
}

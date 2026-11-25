/** Legacy keys keep their historical names so old backups stay compatible. */
export type TabKind = 'normal' | 'aliSent' | 'aliPayouts';

export interface ExtraField {
  id: string;
  name: string;
  type: 'text';
}

export interface FieldLabels {
  date: string;
  cost: string;
  note: string;
}

export interface Tab {
  id: string;
  name: string;
  color: string;
  icon: string;
  order: number;
  kind: TabKind;
  fieldLabels: FieldLabels;
  extraFields: ExtraField[];
}

export interface Item {
  id: string;
  tabId: string;
  date: string;
  cost: number;
  note: string;
  extras: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export type ChangeAction = 'add' | 'edit' | 'delete' | 'tab' | 'settings' | 'restore';

export interface ChangeLog {
  id: string;
  at: string;
  action: ChangeAction;
  tabId?: string;
  itemId?: string;
  summary: string;
}

export interface Settings {
  pinHash: string;
  salt: string;
  currency: string;
  dateFormat: string;
  theme: 'light' | 'dark';
  lastSyncAt: string | null;
  emailCap: boolean;
}

export interface AppData {
  version: number;
  settings: Settings;
  tabs: Tab[];
  items: Item[];
  changeLog: ChangeLog[];
}

export interface BackupMeta {
  id: string;
  name: string;
  date: string;
  url: string;
}

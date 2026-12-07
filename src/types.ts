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
  updatedAt?: string;
}

export interface ItemPhoto {
  id: string;
  dataUrl: string;
  name?: string;
  date: string;
  createdAt: string;
}

export interface Item {
  id: string;
  tabId: string;
  date: string;
  cost: number;
  note: string;
  extras: Record<string, string>;
  /** @deprecated use AppData.docs (kept for migration) */
  photos?: ItemPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface DocPhoto {
  id: string;
  tabId: string;
  date: string;
  note: string;
  dataUrl: string;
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

/** Deletion marker so another device cannot bring a deleted tab/item back. */
export interface Tombstone {
  id: string;
  kind: 'tab' | 'item' | 'doc';
  at: string;
  /** `false` is an explicit restore that overrides an older deletion. */
  deleted?: boolean;
}

export interface Settings {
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
  docs?: DocPhoto[];
  changeLog: ChangeLog[];
  tombstones?: Tombstone[];
}

export interface BackupMeta {
  id: string;
  name: string;
  date: string;
  url: string;
}

import type { AppData, BackupMeta } from './types';

const BACKUPS_KEY = 'ft_local_backups';
const PREFIX = 'finishing-tracker-';

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

interface StoredBackup extends BackupMeta {
  data: AppData;
}

function read(): StoredBackup[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(BACKUPS_KEY) || '[]');
    return Array.isArray(parsed) ? (parsed as StoredBackup[]) : [];
  } catch {
    return [];
  }
}

function write(list: StoredBackup[]): void {
  try {
    localStorage.setItem(BACKUPS_KEY, JSON.stringify(list.slice(-50)));
  } catch {
    /* storage disabled; in-memory data still works */
  }
}

export function saveBackup(data: AppData): BackupMeta {
  const list = read();
  const backup: StoredBackup = {
    id: `local-${Date.now()}-${list.length}`,
    name: `${PREFIX}${stamp()}.json`,
    date: new Date().toISOString(),
    url: '',
    data,
  };
  write([...list, backup]);
  return { id: backup.id, name: backup.name, date: backup.date, url: '' };
}

export function listBackups(): BackupMeta[] {
  return read().slice(-50).reverse().map(({ data: _data, ...meta }) => meta);
}

export function getBackup(id: string): AppData {
  const found = read().find((backup) => backup.id === id);
  if (!found) throw new Error('النسخة غير موجودة');
  return found.data;
}

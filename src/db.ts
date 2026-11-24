import Dexie, { type Table } from 'dexie';
import type { AppData } from './types';
import { defaultData } from './defaults';

interface StateRow {
  id: string;
  value: AppData;
}

class TrackerDB extends Dexie {
  state!: Table<StateRow, string>;

  constructor() {
    super('finishing-tracker');
    this.version(1).stores({ state: 'id' });
  }
}

const db = new TrackerDB();

export async function loadData(): Promise<AppData> {
  const row = await db.state.get('main');
  if (!row) {
    const fresh = defaultData();
    await db.state.put({ id: 'main', value: structuredClone(fresh) });
    return fresh;
  }
  return row.value;
}

export async function saveData(data: AppData): Promise<void> {
  await db.state.put({ id: 'main', value: structuredClone(data) });
}

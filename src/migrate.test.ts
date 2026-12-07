import { describe, expect, it } from 'vitest';
import { defaultData } from './defaults';
import { migrateData } from './migrate';
import type { AppData, Item, Tab } from './types';

const EXPECTED_TABS = [
  'عظم',
  'قصارة',
  'بلاط داخلي',
  'بلاط خارجي',
  'سباكة',
  'كهرباء',
  'دهان',
  'شبابيك',
  'مطابخ',
  'أبواب',
  'أخرى',
];

function oldTab(id: string, name: string, order: number): Tab {
  return {
    id,
    name,
    color: '#000000',
    icon: '•',
    order,
    kind: 'normal',
    fieldLabels: { date: 'التاريخ', cost: 'المبلغ', note: 'الملاحظة' },
    extraFields: [],
  };
}

function legacyData(): AppData {
  const data = defaultData();
  data.version = 1;
  const ali = data.tabs.filter((t) => t.kind !== 'normal');
  data.tabs = [
    ...ali,
    oldTab('tab_plaster', 'قصارة ودهان', 2),
    oldTab('tab_tiles', 'سيراميك وبلاط', 3),
    oldTab('tab_plumb', 'سباكة وكهرباء', 4),
    oldTab('tab_wood', 'نجارة وأبواب', 5),
    oldTab('tab_gypsum', 'جبس بورد وسقف', 6),
    oldTab('tab_marble', 'رخام وديكور', 7),
    oldTab('custom_1', 'تبويبي الخاص', 8),
  ];
  const ids = ['ali_sent', 'tab_plaster', 'tab_tiles', 'tab_plumb', 'tab_wood', 'tab_gypsum', 'tab_marble', 'custom_1'];
  data.items = ids.map((tabId, i): Item => ({
    id: `item_${i}`,
    tabId,
    date: '2026-11-25',
    cost: i + 1,
    note: '',
    extras: {},
    createdAt: '',
    updatedAt: '',
  }));
  return data;
}

describe('tab list and migration', () => {
  it('uses the requested tabs in order', () => {
    const data = defaultData();
    expect(data.version).toBe(8);
    expect(data.tabs.filter((t) => t.kind === 'normal').map((t) => t.name)).toEqual(EXPECTED_TABS);
    expect(data.tabs.filter((t) => t.kind !== 'normal').map((t) => t.name)).toEqual([
      'متعهد',
    ]);
  });

  it('migrates old tabs without losing items or custom tabs', () => {
    const migrated = migrateData(legacyData());
    expect(migrated.version).toBe(8);
    expect(migrated.items).toHaveLength(8);
    expect(migrated.tabs.filter((t) => t.kind === 'normal').slice(0, 11).map((t) => t.name)).toEqual(EXPECTED_TABS);
    expect(new Set(migrated.tabs.map((t) => t.id)).size).toBe(migrated.tabs.length);

    const count = (tabId: string) => migrated.items.filter((i) => i.tabId === tabId).length;
    expect(count('tab_plaster')).toBe(1);
    expect(count('tab_tiles')).toBe(1);
    expect(count('tab_plumb')).toBe(1);
    expect(count('tab_wood')).toBe(1);
    expect(count('tab_other')).toBe(2);
    expect(count('custom_1')).toBe(1);
    expect(count('ali_sent')).toBe(1);
    expect(migrated.tabs.find((t) => t.id === 'custom_1')?.name).toBe('تبويبي الخاص');
    expect(migrated.tabs.map((t) => t.order)).toEqual(migrated.tabs.map((_, i) => i));
  });

  it('removes old contractor payouts but keeps their items', () => {
    const data = defaultData();
    data.version = 2;
    data.tabs.push({ ...data.tabs[0], id: 'ali_paid', name: 'مدفوعات علي', kind: 'aliPayouts', order: 99 });
    data.items.push({
      id: 'paid1', tabId: 'ali_paid', date: '2026-11-25', cost: 45,
      note: 'دفعة', extras: {}, createdAt: '', updatedAt: '',
    });

    const migrated = migrateData(data);
    expect(migrated.version).toBe(8);
    expect(migrated.tabs.some((t) => t.id === 'ali_paid' || t.kind === 'aliPayouts')).toBe(false);
    expect(migrated.items).toHaveLength(data.items.length);
    const moved = migrated.items.find((i) => i.id === 'paid1');
    expect(moved?.tabId).toBe('tab_other');
    expect(moved?.note).toContain('مدفوعات المتعهد');
    expect(migrated.tabs.map((t) => t.order)).toEqual(migrated.tabs.map((_, i) => i));
  });

  it('renames the fixed ledger tab and old labels to المتعهد', () => {
    const data = defaultData();
    data.version = 3;
    const sent = data.tabs.find((t) => t.id === 'ali_sent');
    if (!sent) throw new Error('missing fixed ledger tab');
    sent.name = 'المبلغ المرسل لعلي';
    data.items.push({
      id: 'old_note', tabId: 'tab_other', date: '2026-11-25', cost: 1,
      note: 'دفعة (من مدفوعات علي)', extras: {}, createdAt: '', updatedAt: '',
    });
    data.changeLog.push({
      id: 'old_log', at: '', action: 'settings', summary: 'رصيد علي',
    });

    const migrated = migrateData(data);
    expect(migrated.version).toBe(8);
    expect(migrated.tabs.find((t) => t.id === 'ali_sent')?.name).toBe('متعهد');
    expect(migrated.items.find((i) => i.id === 'old_note')?.note).toContain('مدفوعات المتعهد');
    expect(migrated.changeLog.find((l) => l.id === 'old_log')?.summary).toBe('رصيد');
  });

  it('removes the old app PIN hash and salt', () => {
    const data = defaultData();
    data.version = 4;
    const settings = data.settings as unknown as Record<string, unknown>;
    settings.pinHash = 'old-hash';
    settings.salt = 'old-salt';

    const migrated = migrateData(data);
    expect(migrated.version).toBe(8);
    expect(migrated.settings).not.toHaveProperty('pinHash');
    expect(migrated.settings).not.toHaveProperty('salt');
  });

  it('shortens old default tab names but keeps custom names', () => {
    const data = defaultData();
    data.version = 5;
    const oldNames: Record<string, string> = {
      ali_sent: 'المبلغ المرسل للمتعهد',
      tab_foundation: 'بناء العظم',
      tab_plaster: 'القصارة',
      tab_tiles: 'البلاط الداخلي',
      tab_tiles_out: 'البلاط الخارجي',
      tab_plumb: 'التمديدات الصحية',
      tab_electric: 'الكهرباء',
      tab_paint: 'الدهان',
      tab_alum_windows: 'المنيوم الشبابيك',
      tab_alum_kitchens: 'المنيوم المطابخ',
      tab_wood: 'الأبواب',
    };
    data.tabs = data.tabs.map((t) => oldNames[t.id] ? { ...t, name: oldNames[t.id] } : t);
    data.tabs.push({ ...data.tabs[0], id: 'custom_1', name: 'تبويبي الخاص', kind: 'normal', order: 99 });

    const migrated = migrateData(data);
    expect(migrated.version).toBe(8);
    expect(migrated.tabs.filter((t) => t.kind === 'normal').slice(0, 11).map((t) => t.name)).toEqual(EXPECTED_TABS);
    expect(migrated.tabs.find((t) => t.id === 'ali_sent')?.name).toBe('متعهد');
    expect(migrated.tabs.find((t) => t.id === 'custom_1')?.name).toBe('تبويبي الخاص');
  });

  it('migrates item photos to independent docs (v7->v8)', () => {
    const data = defaultData() as any;
    data.version = 7;
    delete data.docs;
    data.items = [{
      id: 'i1', tabId: 'tab_plaster', date: '2026-11-25', cost: 10, note: '??????', extras: {},
      photos: [
        { id: 'p1', dataUrl: 'data:image/jpeg;base64,AAA', date: '2026-11-20', createdAt: '2026-11-20T00:00:00.000Z' },
      ],
      createdAt: '2026-11-25T00:00:00.000Z', updatedAt: '2026-11-25T00:00:00.000Z',
    }];

    const migrated = migrateData(data as any) as any;
    expect(migrated.version).toBe(8);
    expect(migrated.items[0].photos).toBeUndefined();
    expect(migrated.docs).toHaveLength(1);
    expect(migrated.docs[0]).toMatchObject({ id: 'p1', tabId: 'tab_plaster', date: '2026-11-20', note: '??????', dataUrl: 'data:image/jpeg;base64,AAA' });
  });

  it('shortens old field labels and generated activity text', () => {
    const data = defaultData();
    data.version = 6;
    data.tabs = data.tabs.map((t) => ({
      ...t,
      fieldLabels: { date: 'التاريخ', cost: 'المبلغ (د.أ)', note: 'الملاحظة' },
    }));
    data.tabs[1].fieldLabels.cost = 'قيمة مخصصة';
    data.changeLog.push({
      id: 'old_add', at: '', action: 'add', summary: 'إضافة عنصر في: عظم',
    });

    const migrated = migrateData(data);
    expect(migrated.version).toBe(8);
    expect(migrated.tabs[0].fieldLabels).toEqual({ date: 'تاريخ', cost: 'مبلغ', note: 'ملاحظة' });
    expect(migrated.tabs[1].fieldLabels.cost).toBe('قيمة مخصصة');
    expect(migrated.changeLog.find((l) => l.id === 'old_add')?.summary).toBe('إضافة: عظم');
  });

  it('is idempotent', () => {
    const once = migrateData(legacyData());
    expect(migrateData(once)).toBe(once);
  });
});

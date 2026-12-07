import { defaultData } from './defaults';
import type { AppData, Tab } from './types';

/**
 * Version 1 had six generic normal tabs. Version 2 has the fixed list the user
 * asked for. Version 3 removes the redundant «مدفوعات علي» tab. Version 4
 * renames the visible «علي» labels to «المتعهد» without changing tab IDs.
 * Version 5 removes the old app PIN hash/salt because the app no longer locks.
 * Version 6 shortens the default tab names to keywords. Renamed tabs are kept.
 * Version 7 shortens the default field labels and generated activity summaries.
 * Old items are always kept; user-created tabs are never deleted.
 */
const LEGACY_TO_NEW: Record<string, string> = {
  tab_plaster: 'tab_plaster', // قصارة
  tab_tiles: 'tab_tiles', // بلاط داخلي
  tab_plumb: 'tab_plumb', // سباكة
  tab_wood: 'tab_wood', // الأبواب
  tab_gypsum: 'tab_other', // أخرى
  tab_marble: 'tab_other', // أخرى (merged with جبس بورد)
};

function migrateV1toV2(data: AppData): AppData {
  const fresh = defaultData();
  const canonical = fresh.tabs.filter((t) => t.kind === 'normal');
  const ali = data.tabs.filter((t) => t.kind !== 'normal');
  const oldNormal = data.tabs.filter((t) => t.kind === 'normal');
  const legacyIds = new Set(Object.keys(LEGACY_TO_NEW));

  const normalTabs: Tab[] = canonical.map((target) => {
    const sources = oldNormal.filter((old) => LEGACY_TO_NEW[old.id] === target.id);
    if (sources.length === 0) return { ...target };
    const base = sources[0];
    const extraFields = [...base.extraFields];
    for (const source of sources.slice(1)) {
      for (const field of source.extraFields) {
        if (!extraFields.some((existing) => existing.id === field.id)) extraFields.push(field);
      }
    }
    return {
      ...base,
      name: target.name,
      color: target.color,
      icon: target.icon,
      order: target.order,
      extraFields,
    };
  });

  const customTabs = oldNormal
    .filter((t) => !legacyIds.has(t.id))
    .map((t, i) => ({ ...t, order: canonical.length + 2 + i }));

  const tabs = [...ali, ...normalTabs, ...customTabs].map((t, i) => ({ ...t, order: i }));
  const items = data.items.map((item) => {
    const target = LEGACY_TO_NEW[item.tabId];
    return target ? { ...item, tabId: target } : item;
  });

  return { ...data, version: 2, tabs, items };
}

/** Move any old Ali-payout items into «أخرى» instead of dropping them. */
function migrateV2toV3(data: AppData): AppData {
  const payoutIds = new Set(data.tabs.filter((t) => t.kind === 'aliPayouts').map((t) => t.id));
  let tabs = data.tabs.filter((t) => !payoutIds.has(t.id));
  const items = data.items.map((item) => {
    if (!payoutIds.has(item.tabId)) return item;
    const note = item.note ? `${item.note} (من مدفوعات المتعهد)` : 'من مدفوعات المتعهد';
    return { ...item, tabId: 'tab_other', note };
  });

  if (items.some((item, i) => item !== data.items[i]) && !tabs.some((t) => t.id === 'tab_other')) {
    const other = defaultData().tabs.find((t) => t.id === 'tab_other');
    if (other) tabs = [...tabs, { ...other, order: tabs.length }];
  }

  return { ...data, version: 3, tabs: tabs.map((t, i) => ({ ...t, order: i })), items };
}

/** Rename only the fixed ledger tab; custom names are left untouched. */
function migrateV3toV4(data: AppData): AppData {
  const OLD_NAME = 'المبلغ المرسل لعلي';
  const NEW_NAME = 'المبلغ المرسل للمتعهد';
  const tabs = data.tabs.map((t) => {
    if (t.kind === 'aliSent' && t.name === OLD_NAME) return { ...t, name: NEW_NAME };
    return t;
  });
  const swap = (text: string, from: string, to: string) => text.split(from).join(to);
  const items = data.items.map((item) => {
    if (!item.note.includes('مدفوعات علي')) return item;
    return { ...item, note: swap(item.note, 'مدفوعات علي', 'مدفوعات المتعهد') };
  });
  const changeLog = data.changeLog.map((log) => {
    if (!log.summary.includes('علي')) return log;
    return {
      ...log,
      summary: swap(
        swap(
          swap(
            swap(
              swap(log.summary, 'المبلغ المرسل لعلي', NEW_NAME),
              'رصيد علي', 'رصيد المتعهد',
            ),
            'مدفوعات علي', 'مدفوعات المتعهد',
          ),
          'مع علي', 'مع المتعهد',
        ),
        'لعلي', 'للمتعهد',
      ),
    };
  });
  return { ...data, version: 4, tabs, items, changeLog };
}

/** Drop the stored PIN hash/salt now that the app opens without a lock. */
function migrateV4toV5(data: AppData): AppData {
  const settings = { ...data.settings } as Record<string, unknown>;
  delete settings.pinHash;
  delete settings.salt;
  return { ...data, version: 5, settings: settings as unknown as AppData['settings'] };
}

/** Only replace the old default names; custom names are left untouched. */
const SHORT_TAB_NAMES: Record<string, [string, string]> = {
  ali_sent: ['المبلغ المرسل للمتعهد', 'متعهد'],
  tab_foundation: ['بناء العظم', 'عظم'],
  tab_plaster: ['القصارة', 'قصارة'],
  tab_tiles: ['البلاط الداخلي', 'بلاط داخلي'],
  tab_tiles_out: ['البلاط الخارجي', 'بلاط خارجي'],
  tab_plumb: ['التمديدات الصحية', 'سباكة'],
  tab_electric: ['الكهرباء', 'كهرباء'],
  tab_paint: ['الدهان', 'دهان'],
  tab_alum_windows: ['المنيوم الشبابيك', 'شبابيك'],
  tab_alum_kitchens: ['المنيوم المطابخ', 'مطابخ'],
  tab_wood: ['الأبواب', 'أبواب'],
  tab_other: ['أخرى', 'أخرى'],
};

function migrateV5toV6(data: AppData): AppData {
  const tabs = data.tabs.map((tab) => {
    const pair = SHORT_TAB_NAMES[tab.id];
    if (!pair || tab.name !== pair[0]) return tab;
    return { ...tab, name: pair[1] };
  });
  return { ...data, version: 6, tabs };
}

const OLD_FIELD_LABELS: Record<string, string> = {
  'التاريخ': 'تاريخ',
  'المبلغ (د.أ)': 'مبلغ',
  'المبلغ': 'مبلغ',
  'الملاحظة': 'ملاحظة',
};

const OLD_SUMMARIES: Array<[string, string]> = [
  ['إنشاء تبويب:', 'إضافة تشطيب:'],
  ['إضافة تبويب:', 'إضافة تشطيب:'],
  ['تعديل التبويب:', 'تعديل:'],
  ['حذف التبويب:', 'حذف:'],
  ['تغيير ترتيب التبويبات', 'ترتيب تشطيبات'],
  ['ترتيب تبويبات', 'ترتيب تشطيبات'],
  ['حذف حقل إضافي', 'حذف حقل'],
  ['إضافة عنصر في:', 'إضافة:'],
  ['تعديل عنصر في:', 'تعديل:'],
  ['حذف عنصر من:', 'حذف:'],
  ['تعديل الإعدادات', 'تعديل إعدادات'],
  ['استعادة نسخة احتياطية', 'استعادة'],
  ['رصيد المتعهد', 'رصيد'],
  ['تبويب جديد', 'تشطيب'],
];

function migrateV6toV7(data: AppData): AppData {
  const tabs = data.tabs.map((tab) => {
    const labels = { ...tab.fieldLabels };
    labels.date = OLD_FIELD_LABELS[labels.date] ?? labels.date;
    labels.cost = OLD_FIELD_LABELS[labels.cost] ?? labels.cost;
    labels.note = OLD_FIELD_LABELS[labels.note] ?? labels.note;
    return { ...tab, fieldLabels: labels };
  });
  const changeLog = data.changeLog.map((log) => {
    let summary = log.summary;
    for (const [from, to] of OLD_SUMMARIES) summary = summary.split(from).join(to);
    return summary === log.summary ? log : { ...log, summary };
  });
  return { ...data, version: 7, tabs, changeLog };
}

function migrateV7toV8(data: AppData): AppData {
  const docs = Array.isArray((data as any).docs) ? [...((data as any).docs as any[])] : [];
  const seen = new Set(docs.map((d: any) => d.id));
  const items = (data.items || []).map((item) => {
    const photos = Array.isArray((item as any).photos) ? (item as any).photos : [];
    for (const photo of photos) {
      if (!photo?.id || seen.has(photo.id)) continue;
      seen.add(photo.id);
      docs.push({
        id: photo.id,
        tabId: (item as any).tabId,
        date: photo.date || (item as any).date,
        note: (item as any).note || '',
        dataUrl: photo.dataUrl,
        createdAt: photo.createdAt || (item as any).createdAt || new Date().toISOString(),
        updatedAt: (item as any).updatedAt || photo.createdAt || new Date().toISOString(),
      });
    }
    if (!photos.length) return item;
    const { photos: _omit, ...rest } = item as any;
    return rest;
  });
  return { ...(data as any), version: 8, items, docs } as AppData;
}

export function migrateData(data: AppData): AppData {
  let current = data;
  if (current.version < 2) current = migrateV1toV2(current);
  if (current.version < 3) current = migrateV2toV3(current);
  if (current.version < 4) current = migrateV3toV4(current);
  if (current.version < 5) current = migrateV4toV5(current);
  if (current.version < 6) current = migrateV5toV6(current);
  if (current.version < 7) current = migrateV6toV7(current);
  if (current.version < 8) current = migrateV7toV8(current);
  return current;
}

import { defaultData } from './defaults';
import type { AppData, Tab } from './types';

/**
 * Version 1 had six generic normal tabs. Version 2 has the fixed list the user
 * asked for. Version 3 removes the redundant «مدفوعات علي» tab.
 * Old items are always kept; user-created tabs are never deleted.
 */
const LEGACY_TO_NEW: Record<string, string> = {
  tab_plaster: 'tab_plaster', // القصارة
  tab_tiles: 'tab_tiles', // البلاط الداخلي
  tab_plumb: 'tab_plumb', // التمديدات الصحية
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
    const note = item.note ? `${item.note} (من مدفوعات علي)` : 'من مدفوعات علي';
    return { ...item, tabId: 'tab_other', note };
  });

  if (items.some((item, i) => item !== data.items[i]) && !tabs.some((t) => t.id === 'tab_other')) {
    const other = defaultData().tabs.find((t) => t.id === 'tab_other');
    if (other) tabs = [...tabs, { ...other, order: tabs.length }];
  }

  return { ...data, version: 3, tabs: tabs.map((t, i) => ({ ...t, order: i })), items };
}

export function migrateData(data: AppData): AppData {
  let current = data;
  if (current.version < 2) current = migrateV1toV2(current);
  if (current.version < 3) current = migrateV2toV3(current);
  return current;
}

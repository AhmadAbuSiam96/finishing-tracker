import { defaultData } from './defaults';
import type { AppData, Tab } from './types';

/**
 * Version 1 had six generic normal tabs. Version 2 has the fixed list the user
 * asked for. Old tabs are renamed/merged in place so their items are preserved,
 * and any user-created tabs are kept rather than deleted.
 */
const LEGACY_TO_NEW: Record<string, string> = {
  tab_plaster: 'tab_plaster', // القصارة
  tab_tiles: 'tab_tiles', // البلاط الداخلي
  tab_plumb: 'tab_plumb', // التمديدات الصحية
  tab_wood: 'tab_wood', // الأبواب
  tab_gypsum: 'tab_other', // أخرى
  tab_marble: 'tab_other', // أخرى (merged with جبس بورد)
};

export function migrateData(data: AppData): AppData {
  if (data.version >= 2) return data;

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

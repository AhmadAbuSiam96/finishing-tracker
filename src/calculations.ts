import type { AppData, Item } from './types';

export function tabTotal(items: Item[], tabId: string): number {
  return items.reduce((sum, item) => (item.tabId === tabId ? sum + (Number(item.cost) || 0) : sum), 0);
}

export function sumItems(items: Item[]): number {
  return items.reduce((sum, item) => sum + (Number(item.cost) || 0), 0);
}

export function sortedTabs(data: AppData) {
  return [...data.tabs].sort((a, b) => a.order - b.order);
}

export function regularCost(data: AppData): number {
  const ids = new Set(data.tabs.filter((t) => t.kind === 'normal').map((t) => t.id));
  return data.items.reduce((s, i) => (ids.has(i.tabId) ? s + (Number(i.cost) || 0) : s), 0);
}

export function aliSentTotal(data: AppData): number {
  const ids = new Set(data.tabs.filter((t) => t.kind === 'aliSent').map((t) => t.id));
  return data.items.reduce((s, i) => (ids.has(i.tabId) ? s + (Number(i.cost) || 0) : s), 0);
}

/** Sent to the contractor minus the cost of all regular tabs. */
export function aliBalance(data: AppData): number {
  return aliSentTotal(data) - regularCost(data);
}

export function grandTotal(data: AppData): number {
  return sumItems(data.items);
}

export function overviewRows(data: AppData) {
  return sortedTabs(data).map((t) => ({
    id: t.id,
    name: t.name,
    kind: t.kind,
    color: t.color,
    icon: t.icon,
    total: tabTotal(data.items, t.id),
    count: data.items.filter((i) => i.tabId === t.id).length,
  }));
}

export function recentActivity(data: AppData, limit = 10) {
  return [...data.changeLog]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, limit);
}

/** Whole dinars only: the fraction is cut, not rounded (120.90 -> 120). */
export function wholeMoney(value: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

export function formatMoney(value: number, currency = 'JOD'): string {
  const n = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(wholeMoney(value) || 0);
  return currency === 'JOD' ? `${n} د.أ` : `${n} ${currency}`;
}

export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

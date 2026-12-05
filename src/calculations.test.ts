import { describe, expect, it } from 'vitest';
import { defaultData, uid } from './defaults';
import {
  aliBalance, aliSentTotal, formatDate, formatMoney,
  grandTotal, overviewRows, recentActivity, regularCost, tabTotal,
} from './calculations';
import type { AppData, Item } from './types';

function item(tabId: string, cost: number, id = uid()): Item {
  const now = new Date().toISOString();
  return { id, tabId, date: '2026-11-24', cost, note: 'اختبار', extras: {}, createdAt: now, updatedAt: now };
}

function fixture(): AppData {
  const data = defaultData();
  data.items = [
    item('ali_sent', 1000),
    item('ali_sent', 500),
    item('tab_plaster', 700),
    item('tab_tiles', 200),
  ];
  data.changeLog = [
    { id: 'c1', at: '2026-11-23T10:00:00.000Z', action: 'add', summary: 'أول' },
    { id: 'c2', at: '2026-11-24T10:00:00.000Z', action: 'edit', summary: 'ثاني' },
  ];
  return data;
}

describe('calculations', () => {
  it('sums a single tab', () => {
    const d = fixture();
    expect(tabTotal(d.items, 'ali_sent')).toBe(1500);
    expect(tabTotal(d.items, 'tab_tiles')).toBe(200);
  });

  it('separates regular costs, contractor ledger and balance', () => {
    const d = fixture();
    expect(regularCost(d)).toBe(900);
    expect(aliSentTotal(d)).toBe(1500);
    expect(aliBalance(d)).toBe(600);
    expect(grandTotal(d)).toBe(2400);
  });

  it('builds overview rows for every tab', () => {
    const d = fixture();
    const rows = overviewRows(d);
    expect(rows).toHaveLength(d.tabs.length);
    expect(rows.find((r) => r.id === 'ali_sent')?.total).toBe(1500);
    expect(rows.find((r) => r.id === 'tab_plaster')?.count).toBe(1);
  });

  it('returns newest activity first', () => {
    const d = fixture();
    expect(recentActivity(d, 1)[0].summary).toBe('ثاني');
  });

  it('formats money and dates', () => {
    expect(formatMoney(1234.5)).toBe('1,234 د.أ');
    expect(formatMoney(120.9)).toBe('120 د.أ');
    expect(formatMoney(-120.9)).toBe('-120 د.أ');
    expect(formatMoney(-3)).toBe('-3 د.أ');
    expect(formatDate('2026-11-24')).toBe('24/11/2026');
  });

  it('handles empty data without NaN', () => {
    const d = defaultData();
    expect(aliBalance(d)).toBe(0);
    expect(grandTotal(d)).toBe(0);
  });
});

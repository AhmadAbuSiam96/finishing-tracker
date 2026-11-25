import { describe, expect, it } from 'vitest';
import { defaultData, uid } from './defaults';
import { buildReport, escapeHtml, NOTIFY_EMAIL } from './report';
import type { AppData, Item } from './types';

function item(tabId: string, cost: number): Item {
  const now = new Date().toISOString();
  return { id: uid(), tabId, date: '2026-11-25', cost, note: 'اختبار', extras: {}, createdAt: now, updatedAt: now };
}

function fixture(): AppData {
  const data = defaultData();
  data.items = [item('ali_sent', 1000), item('tab_plaster', 400)];
  return data;
}

describe('SMTP report', () => {
  it('builds a report without the removed contractor payouts', () => {
    const report = buildReport(fixture(), null);
    expect(report.text).toContain('400.00 د.أ');
    expect(report.text).toContain('1,000.00 د.أ');
    expect(report.text).toContain('600.00 د.أ');
    expect(report.text).not.toContain('مدفوعات المتعهد');
    expect(report.html).toContain('بناء العظم');
    expect(report.html).toContain('النسخة الاحتياطية محفوظة محلياً');
  });

  it('escapes HTML coming from tab names and notes', () => {
    expect(escapeHtml('<b>&"')).toBe('&lt;b&gt;&amp;&quot;');
  });

  it('uses the hardcoded recipient', () => {
    expect(NOTIFY_EMAIL).toBe('ahmad.abu.siam.pro@gmail.com');
    expect(buildReport(fixture(), null).subject).toContain('تقرير التشطيب');
  });
});

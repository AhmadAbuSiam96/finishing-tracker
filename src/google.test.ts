import { describe, expect, it } from 'vitest';
import { defaultData, uid } from './defaults';
import { buildRawEmail, buildReport, escapeHtml, NOTIFY_EMAIL } from './google';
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

describe('direct Gmail report', () => {
  it('builds a report without the removed Ali payouts', () => {
    const report = buildReport(fixture(), null, 'https://drive.example/file');
    expect(report.plain).toContain('400.00 د.أ');
    expect(report.plain).toContain('1,000.00 د.أ');
    expect(report.plain).toContain('600.00 د.أ');
    expect(report.plain).not.toContain('مدفوعات علي');
    expect(report.html).toContain('بناء العظم');
    expect(report.html).toContain('https://drive.example/file');
  });

  it('escapes HTML coming from tab names and notes', () => {
    expect(escapeHtml('<b>&"')).toBe('&lt;b&gt;&amp;&quot;');
  });

  it('encodes a base64url Gmail message with the hardcoded recipient', () => {
    const report = buildReport(fixture(), null, '');
    const raw = buildRawEmail(NOTIFY_EMAIL, report.subject, report.plain, report.html);
    expect(raw).not.toMatch(/[+/=]/);
    const standard = raw.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(standard + '='.repeat((4 - (standard.length % 4)) % 4));
    expect(decoded).toContain(`To: ${NOTIFY_EMAIL}`);
    expect(decoded).toContain('Content-Type: multipart/alternative');
    expect(decoded).toContain('Content-Transfer-Encoding: base64');
  });
});

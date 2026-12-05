import {
  aliBalance, aliSentTotal, formatDate, formatMoney, overviewRows,
  regularCost, sortedTabs,
} from './calculations';
import type { AppData, ChangeLog } from './types';

export const NOTIFY_EMAIL = 'ahmad.abu.siam.pro@gmail.com';
export const REPORT_TITLE = 'تشطيب بيت ابراهيم ابو صيام البحيرة';

export function escapeHtml(value: unknown): string {
  const map: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  };
  return String(value ?? '').replace(/[&<>"']/g, (ch) => map[ch]);
}

export function buildReport(data: AppData, change: ChangeLog | null) {
  const currency = data.settings?.currency;
  const money = (value: number) => formatMoney(value, currency);
  const time = new Date().toLocaleString('ar-JO');
  const regular = regularCost(data);
  const sent = aliSentTotal(data);
  const balance = aliBalance(data);
  const lastChange = change?.summary || '—';

  const text = [
    REPORT_TITLE,
    `وقت: ${time}`,
    `تكاليف: ${money(regular)}`,
    `مرسل: ${money(sent)}`,
    `رصيد: ${money(balance)}`,
    `تغيير: ${lastChange}`,
    'نسخة محلية.',
  ].join('\n');

  let html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#0f172a">';
  html += `<h2>${escapeHtml(REPORT_TITLE)}</h2><p>وقت: ${escapeHtml(time)}</p>`;
  html += '<table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>بند</th><th>قيمة</th></tr>';
  html += `<tr><td>تكاليف</td><td>${escapeHtml(money(regular))}</td></tr>`;
  html += `<tr><td>مرسل</td><td>${escapeHtml(money(sent))}</td></tr>`;
  html += `<tr><td>رصيد</td><td>${escapeHtml(money(balance))}</td></tr>`;
  html += `<tr><td>تغيير</td><td>${escapeHtml(lastChange)}</td></tr>`;
  html += '</table>';

  html += '<h3>تشطيبات</h3><table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>تشطيب</th><th>عدد</th><th>مجموع</th></tr>';
  for (const row of overviewRows(data)) {
    html += `<tr><td>${escapeHtml(row.name)}</td><td>${row.count}</td><td>${escapeHtml(money(row.total))}</td></tr>`;
  }
  html += '</table>';

  for (const tab of sortedTabs(data)) {
    const rows = data.items.filter((item) => item.tabId === tab.id);
    html += `<h3>${escapeHtml(tab.name)}</h3><table border="1" cellpadding="5" style="border-collapse:collapse">`;
    html += '<tr><th>تاريخ</th><th>مبلغ</th><th>ملاحظة</th></tr>';
    for (const item of rows) {
      html += `<tr><td>${escapeHtml(formatDate(item.date))}</td><td>${escapeHtml(money(item.cost))}</td><td>${escapeHtml(item.note)}</td></tr>`;
    }
    html += '</table>';
  }
  html += '<p>نسخة محلية.</p></div>';

  return { subject: `${REPORT_TITLE} - ${money(balance)}`, text, html };
}

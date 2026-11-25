import {
  aliBalance, aliSentTotal, formatDate, formatMoney, overviewRows,
  regularCost, sortedTabs,
} from './calculations';
import type { AppData, ChangeLog } from './types';

export const NOTIFY_EMAIL = 'ahmad.abu.siam.pro@gmail.com';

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
    'تقرير متتبع تكاليف التشطيب',
    `الوقت: ${time}`,
    `إجمالي التكاليف: ${money(regular)}`,
    `المرسل للمتعهد: ${money(sent)}`,
    `رصيد المتعهد: ${money(balance)}`,
    `آخر تغيير: ${lastChange}`,
    'النسخة الاحتياطية محفوظة محلياً في هذا المتصفح.',
  ].join('\n');

  let html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#0f172a">';
  html += `<h2>تقرير تكاليف التشطيب</h2><p>الوقت: ${escapeHtml(time)}</p>`;
  html += '<table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>البند</th><th>القيمة</th></tr>';
  html += `<tr><td>إجمالي التكاليف</td><td>${escapeHtml(money(regular))}</td></tr>`;
  html += `<tr><td>المرسل للمتعهد</td><td>${escapeHtml(money(sent))}</td></tr>`;
  html += `<tr><td>رصيد المتعهد</td><td>${escapeHtml(money(balance))}</td></tr>`;
  html += `<tr><td>آخر تغيير</td><td>${escapeHtml(lastChange)}</td></tr>`;
  html += '</table>';

  html += '<h3>التبويبات</h3><table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>التبويب</th><th>عدد العناصر</th><th>المجموع</th></tr>';
  for (const row of overviewRows(data)) {
    html += `<tr><td>${escapeHtml(row.name)}</td><td>${row.count}</td><td>${escapeHtml(money(row.total))}</td></tr>`;
  }
  html += '</table>';

  for (const tab of sortedTabs(data)) {
    const rows = data.items.filter((item) => item.tabId === tab.id);
    html += `<h3>${escapeHtml(tab.name)}</h3><table border="1" cellpadding="5" style="border-collapse:collapse">`;
    html += '<tr><th>التاريخ</th><th>المبلغ</th><th>الملاحظة</th></tr>';
    for (const item of rows) {
      html += `<tr><td>${escapeHtml(formatDate(item.date))}</td><td>${escapeHtml(money(item.cost))}</td><td>${escapeHtml(item.note)}</td></tr>`;
    }
    html += '</table>';
  }
  html += '<p>النسخة الاحتياطية محفوظة محلياً في هذا المتصفح.</p></div>';

  return { subject: `تقرير التشطيب - ${money(balance)}`, text, html };
}

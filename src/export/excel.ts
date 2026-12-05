import * as XLSX from 'xlsx';
import type { AppData } from '../types';
import { aliBalance, aliSentTotal, formatDate, grandTotal, overviewRows, regularCost, sortedTabs, tabTotal, wholeMoney } from '../calculations';
import { REPORT_TITLE } from '../report';
import { stamp } from './download';

function safeSheetName(name: string, used: Set<string>): string {
  const base = (name || 'ورقة').replace(/[\\/?*[\]:]/g, '_').slice(0, 28) || 'ورقة';
  let candidate = base;
  let i = 2;
  while (used.has(candidate)) {
    const suffix = `(${i++})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(candidate);
  return candidate;
}

export function exportExcel(data: AppData): void {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();

  const overview: (string | number)[][] = [
    [REPORT_TITLE],
    ['تاريخ', formatDate(new Date().toISOString().slice(0, 10))],
    [],
    ['تكاليف', wholeMoney(regularCost(data))],
    ['مرسل', wholeMoney(aliSentTotal(data))],
    ['رصيد', wholeMoney(aliBalance(data))],
    ['إجمالي', wholeMoney(grandTotal(data))],
    [],
    ['تبويب', 'عدد', 'مجموع', 'نوع'],
  ];
  for (const row of overviewRows(data)) {
    overview.push([row.name, row.count, wholeMoney(row.total), row.kind === 'aliSent' ? 'مرسل' : 'عادي']);
  }
  const overviewSheet = XLSX.utils.aoa_to_sheet(overview);
  overviewSheet['!cols'] = [{ wch: 34 }, { wch: 16 }, { wch: 18 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, overviewSheet, safeSheetName('الرئيسية', used));

  for (const tab of sortedTabs(data)) {
    const rows: (string | number)[][] = [];
    const header = [tab.fieldLabels.date, tab.fieldLabels.cost, tab.fieldLabels.note, ...tab.extraFields.map((f) => f.name)];
    rows.push(header);
    const items = data.items.filter((i) => i.tabId === tab.id).sort((a, b) => (a.date < b.date ? -1 : 1));
    for (const item of items) {
      rows.push([formatDate(item.date), wholeMoney(Number(item.cost) || 0), item.note, ...tab.extraFields.map((f) => item.extras[f.id] || '')]);
    }
    rows.push(['إجمالي', wholeMoney(tabTotal(data.items, tab.id)), '', ...tab.extraFields.map(() => '')]);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 40 }, ...tab.extraFields.map(() => ({ wch: 20 }))];
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName(tab.name, used));
  }

  XLSX.writeFile(wb, `finishing-tracker-${stamp()}.xlsx`);
}

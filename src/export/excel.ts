import * as XLSX from 'xlsx';
import type { AppData } from '../types';
import { aliBalance, aliSentTotal, formatDate, grandTotal, overviewRows, regularCost, sortedTabs, tabTotal, wholeMoney } from '../calculations';
import { REPORT_TITLE } from '../report';
import { stamp } from './download';

function safeSheetName(name: string, used: Set<string>): string {
  const base = (name || '????').replace(/[\\/?*[\]:]/g, '_').slice(0, 28) || '????';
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
    ['?????', formatDate(new Date().toISOString().slice(0, 10))],
    [],
    ['???????', wholeMoney(regularCost(data))],
    ['????', wholeMoney(aliSentTotal(data))],
    ['????', wholeMoney(aliBalance(data))],
    ['????????', wholeMoney(grandTotal(data))],
    [],
    ['???????', '???', '?????', '???'],
  ];
  for (const row of overviewRows(data)) {
    overview.push([row.name, row.count, wholeMoney(row.total), row.kind === 'aliSent' ? '????' : '????']);
  }
  const overviewSheet = XLSX.utils.aoa_to_sheet(overview);
  overviewSheet['!cols'] = [{ wch: 34 }, { wch: 16 }, { wch: 18 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, overviewSheet, safeSheetName('??????', used));

  for (const tab of sortedTabs(data)) {
    const rows: (string | number)[][] = [];
    const header = [tab.fieldLabels.date, tab.fieldLabels.cost, tab.fieldLabels.note, ...tab.extraFields.map((f) => f.name)];
    rows.push(header);
    const items = data.items.filter((i) => i.tabId === tab.id).sort((a, b) => (a.date < b.date ? -1 : 1));
    for (const item of items) {
      rows.push([formatDate(item.date), wholeMoney(Number(item.cost) || 0), item.note, ...tab.extraFields.map((f) => item.extras[f.id] || '')]);
    }
    rows.push(['????????', wholeMoney(tabTotal(data.items, tab.id)), '', ...tab.extraFields.map(() => '')]);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 40 }, ...tab.extraFields.map(() => ({ wch: 20 }))];
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName(tab.name, used));
  }

  const docs = (data.docs || []).slice().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  if (docs.length) {
    const photoRows: (string | number)[][] = [['???????', '???????', '??????', '???? ?????? (Data URL)']];
    for (const tab of sortedTabs(data)) {
      for (const doc of docs.filter((d) => d.tabId === tab.id)) {
        photoRows.push([tab.name, formatDate(doc.date), doc.note || '', doc.dataUrl]);
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(photoRows);
    ws['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 40 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName('?????', used));
  }

  XLSX.writeFile(wb, `finishing-tracker-${stamp()}.xlsx`);
}

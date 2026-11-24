import { AlignmentType, Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { AppData } from '../types';
import { aliBalance, aliPayoutsTotal, aliSentTotal, formatDate, grandTotal, overviewRows, regularCost, sortedTabs, tabTotal } from '../calculations';
import { downloadBlob, stamp } from './download';

function p(text: string, bold = false, size = 22): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, bold, size })],
    alignment: AlignmentType.RIGHT,
    bidirectional: true,
  });
}

function cell(text: string, bold = false): TableCell {
  return new TableCell({ children: [p(text, bold, 20)] });
}

function table(rows: string[][]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map((row, i) => new TableRow({ children: row.map((v) => cell(v, i === 0)) })),
  });
}

export async function exportWord(data: AppData): Promise<void> {
  const children: Array<Paragraph | Table> = [];
  children.push(p('متتبع تكاليف التشطيب - الأردن', true, 32));
  children.push(p(`تاريخ التصدير: ${formatDate(new Date().toISOString().slice(0, 10))}`));
  children.push(p(' '));
  children.push(p('الملخص', true, 28));
  children.push(table([
    ['البند', 'القيمة'],
    ['إجمالي تكاليف التشطيب', String(regularCost(data))],
    ['المبلغ المرسل لعلي', String(aliSentTotal(data))],
    ['مدفوعات علي', String(aliPayoutsTotal(data))],
    ['رصيد علي (المرسل - التكاليف)', String(aliBalance(data))],
    ['الإجمالي العام', String(grandTotal(data))],
  ]));
  children.push(p(' '));
  children.push(p('التبويبات', true, 28));
  children.push(table([
    ['التبويب', 'عدد العناصر', 'المجموع'],
    ...overviewRows(data).map((r) => [r.name, String(r.count), String(r.total)]),
  ]));

  for (const tab of sortedTabs(data)) {
    children.push(p(' '));
    children.push(p(tab.name, true, 28));
    children.push(table([
      [tab.fieldLabels.date, tab.fieldLabels.cost, tab.fieldLabels.note, ...tab.extraFields.map((f) => f.name)],
      ...data.items
        .filter((i) => i.tabId === tab.id)
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((i) => [formatDate(i.date), String(i.cost || 0), i.note, ...tab.extraFields.map((f) => i.extras[f.id] || '')]),
      ['الإجمالي', String(tabTotal(data.items, tab.id)), '', ...tab.extraFields.map(() => '')],
    ]));
  }

  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `finishing-tracker-${stamp()}.docx`);
}

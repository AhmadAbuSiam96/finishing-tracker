import { AlignmentType, Document, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { AppData } from '../types';
import { aliBalance, aliSentTotal, formatDate, formatMoney, grandTotal, overviewRows, regularCost, sortedTabs, tabTotal } from '../calculations';
import { REPORT_TITLE } from '../report';
import { downloadBlob, stamp } from './download';

function p(text: string, bold = false, size = 22): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, bold, size, font: 'Arial' })],
    alignment: AlignmentType.RIGHT,
    bidirectional: true,
    spacing: { after: 120 },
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

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = (dataUrl.split(',')[1] || '').trim();
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function dataUrlToImageType(dataUrl: string): 'jpg' | 'png' | 'gif' {
  const m = /^data:image\/([a-zA-Z0-9+.-]+);/i.exec(dataUrl);
  const t = (m?.[1] || 'jpeg').toLowerCase();
  if (t.includes('png')) return 'png';
  if (t.includes('gif')) return 'gif';
  return 'jpg';
}

async function imageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1200, height: img.naturalHeight || 900 });
    img.onerror = () => resolve({ width: 1200, height: 900 });
    img.src = dataUrl;
  });
}

export async function exportWord(data: AppData): Promise<void> {
  const children: Array<Paragraph | Table> = [];
  children.push(p(REPORT_TITLE, true, 32));
  children.push(p(`تاريخ: ${formatDate(new Date().toISOString().slice(0, 10))}`));
  children.push(p('ملخص', true, 28));
  children.push(table([
    ['البند', 'القيمة'],
    ['تشطيبات', formatMoney(regularCost(data))],
    ['مرسل للمتعهد', formatMoney(aliSentTotal(data))],
    ['رصيد', formatMoney(aliBalance(data))],
    ['الإجمالي', formatMoney(grandTotal(data))],
  ]));
  children.push(p('التشطيبات', true, 28));
  children.push(table([
    ['التشطيب', 'عدد', 'مجموع'],
    ...overviewRows(data).map((r) => [r.name, String(r.count), formatMoney(r.total)]),
  ]));

  for (const tab of sortedTabs(data)) {
    children.push(p(tab.name, true, 28));
    children.push(table([
      [tab.fieldLabels.date, tab.fieldLabels.cost, tab.fieldLabels.note, ...tab.extraFields.map((f) => f.name)],
      ...data.items
        .filter((i) => i.tabId === tab.id)
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((i) => [formatDate(i.date), formatMoney(i.cost), i.note, ...tab.extraFields.map((f) => i.extras[f.id] || '')]),
      ['الإجمالي', formatMoney(tabTotal(data.items, tab.id)), '', ...tab.extraFields.map(() => '')],
    ]));
  }

  const docs = (data.docs || []).slice().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  if (docs.length) {
    children.push(p('الصور / التوثيق', true, 28));
    for (const tab of sortedTabs(data)) {
      const tabDocs = docs.filter((d) => d.tabId === tab.id);
      if (!tabDocs.length) continue;
      children.push(p(`${tab.name} (${tabDocs.length})`, true, 24));
      for (const doc of tabDocs) {
        const size = await imageSize(doc.dataUrl);
        const maxW = 520;
        const scale = Math.min(1, maxW / Math.max(1, size.width));
        const w = Math.max(80, Math.round(size.width * scale));
        const h = Math.max(60, Math.round(size.height * scale));
        children.push(new Paragraph({
          alignment: AlignmentType.RIGHT,
          bidirectional: true,
          spacing: { before: 80, after: 80 },
          children: [new ImageRun({ data: dataUrlToUint8Array(doc.dataUrl), transformation: { width: w, height: h }, type: dataUrlToImageType(doc.dataUrl) })],
        }));
        children.push(p([tab.name, formatDate(doc.date), doc.note || ''].filter(Boolean).join(' - '), false, 18));
      }
    }
  }

  const doc = new Document({ sections: [{ properties: { page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } } }, children }] });
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `finishing-tracker-${stamp()}.docx`);
}

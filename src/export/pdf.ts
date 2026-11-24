import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { AppData } from '../types';
import { aliBalance, aliPayoutsTotal, aliSentTotal, formatDate, grandTotal, overviewRows, regularCost, sortedTabs, tabTotal } from '../calculations';
import { downloadBlob, stamp } from './download';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const th = 'border:1px solid #cbd5e1;padding:5px 7px;background:#e2e8f0;font-weight:bold;text-align:right;';
const td = 'border:1px solid #cbd5e1;padding:5px 7px;text-align:right;';

function table(headers: string[], rows: Array<Array<string | number>>): string {
  return `<table style="width:100%;border-collapse:collapse;margin:8px 0 18px;font-size:12px;">
    <thead><tr>${headers.map((h) => `<th style="${th}">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td style="${td}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>`;
}

function reportHtml(data: AppData): string {
  const parts: string[] = [];
  parts.push('<div style="font-family:Tahoma,Arial,sans-serif;color:#0f172a;direction:rtl;text-align:right;">');
  parts.push('<h1 style="font-size:22px;margin:0 0 6px;">متتبع تكاليف التشطيب - الأردن</h1>');
  parts.push(`<p style="font-size:12px;color:#475569;margin:0 0 14px;">تاريخ التصدير: ${esc(formatDate(new Date().toISOString().slice(0, 10)))}</p>`);
  parts.push('<h2 style="font-size:16px;margin:10px 0;">الملخص</h2>');
  parts.push(table(['البند', 'القيمة'], [
    ['إجمالي تكاليف التشطيب', regularCost(data)],
    ['المبلغ المرسل لعلي', aliSentTotal(data)],
    ['مدفوعات علي', aliPayoutsTotal(data)],
    ['رصيد علي (المرسل - التكاليف)', aliBalance(data)],
    ['الإجمالي العام', grandTotal(data)],
  ]));
  parts.push('<h2 style="font-size:16px;margin:10px 0;">التبويبات</h2>');
  parts.push(table(['التبويب', 'عدد العناصر', 'المجموع'], overviewRows(data).map((r) => [r.name, r.count, r.total])));
  for (const tab of sortedTabs(data)) {
    parts.push(`<h2 style="font-size:16px;margin:14px 0 4px;color:${esc(tab.color)};">${esc(tab.icon)} ${esc(tab.name)}</h2>`);
    parts.push(table(
      [tab.fieldLabels.date, tab.fieldLabels.cost, tab.fieldLabels.note, ...tab.extraFields.map((f) => f.name)],
      [
        ...data.items.filter((i) => i.tabId === tab.id).sort((a, b) => (a.date < b.date ? -1 : 1))
          .map((i) => [formatDate(i.date), i.cost || 0, i.note, ...tab.extraFields.map((f) => i.extras[f.id] || '')]),
        ['الإجمالي', tabTotal(data.items, tab.id), '', ...tab.extraFields.map(() => '')],
      ],
    ));
  }
  parts.push('</div>');
  return parts.join('');
}

export async function exportPdf(data: AppData): Promise<void> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:794px;background:#ffffff;padding:20px;';
  host.innerHTML = reportHtml(data);
  document.body.appendChild(host);
  try {
    const canvas = await html2canvas(host, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const img = canvas.toDataURL('image/png');
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 10;
    const imgW = pageW - 2 * margin;
    const imgH = (canvas.height * imgW) / canvas.width;
    const usable = pageH - 2 * margin;
    let heightLeft = imgH;
    let position = margin;
    pdf.addImage(img, 'PNG', margin, position, imgW, imgH);
    heightLeft -= usable;
    while (heightLeft > 0) {
      position -= usable;
      pdf.addPage();
      pdf.addImage(img, 'PNG', margin, position, imgW, imgH);
      heightLeft -= usable;
    }
    downloadBlob(pdf.output('blob'), `finishing-tracker-${stamp()}.pdf`);
  } finally {
    host.remove();
  }
}

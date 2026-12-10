import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { AppData } from '../types';
import { aliBalance, aliSentTotal, formatDate, formatMoney, grandTotal, overviewRows, regularCost, sortedTabs, tabTotal } from '../calculations';
import { REPORT_TITLE } from '../report';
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
  parts.push(`<h1 style="font-size:22px;margin:0 0 6px;">${esc(REPORT_TITLE)}</h1>`);
  parts.push(`<p style="font-size:12px;color:#475569;margin:0 0 14px;">تاريخ: ${esc(formatDate(new Date().toISOString().slice(0, 10)))}</p>`);
  parts.push('<h2 style="font-size:16px;margin:10px 0;">ملخص</h2>');
  parts.push(table(['البند', 'القيمة'], [
    ['تشطيبات', formatMoney(regularCost(data))],
    ['مرسل للمتعهد', formatMoney(aliSentTotal(data))],
    ['رصيد', formatMoney(aliBalance(data))],
    ['الإجمالي', formatMoney(grandTotal(data))],
  ]));
  parts.push('<h2 style="font-size:16px;margin:10px 0;">التشطيبات</h2>');
  parts.push(table(['التشطيب', 'عدد', 'مجموع'], overviewRows(data).map((r) => [r.name, r.count, formatMoney(r.total)])));
  for (const tab of sortedTabs(data)) {
    parts.push(`<h2 style="font-size:16px;margin:14px 0 4px;color:${esc(tab.color)};">${esc(tab.name)}</h2>`);
    parts.push(table(
      [tab.fieldLabels.date, tab.fieldLabels.cost, tab.fieldLabels.note, ...tab.extraFields.map((f) => f.name)],
      [
        ...data.items.filter((i) => i.tabId === tab.id).sort((a, b) => (a.date < b.date ? -1 : 1))
          .map((i) => [formatDate(i.date), formatMoney(i.cost), i.note, ...tab.extraFields.map((f) => i.extras[f.id] || '')]),
        ['الإجمالي', formatMoney(tabTotal(data.items, tab.id)), '', ...tab.extraFields.map(() => '')],
      ],
    ));
  }
  parts.push('</div>');
  return parts.join('');
}

async function imageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || img.width || 1200, height: img.naturalHeight || img.height || 900 });
    img.onerror = () => resolve({ width: 1200, height: 900 });
    img.src = dataUrl;
  });
}

function imageFormat(dataUrl: string): 'JPEG' | 'PNG' | 'WEBP' {
  const m = /^data:image\/([a-zA-Z0-9+.-]+);/i.exec(dataUrl);
  const t = (m?.[1] || 'jpeg').toLowerCase();
  if (t.includes('png')) return 'PNG';
  if (t.includes('webp')) return 'WEBP';
  return 'JPEG';
}

async function renderCaption(text: string): Promise<HTMLCanvasElement> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:794px;background:#ffffff;padding:8px 12px;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#334155;font-size:14px;line-height:1.7;';
  host.textContent = text;
  document.body.appendChild(host);
  try {
    return await html2canvas(host, { scale: 2, backgroundColor: '#ffffff', logging: false });
  } finally {
    host.remove();
  }
}

export async function exportPdf(data: AppData): Promise<void> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:794px;background:#ffffff;padding:28px 24px;';
  host.innerHTML = reportHtml(data);
  document.body.appendChild(host);
  try {
    const canvas = await html2canvas(host, { scale: 3, backgroundColor: '#ffffff', useCORS: true, logging: false, imageTimeout: 0 });
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const marginX = 10;
    const marginY = 18;
    const contentW = pageW - 2 * marginX;
    const usable = pageH - 2 * marginY;
    const pxPerMm = canvas.width / contentW;
    const pageSlicePx = Math.floor(usable * pxPerMm);
    let page = 0;
    for (let y = 0; y < canvas.height; y += pageSlicePx) {
      const sliceH = Math.min(pageSlicePx, canvas.height - y);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = sliceH;
      const ctx = slice.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
      const img = slice.toDataURL('image/png');
      const sliceHmm = (sliceH * contentW) / canvas.width;
      if (page > 0) pdf.addPage();
      pdf.addImage(img, 'PNG', marginX, marginY, contentW, sliceHmm);
      page += 1;
    }

    const docs = (data.docs || []).slice().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    const tabNameById = new Map(data.tabs.map((t) => [t.id, t.name]));
    for (const doc of docs) {
      pdf.addPage();
      const caption = [tabNameById.get(doc.tabId) || 'تشطيب', formatDate(doc.date), doc.note || ''].filter(Boolean).join(' - ');
      const capCanvas = await renderCaption(caption);
      const capH = Math.min(24, (capCanvas.height * contentW) / capCanvas.width);
      const capY = pageH - marginY - capH;
      const imgAreaTop = marginY;
      const imgAreaH = Math.max(40, usable - capH - 4);
      const imgAreaW = contentW;

      const size = await imageSize(doc.dataUrl);
      const ratio = size.width / Math.max(1, size.height);
      let drawW = imgAreaW;
      let drawH = drawW / ratio;
      if (drawH > imgAreaH) {
        drawH = imgAreaH;
        drawW = drawH * ratio;
      }
      const drawX = marginX + (imgAreaW - drawW) / 2;
      const drawY = imgAreaTop + (imgAreaH - drawH) / 2;

      pdf.addImage(doc.dataUrl, imageFormat(doc.dataUrl), drawX, drawY, drawW, drawH, undefined, 'FAST');
      pdf.addImage(capCanvas.toDataURL('image/png'), 'PNG', marginX, capY, contentW, capH);
    }

    downloadBlob(pdf.output('blob'), `finishing-tracker-${stamp()}.pdf`);
  } finally {
    host.remove();
  }
}

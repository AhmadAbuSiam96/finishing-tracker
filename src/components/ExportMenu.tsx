import { useState } from 'react';
import { useStore } from '../store';

interface Props {
  onClose: () => void;
}

export function ExportMenu({ onClose }: Props) {
  const data = useStore((s) => s.data);
  const setToast = useStore((s) => s.setToast);
  const [busy, setBusy] = useState('');

  async function run(kind: 'excel' | 'word' | 'pdf') {
    setBusy(kind);
    try {
      if (kind === 'excel') {
        const { exportExcel } = await import('../export/excel');
        exportExcel(data);
      }
      if (kind === 'word') {
        const { exportWord } = await import('../export/word');
        await exportWord(data);
      }
      if (kind === 'pdf') {
        const { exportPdf } = await import('../export/pdf');
        await exportPdf(data);
      }
      setToast(`تم إنشاء ملف ${kind.toUpperCase()}`);
      onClose();
    } catch (err) {
      setToast(`فشل التصدير: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal small" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>تصدير البيانات</h2>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>
        <p className="muted">سيتضمن الملف الملخص وكل التبويبات والتواريخ والملاحظات.</p>
        <button className="wide" disabled={!!busy} onClick={() => void run('excel')}>📊 Excel {busy === 'excel' ? '...' : ''}</button>
        <button className="wide" disabled={!!busy} onClick={() => void run('word')}>📄 Word {busy === 'word' ? '...' : ''}</button>
        <button className="wide" disabled={!!busy} onClick={() => void run('pdf')}>🧾 PDF {busy === 'pdf' ? '...' : ''}</button>
      </div>
    </div>
  );
}

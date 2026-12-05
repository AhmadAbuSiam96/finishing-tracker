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
      setToast(`تم ${kind.toUpperCase()}`);
      onClose();
    } catch (err) {
      setToast(`فشل: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal small" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>تصدير</h2>
          <div className="modal-head-actions">
            <button className="ghost back-btn" onClick={onClose}>→ رجوع</button>
            <button className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
          </div>
        </div>
        <p className="muted">الرئيسية + تبويبات + تواريخ.</p>
        <button className="wide" disabled={!!busy} onClick={() => void run('excel')}>📊 Excel {busy === 'excel' ? '...' : ''}</button>
        <button className="wide" disabled={!!busy} onClick={() => void run('word')}>📄 Word {busy === 'word' ? '...' : ''}</button>
        <button className="wide" disabled={!!busy} onClick={() => void run('pdf')}>🧾 PDF {busy === 'pdf' ? '...' : ''}</button>
      </div>
    </div>
  );
}

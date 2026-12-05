import { useEffect, useState } from 'react';
import type { BackupMeta } from '../types';
import { getBackup, listBackups } from '../sync';
import { useStore } from '../store';

interface Props {
  onClose: () => void;
}

export function RestoreDialog({ onClose }: Props) {
  const replaceData = useStore((s) => s.replaceData);
  const setToast = useStore((s) => s.setToast);
  const [backups, setBackups] = useState<BackupMeta[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      setBackups(listBackups());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  async function restore(b: BackupMeta) {
    if (!window.confirm(`استعادة ${b.name}؟ سيُستبدل الحالي.`)) return;
    setBusy(true);
    try {
      const data = await getBackup(b.id);
      replaceData(data);
      setToast('تمت الاستعادة');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function download(b: BackupMeta) {
    try {
      const data = getBackup(b.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = b.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>استعادة</h2>
          <div className="modal-head-actions">
            <button className="ghost back-btn" onClick={onClose}>→ رجوع</button>
            <button className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        {backups.length === 0 && !error && <p className="muted">لا نسخ — تحديث للبدء</p>}
        <ul className="backups">
          {backups.map((b) => (
            <li key={b.id}>
              <span>{b.name}</span>
              <button className="ghost" disabled={busy} onClick={() => void restore(b)}>استعادة</button>
              <button className="ghost" disabled={busy} onClick={() => download(b)}>تنزيل</button>
            </li>
          ))}
        </ul>
        <p className="foot-note">آخر ٥٠ نسخة محلياً — نزّل للاحتفاظ.</p>
      </div>
    </div>
  );
}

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
    listBackups(true)
      .then((list) => setBackups(list.slice().reverse()))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  async function restore(b: BackupMeta) {
    if (!window.confirm(`استعادة النسخة ${b.name}؟ سيتم استبدال البيانات الحالية.`)) return;
    setBusy(true);
    try {
      const data = await getBackup(b.id, true);
      replaceData(data);
      setToast('تمت الاستعادة وسيتم حفظ النسخة الجديدة في Drive');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>استعادة نسخة احتياطية</h2>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>
        {error && <p className="error">{error}</p>}
        {backups.length === 0 && !error && <p className="muted">جاري تحميل النسخ من Google Drive...</p>}
        <ul className="backups">
          {backups.map((b) => (
            <li key={b.id}>
              <span>{b.name}</span>
              <button className="ghost" disabled={busy} onClick={() => void restore(b)}>استعادة</button>
            </li>
          ))}
        </ul>
        <p className="foot-note">تظهر آخر ٥٠ نسخة. كل تغيير ينشئ نسخة جديدة باسم يحتوي على التاريخ والوقت.</p>
      </div>
    </div>
  );
}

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
    if (!window.confirm(`استعادة النسخة ${b.name}؟ سيتم استبدال البيانات الحالية.`)) return;
    setBusy(true);
    try {
      const data = await getBackup(b.id);
      replaceData(data);
      setToast('تمت الاستعادة وسيتم حفظ نسخة جديدة محلياً');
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
          <h2>استعادة نسخة احتياطية</h2>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>
        {error && <p className="error">{error}</p>}
        {backups.length === 0 && !error && <p className="muted">لا توجد نسخة محلية بعد — سيتم إنشاء نسخة بعد أول تغيير أو بضغط «مزامنة».</p>}
        <ul className="backups">
          {backups.map((b) => (
            <li key={b.id}>
              <span>{b.name}</span>
              <button className="ghost" disabled={busy} onClick={() => void restore(b)}>استعادة</button>
              <button className="ghost" disabled={busy} onClick={() => download(b)}>تنزيل</button>
            </li>
          ))}
        </ul>
        <p className="foot-note">تظهر آخر ٥٠ نسخة محفوظة في هذا المتصفح. نزّل النسخة احتفاظاً بها خارج الجهاز، واستخدم «استعادة» للرجوع إليها.</p>
      </div>
    </div>
  );
}

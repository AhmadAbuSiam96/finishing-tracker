import { useEffect, useState } from 'react';
import { getSyncStatus, subscribeSync, type SyncStatus } from '../sync';

const LABELS: Record<SyncStatus['state'], string> = {
  idle: 'جاهز',
  saving: 'انتظار',
  'saving-now': 'حفظ...',
  saved: 'محفوظ',
  error: 'خطأ — إعادة',
  offline: 'بدون اتصال',
};

export function SyncBadge() {
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());
  useEffect(() => subscribeSync(setStatus), []);
  return (
    <span className={`sync-badge sync-${status.state}`} title={status.message || ''}>
      <span className="dot" /> {LABELS[status.state]}
      {status.at && <small> · {new Date(status.at).toLocaleTimeString('ar-JO', { hour: '2-digit', minute: '2-digit' })}</small>}
    </span>
  );
}

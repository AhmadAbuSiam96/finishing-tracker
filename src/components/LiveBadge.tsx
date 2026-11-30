import { useEffect, useState } from 'react';
import { getSharedStatus, subscribeShared, type SharedStatus } from '../shared';

const LABELS: Record<SharedStatus['state'], string> = {
  connecting: 'اتصال',
  live: 'مباشر',
  error: 'خطأ',
  offline: 'محلي',
};

const TITLES: Record<SharedStatus['state'], string> = {
  connecting: 'جارٍ الاتصال بالبيانات المشتركة',
  live: 'البيانات مشتركة بين كل الأجهزة',
  error: 'تعذر الاتصال — البيانات محفوظة محلياً',
  offline: 'بدون اتصال — البيانات محفوظة محلياً',
};

export function LiveBadge() {
  const [status, setStatus] = useState<SharedStatus>(getSharedStatus());
  useEffect(() => subscribeShared(setStatus), []);
  return (
    <span className={`live-badge live-${status.state}`} title={TITLES[status.state]}>
      <span className="dot" /> {LABELS[status.state]}
    </span>
  );
}

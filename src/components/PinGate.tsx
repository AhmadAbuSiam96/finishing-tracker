import { useState, type FormEvent } from 'react';
import { useStore } from '../store';

export function PinGate() {
  const data = useStore((s) => s.data);
  const unlock = useStore((s) => s.unlock);
  const setPin = useStore((s) => s.setPin);
  const hasPin = Boolean(data.settings.pinHash);
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!pin) {
      setError('أدخل الرمز');
      return;
    }
    setBusy(true);
    try {
      if (!hasPin) {
        if (pin !== confirm) {
          setError('الرمزان غير متطابقين');
          return;
        }
        if (pin.length < 4) {
          setError('استخدم ٤ أرقام على الأقل');
          return;
        }
        await setPin(pin);
      } else {
        const ok = await unlock(pin);
        if (!ok) setError('الرمز غير صحيح');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gate">
      <form className="gate-card" onSubmit={(e) => void submit(e)}>
        <div className="gate-icon">🔒</div>
        <h1>{hasPin ? 'متتبع تكاليف التشطيب' : 'إنشاء رمز الدخول'}</h1>
        <p>{hasPin ? 'أدخل الرمز لعرض بياناتك' : 'رمز بسيط يحمي التطبيق على هذا الجهاز'}</p>
        <label>
          {hasPin ? 'الرمز' : 'الرمز الجديد'}
          <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPinValue(e.target.value)} autoComplete="current-password" />
        </label>
        {!hasPin && (
          <label>
            تأكيد الرمز
            <input type="password" inputMode="numeric" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy} type="submit">{busy ? '...' : hasPin ? 'فتح' : 'إنشاء ودخول'}</button>
      </form>
    </div>
  );
}

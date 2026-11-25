import { useEffect, useState } from 'react';
import {
  getGoogleAuthState, signInGoogle, signOutGoogle, subscribeGoogleAuth,
  type GoogleAuthState,
} from '../google';
import { flush, getSyncStatus } from '../sync';
import { useStore } from '../store';

const LABELS: Record<GoogleAuthState, string> = {
  mock: 'Google',
  'signed-out': 'دخول Google',
  connected: 'Google ✓',
};

export function GoogleAuthButton() {
  const [state, setState] = useState<GoogleAuthState>(getGoogleAuthState());
  const [busy, setBusy] = useState(false);
  const setToast = useStore((s) => s.setToast);

  useEffect(() => subscribeGoogleAuth(setState), []);

  if (state === 'mock') return null;

  async function onClick() {
    if (busy) return;
    setBusy(true);
    try {
      if (state === 'connected') {
        signOutGoogle();
        setToast('تم تسجيل الخروج من Google');
      } else {
        await signInGoogle();
        setToast('تم تسجيل الدخول — جاري الحفظ في Drive');
        await flush(true);
        const message = getSyncStatus().message;
        if (message) setToast(message);
      }
    } catch (error) {
      setToast(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button onClick={() => void onClick()} title="Google" disabled={busy}>
      ☁️ <span>{LABELS[state]}</span>
    </button>
  );
}

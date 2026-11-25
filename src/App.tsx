import { useEffect, useState } from 'react';
import { useStore } from './store';
import { PinGate } from './components/PinGate';
import { SyncBadge } from './components/SyncBadge';
import { TabBar } from './components/TabBar';
import { Overview } from './components/Overview';
import { TabView } from './components/TabView';
import { SettingsPanel } from './components/SettingsPanel';
import { ExportMenu } from './components/ExportMenu';
import { RestoreDialog } from './components/RestoreDialog';
import { GoogleAuthButton } from './components/GoogleAuthButton';

export default function App() {
  const ready = useStore((s) => s.ready);
  const unlocked = useStore((s) => s.unlocked);
  const data = useStore((s) => s.data);
  const currentTab = useStore((s) => s.currentTab);
  const toast = useStore((s) => s.toast);
  const setToast = useStore((s) => s.setToast);
  const hydrate = useStore((s) => s.hydrate);
  const setCurrentTab = useStore((s) => s.setCurrentTab);
  const syncNow = useStore((s) => s.syncNow);
  const lock = useStore((s) => s.lock);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);

  useEffect(() => { void hydrate(); }, [hydrate]);
  useEffect(() => {
    const theme = data.settings.theme;
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151c1b' : '#f6f4f1');
  }, [data.settings.theme]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast, setToast]);

  if (!ready) return <div className="loading">جاري التحميل...</div>;
  if (!unlocked) return <PinGate />;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <h1>متتبع تكاليف التشطيب</h1>
          <SyncBadge />
        </div>
        <div className="header-actions">
          <GoogleAuthButton />
          <button onClick={() => void syncNow()} title="حفظ وإرسال الآن">💾 <span>مزامنة</span></button>
          <button onClick={() => setExportOpen(true)} title="تصدير">⬇️ <span>تصدير</span></button>
          <button onClick={() => setRestoreOpen(true)} title="استعادة">♻️ <span>استعادة</span></button>
          <button onClick={() => setSettingsOpen(true)} title="الإعدادات">⚙️ <span>إعدادات</span></button>
          <button onClick={lock} title="قفل">🔒 <span>قفل</span></button>
        </div>
      </header>

      <TabBar />

      <main>
        {currentTab === 'overview' ? (
          <Overview onOpenTab={setCurrentTab} />
        ) : (
          <TabView tabId={currentTab} />
        )}
      </main>

      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
      {exportOpen && <ExportMenu onClose={() => setExportOpen(false)} />}
      {restoreOpen && <RestoreDialog onClose={() => setRestoreOpen(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

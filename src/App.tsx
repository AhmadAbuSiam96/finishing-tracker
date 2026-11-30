import { useEffect, useState } from 'react';
import { useStore } from './store';
import { SyncBadge } from './components/SyncBadge';
import { LiveBadge } from './components/LiveBadge';
import { TabBar } from './components/TabBar';
import { Overview } from './components/Overview';
import { TabView } from './components/TabView';
import { SettingsPanel } from './components/SettingsPanel';
import { ExportMenu } from './components/ExportMenu';
import { RestoreDialog } from './components/RestoreDialog';

export default function App() {
  const ready = useStore((s) => s.ready);
  const data = useStore((s) => s.data);
  const currentTab = useStore((s) => s.currentTab);
  const toast = useStore((s) => s.toast);
  const setToast = useStore((s) => s.setToast);
  const hydrate = useStore((s) => s.hydrate);
  const setCurrentTab = useStore((s) => s.setCurrentTab);
  const syncNow = useStore((s) => s.syncNow);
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

  if (!ready) return <div className="loading">تحميل...</div>;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <h1>التشطيب</h1>
          <div className="brand-status">
            <SyncBadge />
            <LiveBadge />
          </div>
        </div>
        <div className="header-actions">
          <button onClick={() => void syncNow()} title="حفظ">💾 <span>مزامنة</span></button>
          <button onClick={() => setExportOpen(true)} title="تصدير">⬇️ <span>تصدير</span></button>
          <button onClick={() => setRestoreOpen(true)} title="استعادة">♻️ <span>استعادة</span></button>
          <button onClick={() => setSettingsOpen(true)} title="الإعدادات">⚙️ <span>إعدادات</span></button>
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

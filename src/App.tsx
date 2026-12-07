import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { TabBar } from './components/TabBar';
import { Overview } from './components/Overview';
import { TabView } from './components/TabView';
import { SettingsPanel } from './components/SettingsPanel';
import { ExportMenu } from './components/ExportMenu';
import { RestoreDialog } from './components/RestoreDialog';
import { PhotoGallery } from './components/PhotoGallery';
import {
  goBack, navState, parseView, pushView, replaceView,
  type MenuName, type View,
} from './navigation';

export default function App() {
  const ready = useStore((s) => s.ready);
  const data = useStore((s) => s.data);
  const currentTab = useStore((s) => s.currentTab);
  const toast = useStore((s) => s.toast);
  const setToast = useStore((s) => s.setToast);
  const hydrate = useStore((s) => s.hydrate);
  const syncNow = useStore((s) => s.syncNow);
  const [view, setView] = useState<View>({ kind: 'home' });
  const [showGallery, setShowGallery] = useState(false);
  const initialized = useRef(false);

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

  const applyView = (next: View) => {
    const store = useStore.getState();
    if (next.kind === 'tab') {
      if (store.data.tabs.some((t) => t.id === next.id)) {
        store.setCurrentTab(next.id);
        setView(next);
        return;
      }
      store.setCurrentTab('overview');
      setView({ kind: 'home' });
      replaceView({ kind: 'home' });
      return;
    }
    if (next.kind === 'home') {
      store.setCurrentTab('overview');
      setView(next);
      return;
    }
    setView(next);
  };

  useEffect(() => {
    if (!ready) return;
    const onPop = () => applyView(parseView(window.location.hash));
    if (!initialized.current) {
      initialized.current = true;
      const initial = parseView(window.location.hash);
      if (!navState()) {
        replaceView({ kind: 'home' });
        if (initial.kind !== 'home') pushView(initial);
      }
      applyView(initial);
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  /** Store-driven switches (add/delete/restore) keep the URL in step. */
  useEffect(() => {
    if (!ready || view.kind === 'menu') return;
    const expected = currentTab === 'overview' ? 'home' : currentTab;
    const actual = view.kind === 'home' ? 'home' : view.id;
    if (expected === actual) return;
    const next: View = currentTab === 'overview' ? { kind: 'home' } : { kind: 'tab', id: currentTab };
    replaceView(next);
    setView(next);
  }, [currentTab, ready, view]);

  const goTab = (id: string) => {
    useStore.getState().setCurrentTab(id);
    const next: View = { kind: 'tab', id };
    pushView(next);
    setView(next);
  };

  const openMenu = (menu: MenuName) => {
    const next: View = { kind: 'menu', menu };
    pushView(next);
    setView(next);
  };

  const closeMenu = () => {
    if (goBack()) return;
    const fallback: View = currentTab === 'overview' ? { kind: 'home' } : { kind: 'tab', id: currentTab };
    replaceView(fallback);
    setView(fallback);
  };

  const addTab = () => {
    useStore.getState().addTab();
    const id = useStore.getState().currentTab;
    const next: View = { kind: 'tab', id };
    pushView(next);
    setView(next);
  };

  if (!ready) return <div className="loading">تحميل...</div>;

  const menu = view.kind === 'menu' ? view.menu : null;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <h1>تشطيب بيت ابراهيم ابو صيام البحيرة</h1>
        </div>
        <div className="header-actions">
          <button onClick={() => void syncNow()} title="حفظ">تحديث</button>
          <button onClick={() => setShowGallery(true)} title="معرض الصور">معرض الصور</button>
          <button onClick={() => openMenu('settings')} title="الإعدادات">إعدادات</button>
        </div>
      </header>

      <TabBar onSelect={goTab} onAdd={addTab} />

      <main>
        {currentTab === 'overview' ? (
          <Overview onOpenTab={goTab} />
        ) : (
          <TabView tabId={currentTab} />
        )}
      </main>

      {menu === 'settings' && (
        <SettingsPanel
          onClose={closeMenu}
          onExport={() => openMenu('export')}
          onRestore={() => openMenu('restore')}
        />
      )}
      {menu === 'export' && <ExportMenu onClose={closeMenu} />}
      {menu === 'restore' && <RestoreDialog onClose={closeMenu} />}
      {showGallery && <PhotoGallery docs={data.docs || []} tabs={data.tabs} onClose={() => setShowGallery(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

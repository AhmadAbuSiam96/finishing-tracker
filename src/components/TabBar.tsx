import type { CSSProperties } from 'react';
import { useStore } from '../store';
import { formatMoney, overviewRows, tabTotal } from '../calculations';

export function TabBar() {
  const data = useStore((s) => s.data);
  const current = useStore((s) => s.currentTab);
  const setCurrentTab = useStore((s) => s.setCurrentTab);
  const addTab = useStore((s) => s.addTab);
  const rows = overviewRows(data);

  return (
    <nav className="tabbar" aria-label="التبويبات">
      <button className={`tab-chip ${current === 'overview' ? 'active' : ''}`} onClick={() => setCurrentTab('overview')}>
        <span>📊</span> الملخص
      </button>
      {rows.map((tab) => (
        <button
          key={tab.id}
          className={`tab-chip ${current === tab.id ? 'active' : ''}`}
          style={{ '--tab-color': tab.color } as CSSProperties}
          onClick={() => setCurrentTab(tab.id)}
        >
          <span>{tab.icon}</span> {tab.name}
          <small>{formatMoney(tabTotal(data.items, tab.id), data.settings.currency)}</small>
        </button>
      ))}
      <button className="tab-chip add" onClick={addTab} title="إضافة تبويب">＋ تبويب</button>
    </nav>
  );
}

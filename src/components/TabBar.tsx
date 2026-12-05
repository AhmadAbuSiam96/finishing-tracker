import type { CSSProperties } from 'react';
import { useStore } from '../store';
import { formatMoney, overviewRows, tabTotal } from '../calculations';

interface Props {
  onSelect: (id: string) => void;
  onAdd: () => void;
}

export function TabBar({ onSelect, onAdd }: Props) {
  const data = useStore((s) => s.data);
  const current = useStore((s) => s.currentTab);
  const rows = overviewRows(data);

  return (
    <nav className="tabbar" aria-label="التبويبات">
      <button className={`tab-chip ${current === 'overview' ? 'active' : ''}`} onClick={() => onSelect('overview')}>
        <span>📊</span> الرئيسية
      </button>
      {rows.map((tab) => (
        <button
          key={tab.id}
          className={`tab-chip ${current === tab.id ? 'active' : ''}`}
          style={{ '--tab-color': tab.color } as CSSProperties}
          onClick={() => onSelect(tab.id)}
        >
          <span>{tab.icon}</span> {tab.name}
          <small>{formatMoney(tabTotal(data.items, tab.id), data.settings.currency)}</small>
        </button>
      ))}
      <button className="tab-chip add" onClick={onAdd} title="إضافة تبويب">＋ تبويب</button>
    </nav>
  );
}

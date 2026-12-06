import { useEffect, useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import { formatDate, formatMoney, tabTotal } from '../calculations';

interface Props {
  tabId: string;
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      className="item-date"
      type={focused ? 'date' : 'text'}
      aria-label={label}
      placeholder="dd/mm/yyyy"
      inputMode="numeric"
      dir="ltr"
      value={focused ? value : formatDate(value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        const v = e.target.value;
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) onChange(v);
      }}
    />
  );
}

export function TabView({ tabId }: Props) {
  const data = useStore((s) => s.data);
  const addItem = useStore((s) => s.addItem);
  const updateItem = useStore((s) => s.updateItem);
  const deleteItem = useStore((s) => s.deleteItem);
  const updateTab = useStore((s) => s.updateTab);
  const tab = data.tabs.find((t) => t.id === tabId);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  useEffect(() => {
    setEditingName(false);
    setDraftName('');
  }, [tabId]);

  if (!tab) return <div className="panel">لا تشطيب</div>;

  const startRename = () => {
    setDraftName(tab.name);
    setEditingName(true);
  };

  const commitRename = () => {
    const clean = draftName.trim();
    if (clean && clean !== tab.name) updateTab(tab.id, { name: clean });
    setEditingName(false);
  };
  const items = data.items
    .filter((i) => i.tabId === tab.id)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return (
    <section className="tabview" style={{ '--tab-color': tab.color } as CSSProperties}>
      <div className="tab-total">
        <div>
          {editingName ? (
            <input
              className="tab-title-input"
              aria-label="اسم التشطيب"
              value={draftName}
              autoFocus
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); commitRename(); }
                if (e.key === 'Escape') { setDraftName(tab.name); setEditingName(false); }
              }}
            />
          ) : (
            <button type="button" className="tab-title-button" onClick={startRename} title="تعديل الاسم">
              <span className="tab-title">{tab.name}</span>
            </button>
          )}
          <span className="muted"> {items.length} عنصر</span>
        </div>
        <strong>{formatMoney(tabTotal(data.items, tab.id), data.settings.currency)}</strong>
      </div>

      <div className="items">
        <div className="item-head">
          <span>{tab.fieldLabels.date}</span>
          <span>{tab.fieldLabels.cost}</span>
          <span>{tab.fieldLabels.note}</span>
          {tab.extraFields.map((f) => <span key={f.id}>{f.name}</span>)}
          <span />
        </div>
        {items.length === 0 && <p className="empty">لا عناصر — أضف عنصراً</p>}
        {items.map((item) => (
          <div className="item-row" key={item.id}>
            <DateField
              label={tab.fieldLabels.date}
              value={item.date}
              onChange={(date) => updateItem(item.id, { date })}
            />
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              aria-label={tab.fieldLabels.cost}
              value={item.cost}
              onFocus={(e) => {
                const input = e.currentTarget;
                requestAnimationFrame(() => input.select());
              }}
              onChange={(e) => updateItem(item.id, { cost: Number(e.target.value) || 0 })}
            />
            <input
              type="text"
              aria-label={tab.fieldLabels.note}
              placeholder="ملاحظة..."
              value={item.note}
              onChange={(e) => updateItem(item.id, { note: e.target.value })}
            />
            {tab.extraFields.map((f) => (
              <input
                key={f.id}
                type="text"
                aria-label={f.name}
                placeholder={f.name}
                value={item.extras[f.id] || ''}
                onChange={(e) => updateItem(item.id, { extras: { ...item.extras, [f.id]: e.target.value } })}
              />
            ))}
            <button className="icon-btn danger" title="حذف" onClick={() => {
              if (window.confirm('حذف؟')) deleteItem(item.id);
            }}>حذف</button>
          </div>
        ))}
      </div>
      <button className="primary wide" onClick={() => addItem(tab.id)}>إضافة عنصر</button>
    </section>
  );
}

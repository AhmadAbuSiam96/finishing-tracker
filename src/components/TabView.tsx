import { useEffect, useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import { formatDate, formatMoney, tabTotal } from '../calculations';
import { todayISO, uid } from '../defaults';
import type { ItemPhoto } from '../types';

interface Props {
  tabId: string;
}

function DateField({
  label,
  value,
  onChange,
  className = 'item-date',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      className={className}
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

async function fileToPhoto(file: File): Promise<ItemPhoto> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image failed'));
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
  return { id: uid(), dataUrl, name: file.name, date: todayISO(), createdAt: new Date().toISOString() };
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
  const [section, setSection] = useState<'money' | 'photos'>('money');

  useEffect(() => {
    setEditingName(false);
    setDraftName(tab?.name ?? '');
  }, [tab?.id, tab?.name]);

  if (!tab) return <p className="empty">التشطيب غير موجود.</p>;
  const items = data.items.filter((i) => i.tabId === tab.id);

  function startRename() {
    if (!tab) return;
    setDraftName(tab.name);
    setEditingName(true);
  }

  function commitRename() {
    if (!tab) return;
    const name = draftName.trim();
    if (name && name !== tab.name) updateTab(tab.id, { name });
    else setDraftName(tab.name);
    setEditingName(false);
  }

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

      <div className="subtabs" role="tablist" aria-label="أقسام التشطيب">
        <button type="button" role="tab" aria-selected={section === 'money'} className={`subtab${section === 'money' ? ' active' : ''}`} onClick={() => setSection('money')}>المبالغ</button>
        <button type="button" role="tab" aria-selected={section === 'photos'} className={`subtab${section === 'photos' ? ' active' : ''}`} onClick={() => setSection('photos')}>الصور / التوثيق</button>
      </div>

      {section === 'money' ? (
        <>
          <div className="items">
            <div className="item-head">
              <span>{tab.fieldLabels.date}</span>
              <span>{tab.fieldLabels.cost}</span>
              <span>{tab.fieldLabels.note}</span>
              {tab.extraFields.map((f) => <span key={f.id}>{f.name}</span>)}
              <span />
            </div>
            {items.length === 0 && <p className="empty">لا توجد عناصر بعد. أضف عنصراً للبدء.</p>}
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
        </>
      ) : (
        <div className="photo-gallery">
          <p className="muted">صور وتوثيق لكل عنصر (مع التاريخ).</p>
          {items.length === 0 && <p className="empty">لا توجد عناصر بعد. أضف عنصراً ثم أضف صوره.</p>}
          {items.map((item) => {
            const photos = item.photos ?? [];
            return (
              <div className="gallery-group" key={item.id}>
                <div className="gallery-group-head">
                  <div className="gallery-group-title">
                    <strong>{formatDate(item.date)}</strong>
                    <span className="muted">{formatMoney(item.cost, data.settings.currency)}</span>
                    {item.note ? <span className="muted">{item.note}</span> : null}
                  </div>
                  <label className="ghost doc-add">
                    إضافة صورة
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={async (e) => {
                        const files = Array.from(e.target.files ?? []);
                        if (!files.length) return;
                        const added: ItemPhoto[] = [];
                        for (const file of files) {
                          try { added.push(await fileToPhoto(file)); } catch { /* skip broken file */ }
                        }
                        if (added.length) updateItem(item.id, { photos: [...photos, ...added] });
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {photos.length === 0 ? (
                  <p className="muted">لا توجد صور لهذا العنصر.</p>
                ) : (
                  <div className="doc-list">
                    {photos.map((photo) => (
                      <div className="doc-card" key={photo.id}>
                        <a href={photo.dataUrl} target="_blank" rel="noreferrer" className="doc-thumb-link">
                          <img src={photo.dataUrl} alt={photo.name || 'صورة'} className="doc-thumb" loading="lazy" />
                        </a>
                        <div className="doc-meta">
                          <DateField
                            label="تاريخ الصورة"
                            value={photo.date || todayISO()}
                            className="item-date doc-date"
                            onChange={(date) => {
                              updateItem(item.id, {
                                photos: photos.map((p) => (p.id === photo.id ? { ...p, date } : p)),
                              });
                            }}
                          />
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="حذف الصورة"
                            onClick={() => {
                              if (window.confirm('حذف الصورة؟')) {
                                updateItem(item.id, { photos: photos.filter((p) => p.id !== photo.id) });
                              }
                            }}
                          >حذف</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}



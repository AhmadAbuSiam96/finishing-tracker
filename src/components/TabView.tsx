import { useEffect, useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import { formatDate, formatMoney, tabTotal } from '../calculations';
import { todayISO } from '../defaults';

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

async function fileToDataUrl(file: File): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image failed'));
      img.onload = () => {
        const max = 1600;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function TabView({ tabId }: Props) {
  const data = useStore((s) => s.data);
  const addItem = useStore((s) => s.addItem);
  const updateItem = useStore((s) => s.updateItem);
  const deleteItem = useStore((s) => s.deleteItem);
  const addDoc = useStore((s) => s.addDoc);
  const updateDoc = useStore((s) => s.updateDoc);
  const deleteDoc = useStore((s) => s.deleteDoc);
  const updateTab = useStore((s) => s.updateTab);
  const tab = data.tabs.find((t) => t.id === tabId);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [section, setSection] = useState<'money' | 'photos'>('money');
  const [addingPhotos, setAddingPhotos] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [showGallery, setShowGallery] = useState(false);

  useEffect(() => {
    setEditingName(false);
    setDraftName(tab?.name ?? '');
  }, [tab?.id, tab?.name]);

  if (!tab) return <p className="empty">التشطيب غير موجود.</p>;
  const items = data.items.filter((i) => i.tabId === tab.id);
  const docs = (data.docs || [])
    .filter((d) => d.tabId === tab.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const tabNameById = new Map(data.tabs.map((t) => [t.id, t.name]));
  const allDocs = (data.docs || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((d) => ({ ...d, tabName: tabNameById.get(d.tabId) || 'تشطيب' }));
  const previewSource = allDocs.find((d) => d.id === previewId) ?? docs.map((d) => ({ ...d, tabName: tab.name })).find((d) => d.id === previewId) ?? null;

  useEffect(() => {
    if (!previewSource && !showGallery) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewSource) setPreviewId(null);
        else setShowGallery(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewSource?.id, showGallery]);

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

  function downloadName(date: string, name?: string) {
    const safe = (name || 'photo').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'photo';
    return `${safe}-${date || 'doc'}.jpg`;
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
        <button type="button" role="tab" aria-selected={section === 'photos'} className={`subtab${section === 'photos' ? ' active' : ''}`} onClick={() => setSection('photos')}>الصور / التوثيق{docs.length ? ` (${docs.length})` : ''}</button>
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
          <div className="gallery-toolbar">
            <p className="muted">توثيق صور مستقل (تاريخ + ملاحظة + صورة).</p>
            <div className="gallery-toolbar-actions">
              <button type="button" className="ghost" onClick={() => setShowGallery(true)}>معرض الصور ({allDocs.length})</button>
              <label className={`ghost doc-add${addingPhotos ? ' disabled' : ''}`}>
                {addingPhotos ? 'جارٍ الإضافة...' : 'إضافة صورة'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={addingPhotos}
                  onChange={async (e) => {
                    const files = Array.from(e.target.files ?? []);
                    if (!files.length) return;
                    setAddingPhotos(true);
                    try {
                      for (const file of files) {
                        try {
                          const dataUrl = await fileToDataUrl(file);
                          addDoc(tab.id, dataUrl);
                        } catch { /* skip broken file */ }
                      }
                    } finally {
                      setAddingPhotos(false);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {docs.length === 0 ? (
            <p className="empty">لا توجد صور بعد. أضف صورة للتوثيق.</p>
          ) : (
            <div className="doc-list doc-list-standalone">
              {docs.map((doc) => (
                <div className="doc-card" key={doc.id}>
                  <button type="button" className="doc-thumb-link" onClick={() => setPreviewId(doc.id)} aria-label="فتح الصورة">
                    <img src={doc.dataUrl} alt="صورة توثيق" className="doc-thumb" loading="lazy" />
                  </button>
                  <div className="doc-meta">
                    <div className="doc-labels">
                      <span className="doc-pill">{tab.name}</span>
                      <span className="doc-pill muted-pill">{formatDate(doc.date)}</span>
                    </div>
                    <DateField
                      label="تاريخ الصورة"
                      value={doc.date || todayISO()}
                      className="item-date doc-date"
                      onChange={(date) => updateDoc(doc.id, { date })}
                    />
                    <input
                      type="text"
                      className="doc-note"
                      aria-label="ملاحظة الصورة"
                      placeholder="ملاحظة..."
                      value={doc.note}
                      onChange={(e) => updateDoc(doc.id, { note: e.target.value })}
                    />
                    <div className="doc-actions">
                      <a className="icon-btn doc-action-btn" href={doc.dataUrl} download={downloadName(doc.date, tab.name)} title="تنزيل" onClick={(e) => e.stopPropagation()}>تنزيل</a>
                      <button
                        type="button"
                        className="icon-btn danger"
                        title="حذف الصورة"
                        onClick={() => {
                          if (window.confirm('حذف الصورة؟')) deleteDoc(doc.id);
                        }}
                      >حذف</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {showGallery && !previewSource && (
            <div className="lightbox" role="dialog" aria-modal="true" aria-label="معرض الصور" onClick={() => setShowGallery(false)}>
              <div className="lightbox-card gallery-modal" onClick={(e) => e.stopPropagation()}>
                <div className="lightbox-bar">
                  <div className="lightbox-meta">
                    <strong>معرض الصور</strong>
                    <span className="muted">{allDocs.length} صورة</span>
                  </div>
                  <div className="lightbox-actions">
                    <button type="button" className="ghost lightbox-btn" onClick={() => setShowGallery(false)}>إغلاق</button>
                  </div>
                </div>
                <div className="gallery-grid-wrap">
                  {allDocs.length === 0 ? (
                    <p className="empty">لا توجد صور بعد.</p>
                  ) : (
                    <div className="gallery-grid">
                      {allDocs.map((doc) => (
                        <button type="button" className="gallery-card" key={doc.id} onClick={() => setPreviewId(doc.id)}>
                          <img src={doc.dataUrl} alt={`${doc.tabName} - ${formatDate(doc.date)}`} className="gallery-card-img" loading="lazy" />
                          <span className="gallery-card-meta">
                            <span className="gallery-card-tab">{doc.tabName}</span>
                            <span className="gallery-card-date">{formatDate(doc.date)}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {previewSource && (
            <div className="lightbox" role="dialog" aria-modal="true" aria-label="عرض الصورة" onClick={() => setPreviewId(null)}>
              <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
                <div className="lightbox-bar">
                  <div className="lightbox-meta">
                    <strong>{previewSource.tabName}</strong>
                    <span>{formatDate(previewSource.date)}</span>
                    {previewSource.note ? <span className="muted lightbox-note">{previewSource.note}</span> : null}
                  </div>
                  <div className="lightbox-actions">
                    <a className="ghost lightbox-btn" href={previewSource.dataUrl} download={downloadName(previewSource.date, previewSource.tabName)}>تنزيل</a>
                    <button type="button" className="ghost lightbox-btn" onClick={() => setPreviewId(null)}>إغلاق</button>
                  </div>
                </div>
                <div className="lightbox-body">
                  <img src={previewSource.dataUrl} alt="صورة توثيق" className="lightbox-img" />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

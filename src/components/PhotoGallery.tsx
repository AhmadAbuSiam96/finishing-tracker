import { useEffect, useState } from 'react';
import { formatDate } from '../calculations';
import type { DocPhoto, Tab } from '../types';

interface Props {
  docs: DocPhoto[];
  tabs: Tab[];
  onClose: () => void;
}

type SortKey = 'newest' | 'oldest' | 'tab';

export function PhotoGallery({ docs, tabs, onClose }: Props) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [tabFilter, setTabFilter] = useState('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('newest');
  const tabNameById = new Map(tabs.map((t) => [t.id, t.name]));
  const mapped = docs
    .slice()
    .map((d) => ({ ...d, tabName: tabNameById.get(d.tabId) || 'تشطيب' }));
  const allDocs = mapped.slice().sort((a, b) => {
    if (sort === 'oldest') return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
    if (sort === 'tab') return a.tabName.localeCompare(b.tabName, 'ar') || b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
    return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
  });
  const tabOptions = tabs.filter((t) => mapped.some((d) => d.tabId === t.id));
  const filtered = allDocs.filter((d) => {
    if (tabFilter !== 'all' && d.tabId !== tabFilter) return false;
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      const hay = `${d.note || ''} ${d.tabName || ''}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
  const preview = previewId ? filtered.find((d) => d.id === previewId) ?? allDocs.find((d) => d.id === previewId) ?? null : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (preview) setPreviewId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, onClose]);

  function downloadName(date: string, name?: string) {
    const safe = (name || 'photo').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'photo';
    return `${safe}-${date || 'doc'}.jpg`;
  }

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="معرض الصور" onClick={() => (preview ? setPreviewId(null) : onClose())}>
      <div className={`lightbox-card ${preview ? '' : 'gallery-modal'}`} onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-bar">
          <div className="lightbox-meta">
            {preview ? (
              <>
                <strong>{preview.tabName}</strong>
                <span>{formatDate(preview.date)}</span>
                {preview.note ? <span className="muted lightbox-note">{preview.note}</span> : null}
              </>
            ) : (
              <>
                <strong>معرض الصور</strong>
                <span className="muted">{filtered.length} / {allDocs.length} صورة</span>
              </>
            )}
          </div>
          <div className="lightbox-actions">
            {preview ? (
              <>
                <a className="ghost lightbox-btn" href={preview.dataUrl} download={downloadName(preview.date, preview.tabName)}>تنزيل</a>
                <button type="button" className="ghost lightbox-btn" onClick={() => setPreviewId(null)}>رجوع</button>
              </>
            ) : (
              <button type="button" className="ghost lightbox-btn" onClick={onClose}>إغلاق</button>
            )}
          </div>
        </div>

        {preview ? (
          <div className="lightbox-body">
            <img src={preview.dataUrl} alt="صورة توثيق" className="lightbox-img" />
          </div>
        ) : (
          <div className="gallery-grid-wrap">
            <div className="gallery-filters">
              <label className="gallery-filter">
                <span>التشطيب</span>
                <select value={tabFilter} onChange={(e) => setTabFilter(e.target.value)} aria-label="فلترة حسب التشطيب">
                  <option value="all">الكل</option>
                  {tabOptions.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
              <label className="gallery-filter">
                <span>الترتيب</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="ترتيب الصور">
                  <option value="newest">الأحدث أولاً</option>
                  <option value="oldest">الأقدم أولاً</option>
                  <option value="tab">حسب التشطيب</option>
                </select>
              </label>
              <label className="gallery-filter gallery-filter-grow">
                <span>بحث</span>
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="بحث بالملاحظة أو الاسم..."
                  aria-label="بحث في الصور"
                />
              </label>
              {(tabFilter !== 'all' || q.trim() || sort !== 'newest') && (
                <button type="button" className="ghost gallery-filter-clear" onClick={() => { setTabFilter('all'); setQ(''); setSort('newest'); }}>مسح</button>
              )}
            </div>

            {filtered.length === 0 ? (
              <p className="empty">{allDocs.length === 0 ? 'لا توجد صور بعد.' : 'لا توجد نتائج مطابقة للفلتر.'}</p>
            ) : (
              <div className="gallery-grid">
                {filtered.map((doc) => (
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
        )}
      </div>
    </div>
  );
}

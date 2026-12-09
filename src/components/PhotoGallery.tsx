import { useEffect, useState } from 'react';
import { formatDate } from '../calculations';
import type { DocPhoto, Tab } from '../types';

interface Props {
  docs: DocPhoto[];
  tabs: Tab[];
  onClose: () => void;
}

export function PhotoGallery({ docs, tabs, onClose }: Props) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [tabFilter, setTabFilter] = useState('all');
  const [q, setQ] = useState('');
  const tabNameById = new Map(tabs.map((t) => [t.id, t.name]));
  const allDocs = docs
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((d) => ({ ...d, tabName: tabNameById.get(d.tabId) || '\u062a\u0634\u0637\u064a\u0628' }));
  const tabOptions = tabs.filter((t) => allDocs.some((d) => d.tabId === t.id));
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
    const safe = (name || 'photo').replace(/[\\\/:*?"<>|]+/g, '-').trim() || 'photo';
    return `${safe}-${date || 'doc'}.jpg`;
  }

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="\u0645\u0639\u0631\u0636 \u0627\u0644\u0635\u0648\u0631" onClick={() => (preview ? setPreviewId(null) : onClose())}>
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
                <strong>\u0645\u0639\u0631\u0636 \u0627\u0644\u0635\u0648\u0631</strong>
                <span className="muted">{filtered.length} / {allDocs.length} \u0635\u0648\u0631\u0629</span>
              </>
            )}
          </div>
          <div className="lightbox-actions">
            {preview ? (
              <>
                <a className="ghost lightbox-btn" href={preview.dataUrl} download={downloadName(preview.date, preview.tabName)}>\u062a\u0646\u0632\u064a\u0644</a>
                <button type="button" className="ghost lightbox-btn" onClick={() => setPreviewId(null)}>\u0631\u062c\u0648\u0639</button>
              </>
            ) : (
              <button type="button" className="ghost lightbox-btn" onClick={onClose}>\u0625\u063a\u0644\u0627\u0642</button>
            )}
          </div>
        </div>

        {preview ? (
          <div className="lightbox-body">
            <img src={preview.dataUrl} alt="\u0635\u0648\u0631\u0629 \u062a\u0648\u062b\u064a\u0642" className="lightbox-img" />
          </div>
        ) : (
          <div className="gallery-grid-wrap">
            <div className="gallery-filters">
              <label className="gallery-filter">
                <span>\u0627\u0644\u062a\u0634\u0637\u064a\u0628</span>
                <select value={tabFilter} onChange={(e) => setTabFilter(e.target.value)} aria-label="\u0641\u0644\u062a\u0631\u0629 \u062d\u0633\u0628 \u0627\u0644\u062a\u0634\u0637\u064a\u0628">
                  <option value="all">\u0627\u0644\u0643\u0644</option>
                  {tabOptions.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
              <label className="gallery-filter gallery-filter-grow">
                <span>\u0628\u062d\u062b</span>
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="\u0628\u062d\u062b \u0628\u0627\u0644\u0645\u0644\u0627\u062d\u0638\u0629 \u0623\u0648 \u0627\u0644\u0627\u0633\u0645..."
                  aria-label="\u0628\u062d\u062b \u0641\u064a \u0627\u0644\u0635\u0648\u0631"
                />
              </label>
              {(tabFilter !== 'all' || q.trim()) && (
                <button type="button" className="ghost gallery-filter-clear" onClick={() => { setTabFilter('all'); setQ(''); }}>\u0645\u0633\u062d</button>
              )}
            </div>

            {filtered.length === 0 ? (
              <p className="empty">{allDocs.length === 0 ? '\u0644\u0627 \u062a\u0648\u062c\u062f \u0635\u0648\u0631 \u0628\u0639\u062f.' : '\u0644\u0627 \u062a\u0648\u062c\u062f \u0646\u062a\u0627\u0626\u062c \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0641\u0644\u062a\u0631.'}</p>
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

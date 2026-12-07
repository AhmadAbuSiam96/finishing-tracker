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
  const tabNameById = new Map(tabs.map((t) => [t.id, t.name]));
  const allDocs = docs
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((d) => ({ ...d, tabName: tabNameById.get(d.tabId) || '\u062a\u0634\u0637\u064a\u0628' }));
  const preview = previewId ? allDocs.find((d) => d.id === previewId) ?? null : null;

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
                <span className="muted">{allDocs.length} \u0635\u0648\u0631\u0629</span>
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
            {allDocs.length === 0 ? (
              <p className="empty">\u0644\u0627 \u062a\u0648\u062c\u062f \u0635\u0648\u0631 \u0628\u0639\u062f.</p>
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
        )}
      </div>
    </div>
  );
}

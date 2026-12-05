import { useState } from 'react';
import { useStore } from '../store';
import { recentActivity, sortedTabs } from '../calculations';
import { NOTIFY_EMAIL } from '../report';

interface Props {
  onClose: () => void;
  onExport: () => void;
  onRestore: () => void;
}

export function SettingsPanel({ onClose, onExport, onRestore }: Props) {
  const data = useStore((s) => s.data);
  const updateTab = useStore((s) => s.updateTab);
  const deleteTab = useStore((s) => s.deleteTab);
  const moveTab = useStore((s) => s.moveTab);
  const addExtraField = useStore((s) => s.addExtraField);
  const removeExtraField = useStore((s) => s.removeExtraField);
  const updateSettings = useStore((s) => s.updateSettings);
  const [extraNames, setExtraNames] = useState<Record<string, string>>({});
  const activity = recentActivity(data, 20);
  const tabName = (id?: string) => data.tabs.find((t) => t.id === id)?.name || '—';

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>إعدادات</h2>
          <div className="modal-head-actions">
            <button className="ghost back-btn" onClick={onClose}>→ رجوع</button>
            <button className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
          </div>
        </div>

        <section className="settings-section">
          <h3>عام</h3>
          <label className="row-field">
            المظهر
            <select value={data.settings.theme} onChange={(e) => updateSettings({ theme: e.target.value as 'light' | 'dark' })}>
              <option value="light">فاتح</option>
              <option value="dark">داكن</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={data.settings.emailCap} onChange={(e) => updateSettings({ emailCap: e.target.checked })} />
            حد البريد يومياً
          </label>
        </section>

        <section className="settings-section">
          <h3>بيانات</h3>
          <div className="inline actions">
            <button className="ghost" onClick={onExport}>⬇️ تصدير</button>
            <button className="ghost" onClick={onRestore}>♻️ استعادة</button>
          </div>
          <p className="muted">
            إرسال إلى <b>{NOTIFY_EMAIL}</b> عبر SMTP — بلا دخول. نسخ محلية متاحة من «استعادة».
          </p>
        </section>

        <section className="settings-section">
          <h3>التبويبات</h3>
          <p className="muted">تخصيص الاسم واللون والأيقونة والعناوين. تبويب متعهد لا يُحذف.</p>
          {sortedTabs(data).map((tab) => (
            <details className="tab-settings" key={tab.id}>
              <summary><span className="dot-color" style={{ background: tab.color }} /> {tab.icon} {tab.name}</summary>
              <div className="settings-grid">
                <label>الاسم<input type="text" value={tab.name} onChange={(e) => updateTab(tab.id, { name: e.target.value })} /></label>
                <label>اللون<input type="color" value={tab.color} onChange={(e) => updateTab(tab.id, { color: e.target.value })} /></label>
                <label>الأيقونة<input type="text" value={tab.icon} onChange={(e) => updateTab(tab.id, { icon: e.target.value })} /></label>
                <label>تاريخ<input type="text" value={tab.fieldLabels.date} onChange={(e) => updateTab(tab.id, { fieldLabels: { ...tab.fieldLabels, date: e.target.value } })} /></label>
                <label>مبلغ<input type="text" value={tab.fieldLabels.cost} onChange={(e) => updateTab(tab.id, { fieldLabels: { ...tab.fieldLabels, cost: e.target.value } })} /></label>
                <label>ملاحظة<input type="text" value={tab.fieldLabels.note} onChange={(e) => updateTab(tab.id, { fieldLabels: { ...tab.fieldLabels, note: e.target.value } })} /></label>
              </div>
              <div className="extra-fields">
                <strong>حقول إضافية</strong>
                {tab.extraFields.map((f) => (
                  <div className="inline" key={f.id}>
                    <span>{f.name}</span>
                    <button className="icon-btn danger" onClick={() => removeExtraField(tab.id, f.id)}>✕</button>
                  </div>
                ))}
                <div className="inline">
                  <input
                    type="text"
                    placeholder="حقل جديد"
                    value={extraNames[tab.id] || ''}
                    onChange={(e) => setExtraNames({ ...extraNames, [tab.id]: e.target.value })}
                  />
                  <button className="ghost" onClick={() => { addExtraField(tab.id, extraNames[tab.id] || ''); setExtraNames({ ...extraNames, [tab.id]: '' }); }}>إضافة حقل</button>
                </div>
              </div>
              <div className="inline actions">
                <button className="ghost" onClick={() => moveTab(tab.id, -1)}>↑</button>
                <button className="ghost" onClick={() => moveTab(tab.id, 1)}>↓</button>
                {tab.kind === 'normal' && (
                  <button className="ghost danger-text" onClick={() => { if (window.confirm(`حذف «${tab.name}» وكل عناصره؟`)) deleteTab(tab.id); }}>حذف</button>
                )}
              </div>
            </details>
          ))}
        </section>

        <section className="settings-section">
          <h3>نشاط</h3>
          {activity.length === 0 ? (
            <p className="muted">لا يوجد نشاط</p>
          ) : (
            <div className="table-wrap">
              <table className="activity-table">
                <thead><tr><th>تاريخ</th><th>نشاط</th><th>تبويب</th></tr></thead>
                <tbody>
                  {activity.map((a) => (
                    <tr key={a.id}>
                      <td className="nowrap">{new Date(a.at).toLocaleString('ar-JO', { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td>{a.summary}</td>
                      <td>{tabName(a.tabId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="foot-note">بيانات محلية — نسخة بعد كل تغيير.</p>
      </div>
    </div>
  );
}

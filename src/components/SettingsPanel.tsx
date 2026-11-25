import { useState } from 'react';
import { useStore } from '../store';
import { sortedTabs } from '../calculations';
import { NOTIFY_EMAIL } from '../report';

interface Props {
  onClose: () => void;
}

export function SettingsPanel({ onClose }: Props) {
  const data = useStore((s) => s.data);
  const updateTab = useStore((s) => s.updateTab);
  const deleteTab = useStore((s) => s.deleteTab);
  const moveTab = useStore((s) => s.moveTab);
  const addExtraField = useStore((s) => s.addExtraField);
  const removeExtraField = useStore((s) => s.removeExtraField);
  const updateSettings = useStore((s) => s.updateSettings);
  const setPin = useStore((s) => s.setPin);
  const lock = useStore((s) => s.lock);
  const [newPin, setNewPin] = useState('');
  const [extraNames, setExtraNames] = useState<Record<string, string>>({});

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>الإعدادات والتخصيص</h2>
          <button className="icon-btn" onClick={onClose}>✕</button>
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
            تحديد عدد رسائل البريد يومياً (حماية من حد Gmail)
          </label>
          <label className="row-field">
            تغيير رمز الدخول
            <div className="inline">
              <input type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="رمز جديد (٤ أرقام فأكثر)" />
              <button className="primary" onClick={() => { if (newPin.length >= 4) void setPin(newPin).then(() => setNewPin('')); }}>تغيير</button>
            </div>
          </label>
          <button className="ghost" onClick={() => { lock(); onClose(); }}>قفل التطبيق</button>
        </section>

        <section className="settings-section">
          <h3>الإيميل والنسخ</h3>
          <p className="muted">
            يُرسل التقرير إلى <b>{NOTIFY_EMAIL}</b> عبر Gmail SMTP بكلمة مرور التطبيق المُثبّتة، بدون أي تسجيل دخول داخل التطبيق.
            النسخ الاحتياطية تُحفظ محلياً ويمكن تنزيلها من زر «استعادة».
          </p>
        </section>

        <section className="settings-section">
          <h3>التبويبات</h3>
          <p className="muted"> غيّر الاسم واللون والأيقونة وأسماء الأعمدة لكل تبويب على حدة. التبويبات الخاصة بالمتعهد لا تُحذف.</p>
          {sortedTabs(data).map((tab) => (
            <details className="tab-settings" key={tab.id}>
              <summary><span className="dot-color" style={{ background: tab.color }} /> {tab.icon} {tab.name}</summary>
              <div className="settings-grid">
                <label>الاسم<input type="text" value={tab.name} onChange={(e) => updateTab(tab.id, { name: e.target.value })} /></label>
                <label>اللون<input type="color" value={tab.color} onChange={(e) => updateTab(tab.id, { color: e.target.value })} /></label>
                <label>الأيقونة<input type="text" value={tab.icon} onChange={(e) => updateTab(tab.id, { icon: e.target.value })} /></label>
                <label>عنوان التاريخ<input type="text" value={tab.fieldLabels.date} onChange={(e) => updateTab(tab.id, { fieldLabels: { ...tab.fieldLabels, date: e.target.value } })} /></label>
                <label>عنوان المبلغ<input type="text" value={tab.fieldLabels.cost} onChange={(e) => updateTab(tab.id, { fieldLabels: { ...tab.fieldLabels, cost: e.target.value } })} /></label>
                <label>عنوان الملاحظة<input type="text" value={tab.fieldLabels.note} onChange={(e) => updateTab(tab.id, { fieldLabels: { ...tab.fieldLabels, note: e.target.value } })} /></label>
              </div>
              <div className="extra-fields">
                <strong>حقول إضافية (نص)</strong>
                {tab.extraFields.map((f) => (
                  <div className="inline" key={f.id}>
                    <span>{f.name}</span>
                    <button className="icon-btn danger" onClick={() => removeExtraField(tab.id, f.id)}>✕</button>
                  </div>
                ))}
                <div className="inline">
                  <input
                    type="text"
                    placeholder="اسم حقل جديد"
                    value={extraNames[tab.id] || ''}
                    onChange={(e) => setExtraNames({ ...extraNames, [tab.id]: e.target.value })}
                  />
                  <button className="ghost" onClick={() => { addExtraField(tab.id, extraNames[tab.id] || ''); setExtraNames({ ...extraNames, [tab.id]: '' }); }}>إضافة حقل</button>
                </div>
              </div>
              <div className="inline actions">
                <button className="ghost" onClick={() => moveTab(tab.id, -1)}>↑ لأعلى</button>
                <button className="ghost" onClick={() => moveTab(tab.id, 1)}>↓ لأسفل</button>
                {tab.kind === 'normal' && (
                  <button className="ghost danger-text" onClick={() => { if (window.confirm(`حذف تبويب «${tab.name}» وكل عناصره؟`)) deleteTab(tab.id); }}>حذف التبويب</button>
                )}
              </div>
            </details>
          ))}
        </section>
        <p className="foot-note">البيانات محفوظة في هذا المتصفح، وتُنشأ نسخة محلية بعد كل تغيير. نزّل النسخة من زر «استعادة» احتفاظاً بها خارج الجهاز.</p>
      </div>
    </div>
  );
}

import type { AppData } from '../types';
import {
  aliBalance, aliSentTotal, formatDate, formatMoney,
  grandTotal, overviewRows, recentActivity, regularCost,
} from '../calculations';
import { useStore } from '../store';

interface Props {
  onOpenTab: (id: string) => void;
}

export function Overview({ onOpenTab }: Props) {
  const data: AppData = useStore((s) => s.data);
  const currency = data.settings.currency;
  const rows = overviewRows(data);
  const balance = aliBalance(data);
  const activity = recentActivity(data, 10);
  const tabName = (id?: string) => data.tabs.find((t) => t.id === id)?.name || '—';

  return (
    <section className="overview">
      <div className="cards">
        <div className="card balance" data-negative={balance < 0}>
          <span className="card-label">رصيد</span>
          <strong>{formatMoney(balance, currency)}</strong>
          <small>{balance >= 0 ? 'متبقي' : 'عجز'}</small>
        </div>
        <div className="card">
          <span className="card-label">تكاليف</span>
          <strong>{formatMoney(regularCost(data), currency)}</strong>
          <small>تبويبات</small>
        </div>
        <div className="card">
          <span className="card-label">مرسل</span>
          <strong>{formatMoney(aliSentTotal(data), currency)}</strong>
          <small>متعهد</small>
        </div>
        <div className="card">
          <span className="card-label">إجمالي</span>
          <strong>{formatMoney(grandTotal(data), currency)}</strong>
          <small>الكل</small>
        </div>
      </div>

      <div className="panel">
        <h2>تبويبات</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>تبويب</th><th>عدد</th><th>مجموع</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onOpenTab(r.id)} className="clickable">
                  <td><span className="dot-color" style={{ background: r.color }} /> {r.icon} {r.name}</td>
                  <td>{r.count}</td>
                  <td className="num">{formatMoney(r.total, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <h2>نشاط</h2>
        {activity.length === 0 ? (
          <p className="muted">لا يوجد نشاط</p>
        ) : (
          <ul className="activity">
            {activity.map((a) => (
              <li key={a.id}>
                <span className="activity-time">{new Date(a.at).toLocaleString('ar-JO', { dateStyle: 'short', timeStyle: 'short' })}</span>
                <span>{a.summary}</span>
                <small>{tabName(a.tabId)}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="foot-note">تاريخ {formatDate('2026-01-02')} · عملة {currency}</p>
    </section>
  );
}

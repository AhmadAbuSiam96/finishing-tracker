import type { AppData } from '../types';
import {
  aliBalance, aliPayoutsTotal, aliSentTotal, formatDate, formatMoney,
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
          <span className="card-label">رصيد علي (المرسل − التكاليف)</span>
          <strong>{formatMoney(balance, currency)}</strong>
          <small>{balance >= 0 ? 'كاش متبقٍ مع علي' : 'علي صرف من جيبه'}</small>
        </div>
        <div className="card">
          <span className="card-label">إجمالي تكاليف التشطيب</span>
          <strong>{formatMoney(regularCost(data), currency)}</strong>
          <small>كل التبويبات العادية</small>
        </div>
        <div className="card">
          <span className="card-label">المبلغ المرسل لعلي</span>
          <strong>{formatMoney(aliSentTotal(data), currency)}</strong>
          <small>من تبويب «المبلغ المرسل لعلي»</small>
        </div>
        <div className="card">
          <span className="card-label">مدفوعات علي</span>
          <strong>{formatMoney(aliPayoutsTotal(data), currency)}</strong>
          <small>للمعرفة فقط، لا تُطرح من الرصيد</small>
        </div>
        <div className="card">
          <span className="card-label">الإجمالي العام</span>
          <strong>{formatMoney(grandTotal(data), currency)}</strong>
          <small>مجموع كل التبويبات</small>
        </div>
      </div>

      <div className="panel">
        <h2>ملخص التبويبات</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>التبويب</th><th>عدد العناصر</th><th>المجموع</th></tr></thead>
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
        <h2>آخر النشاطات</h2>
        {activity.length === 0 ? (
          <p className="muted">لا يوجد نشاط بعد. أضف عنصراً في أي تبويب.</p>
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
      <p className="foot-note">التاريخ المعروض بصيغة {formatDate('2026-01-02')} · العملة {currency}</p>
    </section>
  );
}

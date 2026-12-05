import { useEffect, useState } from 'react';
import type { AppData } from '../types';
import {
  aliBalance, aliSentTotal, formatDate, formatMoney,
  overviewRows, regularCost,
} from '../calculations';
import { todayISO } from '../defaults';
import { useStore } from '../store';

interface Props {
  onOpenTab: (id: string) => void;
}

export function Overview({ onOpenTab }: Props) {
  const data: AppData = useStore((s) => s.data);
  const currency = data.settings.currency;
  const rows = overviewRows(data).filter((r) => r.kind !== 'aliSent');
  const balance = aliBalance(data);
  const sent = aliSentTotal(data);
  const aliTab = data.tabs.find((t) => t.kind === 'aliSent');
  const [today, setToday] = useState(todayISO);

  useEffect(() => {
    const update = () => setToday(todayISO());
    const timer = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    update();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);

  return (
    <section className="overview">
      <div className="cards">
        <div className="card cost">
          <span className="card-label">تكاليف</span>
          <strong>{formatMoney(regularCost(data), currency)}</strong>
          <small>تبويبات</small>
        </div>
        <div className="card balance" data-negative={balance < 0}>
          <span className="card-label">رصيد</span>
          <strong>{formatMoney(balance, currency)}</strong>
          <small>{balance >= 0 ? 'متبقي' : 'عجز'}</small>
        </div>
        <button
          type="button"
          className="card sent"
          onClick={() => aliTab && onOpenTab(aliTab.id)}
          aria-label="فتح متعهد"
        >
          <span className="card-label">مرسل</span>
          <strong>{formatMoney(sent, currency)}</strong>
          <small className="card-link">متعهد</small>
        </button>
      </div>

      <div className="panel">
        <h2>تبويبات</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>تبويب</th><th>مجموع</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onOpenTab(r.id)} className="clickable">
                  <td><span className="dot-color" style={{ background: r.color }} /> {r.name}</td>
                  <td className="num">{formatMoney(r.total, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="foot-note">تاريخ {formatDate(today)}، عملة {currency}</p>
    </section>
  );
}

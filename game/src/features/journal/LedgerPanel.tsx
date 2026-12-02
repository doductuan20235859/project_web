import { useId } from 'react';
import type { LedgerRow } from '../../application/journal-selectors';
import { Money } from '../../shared/ui/Money';
import './journal.css';

interface LedgerPanelProps {
  entries: readonly LedgerRow[];
  heading?: string;
}

export function LedgerPanel({ entries, heading = 'Sổ thu chi' }: LedgerPanelProps) {
  const id = useId();
  return (
    <section className="paper-card journal-panel" aria-labelledby={id}>
      <div className="section-heading"><h2 id={id}>{heading}</h2></div>
      <p className="ledger-note">Lương tích lũy là khoản chờ nhận, chưa phải tiền mặt. Mỗi khoản dưới đây hiển thị số tiền và lý do đã được ghi nhận.</p>
      {entries.length === 0 ? (
        <p className="journal-empty">Chưa có khoản thu chi nào được ghi nhận.</p>
      ) : (
        <ol className="journal-entries ledger-entries">
          {entries.map((entry) => (
            <li key={entry.id}>
              <div className="ledger-entry__body">
                <p className="journal-entry__meta"><span>Ngày {entry.day}</span><span>{entry.kindLabel}</span></p>
                <p className="journal-entry__message">{entry.reason}</p>
              </div>
              <strong className="ledger-entry__amount"><Money amount={entry.amount} /></strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

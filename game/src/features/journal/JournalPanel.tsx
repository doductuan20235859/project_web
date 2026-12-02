import { useId } from 'react';
import type { JournalRow } from '../../application/journal-selectors';
import './journal.css';

interface JournalPanelProps {
  entries: readonly JournalRow[];
  heading?: string;
}

export function JournalPanel({ entries, heading = 'Nhật ký hành trình' }: JournalPanelProps) {
  const id = useId();
  return (
    <section className="paper-card journal-panel" aria-labelledby={id}>
      <div className="section-heading"><h2 id={id}>{heading}</h2></div>
      {entries.length === 0 ? (
        <p className="journal-empty">Chưa có ghi chép nào.</p>
      ) : (
        <ol className="journal-entries">
          {entries.map((entry) => (
            <li key={entry.id}>
              <p className="journal-entry__meta"><span>Ngày {entry.day}</span><span>{entry.kindLabel}</span></p>
              <p className="journal-entry__message">{entry.message}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

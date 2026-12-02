import { useId } from 'react';
import type { DayActions } from '../../application/ports/day-actions';
import type { JournalRow, LedgerRow } from '../../application/journal-selectors';
import type { DaySummary } from '../../domain/model/game-state';
import { Button } from '../../shared/ui/Button';
import { useDayAction } from '../../shared/ui/use-day-action';
import { JournalPanel } from '../journal/JournalPanel';
import { LedgerPanel } from '../journal/LedgerPanel';
import './activities.css';

interface DayReviewProps {
  summary: Readonly<DaySummary> | null;
  busy: boolean;
  error: string | null;
  onAcknowledgeDay: DayActions['acknowledgeDay'];
  journalEntries?: readonly JournalRow[];
  ledgerEntries?: readonly LedgerRow[];
}

export function DayReview({ summary, busy, error, onAcknowledgeDay, journalEntries, ledgerEntries }: DayReviewProps) {
  const id = useId();
  const action = useDayAction(busy);
  const message = action.error ?? error;

  return (
    <section className="day-panel day-review" aria-labelledby={`${id}-heading`} aria-busy={action.pending}>
      <p className="eyebrow">Một trang nhật ký vừa khép lại</p>
      <h3 id={`${id}-heading`}>{summary ? `Tổng kết ngày ${summary.day}` : 'Chưa có tổng kết ngày'}</h3>
      {summary ? (
        <p className="day-review__message">{summary.message}</p>
      ) : (
        <p className="inline-error" role="alert">Chưa có dữ liệu tổng kết. Vui lòng tải lại tiến trình trước khi tiếp tục.</p>
      )}
      {summary && (journalEntries !== undefined || ledgerEntries !== undefined) && (
        <div className="day-review__records">
          {journalEntries !== undefined && <JournalPanel heading={`Ghi chép ngày ${summary.day}`} entries={journalEntries} />}
          {ledgerEntries !== undefined && <LedgerPanel heading={`Thu chi ngày ${summary.day}`} entries={ledgerEntries} />}
        </div>
      )}
      {message && <p className="inline-error" role="alert">{message}</p>}
      {action.pending && <p className="day-panel__status" role="status">Đang lưu xác nhận, vui lòng chờ…</p>}
      <div className="day-panel__footer">
        <p>Đọc lại kết quả trước khi bắt đầu ngày tiếp theo.</p>
        <Button disabled={action.pending || !summary} onClick={() => { void action.run(onAcknowledgeDay); }}>
          {action.pending ? 'Đang lưu…' : 'Xác nhận và sang ngày tiếp theo'}
        </Button>
      </div>
    </section>
  );
}

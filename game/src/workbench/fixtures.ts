import type { GameState } from '../domain/model/game-state';
import {
  makeExhaustedPlanning,
  makePendingEvent,
  makePlanningDay1,
  makePlanningDay2,
  makePoorPlanning,
  makeReviewDay1,
} from '../testing/day-fixtures';

/** Local UI examples; the common fixture contract remains unchanged. */
function makeSummaryOnlyReview(): GameState {
  const state = makeReviewDay1();
  state.journal = [];
  state.economy.ledger = [];
  return state;
}

function makeJournalHistory(): GameState {
  const state = makePlanningDay2();
  state.economy.cash = 5_600;
  state.economy.unpaidWages = 0;
  state.economy.unpaidEssentialCosts = 200;
  state.economy.ledger.push(
    { id: 'ui-payroll-2', day: 2, kind: 'payroll', amount: 1_000, reason: 'Nhận lương — mẫu giao diện' },
    { id: 'ui-payment-2', day: 2, kind: 'payment', amount: 100, reason: 'Thanh toán khoản còn thiếu — mẫu giao diện' },
  );
  state.relationships = { lan: 70, sato: 45, haru: 0, family: 100 };
  state.journal.push(
    { id: 'ui-decision-1', day: 1, kind: 'decision', message: 'Chọn học tiếng Nhật — ghi chép mẫu.' },
    { id: 'ui-milestone-2', day: 2, kind: 'milestone', message: 'Gặp lại Lan — cột mốc mẫu để xem điểm quan hệ riêng.' },
  );
  return state;
}

export const workbenchFixtures = [
  { id: 'planning-day-1', label: 'Planning · ngày 1', create: makePlanningDay1 },
  { id: 'review-day-1', label: 'Review · ngày 1', create: makeReviewDay1 },
  { id: 'review-summary-only', label: 'Review · chỉ còn tổng kết', create: makeSummaryOnlyReview },
  { id: 'journal-history', label: 'Nhật ký · lịch sử và quan hệ', create: makeJournalHistory },
  { id: 'planning-day-2', label: 'Planning · ngày 2', create: makePlanningDay2 },
  { id: 'poor-planning', label: 'Planning · thiếu tiền', create: makePoorPlanning },
  { id: 'exhausted-planning', label: 'Planning · kiệt sức', create: makeExhaustedPlanning },
  { id: 'pending-event', label: 'Event · đang chờ lựa chọn', create: makePendingEvent },
] as const satisfies readonly { id: string; label: string; create: () => GameState }[];

export type WorkbenchFixtureId = (typeof workbenchFixtures)[number]['id'];

export function isWorkbenchFixtureId(value: string): value is WorkbenchFixtureId {
  return workbenchFixtures.some((fixture) => fixture.id === value);
}

export function createWorkbenchFixture(id: WorkbenchFixtureId): GameState {
  const fixture = workbenchFixtures.find((item) => item.id === id);
  if (!fixture) throw new Error(`Không tìm thấy fixture: ${id}`);
  return fixture.create();
}

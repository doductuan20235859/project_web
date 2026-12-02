import type { GameState, JournalEntry, LedgerEntry } from '../domain/model/game-state';

const journalLabels: Record<JournalEntry['kind'], string> = {
  milestone: 'Cột mốc',
  decision: 'Lựa chọn',
  system: 'Diễn biến',
};

const ledgerLabels: Record<LedgerEntry['kind'], string> = {
  'wage-accrual': 'Lương tích lũy',
  payroll: 'Nhận lương',
  expense: 'Chi phí',
  payment: 'Thanh toán',
};

export interface JournalRow extends Readonly<JournalEntry> {
  readonly kindLabel: string;
}

export interface LedgerRow extends Readonly<LedgerEntry> {
  readonly kindLabel: string;
}

/** Newest day first; within a day, the last appended record comes first. */
function newestFirst<T extends { day: number }>(entries: readonly T[], day?: number): T[] {
  return entries.filter((entry) => day === undefined || entry.day === day)
    .reverse().sort((first, second) => second.day - first.day);
}

export function selectJournalEntries(state: Readonly<GameState>, day?: number): JournalRow[] {
  return newestFirst(state.journal, day).map((entry) => ({ ...entry, kindLabel: journalLabels[entry.kind] }));
}

/** Ledger amounts are recorded magnitudes, not a second source of account balances. */
export function selectLedgerEntries(state: Readonly<GameState>, day?: number): LedgerRow[] {
  return newestFirst(state.economy.ledger, day).map((entry) => ({ ...entry, kindLabel: ledgerLabels[entry.kind] }));
}

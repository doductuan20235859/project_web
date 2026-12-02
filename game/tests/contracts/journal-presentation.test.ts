import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { selectJournalEntries, selectLedgerEntries } from '../../src/application/journal-selectors';
import { RelationshipsPanel } from '../../src/features/dashboard/RelationshipsPanel';
import { JournalPanel } from '../../src/features/journal/JournalPanel';
import { makeReviewDay1 } from '../../src/testing/day-fixtures';

describe('journal presentation from a snapshot', () => {
  it('sorts and filters history without changing saved arrays, balances or summary', () => {
    const state = makeReviewDay1();
    state.clock.day = 2;
    state.turn.summary = { day: 2, message: 'Tổng kết nguyên văn ngày 2.' };
    state.journal.push(
      { id: 'second-day', day: 2, kind: 'milestone', message: 'Ngày 2' },
      { id: 'late-first-day', day: 1, kind: 'decision', message: 'Ghi chép bổ sung ngày 1' },
    );
    state.economy.ledger.push({ id: 'day-2-expense', day: 2, kind: 'expense', amount: 50, reason: 'Chi phí ngày 2' });
    const before = structuredClone(state);
    Object.freeze(state.journal);
    Object.freeze(state.economy.ledger);
    state.journal.forEach((entry) => Object.freeze(entry));
    state.economy.ledger.forEach((entry) => Object.freeze(entry));

    expect(selectJournalEntries(state).map((entry) => entry.id)).toEqual(['second-day', 'late-first-day', 'fixture-journal-1']);
    expect(selectLedgerEntries(state, 2).map((entry) => entry.id)).toEqual(['day-2-expense']);
    expect(selectJournalEntries(state, 2).map((entry) => entry.message)).toEqual(['Ngày 2']);
    expect(selectLedgerEntries(state, 1)).toHaveLength(3);
    expect(state).toEqual(before);
  });

  it('does not invent records from summary text or recalculate balances from the ledger', () => {
    const state = makeReviewDay1();
    state.turn.summary = { day: 1, message: 'Tiền +999999, lương +888888, quan hệ +100.' };
    state.journal = [];
    state.economy.ledger = [];
    const before = structuredClone(state);
    expect(selectJournalEntries(state, 1)).toEqual([]);
    expect(selectLedgerEntries(state, 1)).toEqual([]);
    expect(state).toEqual(before);
  });

  it('renders NPC names and individual scores entirely from props', () => {
    const html = renderToStaticMarkup(createElement(RelationshipsPanel, {
      npcs: [{ id: 'sato', name: 'Đồng nghiệp mới', description: 'Tên từ props' }],
      relationships: { lan: 99, sato: 7, haru: 42, family: 100 },
    }));
    expect(html).toContain('Đồng nghiệp mới');
    expect(html).toContain('<strong>7');
    expect(html).not.toContain('<strong>99');
    expect(html).not.toContain('Lan');
  });

  it('renders saved messages as text without executing embedded HTML', () => {
    const state = makeReviewDay1();
    state.journal[0]!.message = '<script>alert("test")</script>\nDòng ghi chép thứ hai.';
    const html = renderToStaticMarkup(createElement(JournalPanel, { entries: selectJournalEntries(state) }));
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('\nDòng ghi chép thứ hai.');
  });
});

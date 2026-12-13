import { expect, it } from 'vitest';
import { getGameStateIssues } from '../../src/domain/invariants';
import type { EconomyState, GameState, LedgerEntry } from '../../src/domain/model/game-state';
import { createActivityOptionsProvider, createCommandExecutor } from '../../src/engine/execute-command';
import { createRandomState } from '../../src/engine/rng';
import { fixtureGameplayContent, makePlanningDay1 } from '../../src/testing/day-fixtures';
import { accepted, ack, execute } from './commands';

// Synthetic stress case: 24 - 10 + 5 = 19 before sleep, back to 24 every morning.
const { dayRules } = fixtureGameplayContent;
const content = {
  ...fixtureGameplayContent,
  dayRules: {
    ...dayRules,
    workDays: Array.from({ length: 30 }, (_, index) => index + 1),
    endOfDay: {
      ...dayRules.endOfDay,
      sleep: { ...dayRules.endOfDay.sleep, energyDelta: 5, healthDelta: 0 },
    },
  },
};
const run = createCommandExecutor(content);
const options = createActivityOptionsProvider(content);

function reconcile(economy: EconomyState, openingCash: number) {
  const totals: Record<LedgerEntry['kind'], number> = {
    'wage-accrual': 0, payroll: 0, expense: 0, payment: 0,
  };
  for (const entry of economy.ledger) totals[entry.kind] += entry.amount;
  expect(economy.cash).toBe(openingCash + totals.payroll - totals.payment);
  expect(economy.unpaidWages).toBe(totals['wage-accrual'] - totals.payroll);
  expect(economy.unpaidEssentialCosts).toBe(totals.expense - totals.payment);
}

function reload(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state));
}

it.each([[0, 90], [7, 88], [123, 90], [0xffff_ffff, 90]])(
  'replays all 60 commands and reconciles every review for seed %i', (seed, firstHealth) => {
    let state = makePlanningDay1();
    state.random = createRandomState(seed);
    state.character.energy = 24;
    state.economy.cash = 40;

    for (let day = 1; day <= 30; day++) {
      const before = reload(state);
      expect(state.clock).toEqual({ day, phase: 'planning' });
      options(state);
      expect(run(state, execute(state))).toMatchObject({ error: { code: 'INSUFFICIENT_RESOURCES' } });
      expect(state).toEqual(before);

      const command = execute(state, 'fixture-rest');
      const result = run(state, command);
      expect(result).toEqual(run(before, command));
      expect(state).toEqual(before);
      const review = accepted(result);
      expect(getGameStateIssues(review)).toEqual([]);
      expect(review.clock).toEqual({ day, phase: 'review' });
      expect(review.meta.revision).toBe(day * 2 - 1);
      expect(review.random.state).toBe((seed + day * 0x6d2b79f5) >>> 0);
      if (day === 1) expect(review.character.health).toBe(firstHealth);
      reconcile(review.economy, 40);
      if (day < 30) {
        expect(review.economy).toMatchObject({
          cash: 0, unpaidWages: day * 1000, unpaidEssentialCosts: day * 100 - 40,
          paidPayrollPeriods: [],
        });
      } else {
        expect(review.economy).toMatchObject({ cash: 27040, unpaidWages: 0, unpaidEssentialCosts: 0 });
        expect(review.economy.paidPayrollPeriods).toHaveLength(1);
        expect(review.economy.ledger.filter((entry) => entry.day === 30)
          .map(({ kind, amount }) => [kind, amount])).toEqual([
          ['wage-accrual', 1000], ['payroll', 30000], ['expense', 100],
          ['payment', 100], ['payment', 2860],
        ]);
        expect(review.turn.summary?.message).toContain(String(review.economy.cash));
      }

      const saved = reload(review);
      const confirm = ack(saved);
      state = accepted(run(saved, confirm));
      expect(state).toEqual(accepted(run(review, confirm)));
      expect(saved).toEqual(review);
      expect(getGameStateIssues(state)).toEqual([]);
      expect(state.meta.revision).toBe(day * 2);
      expect(state.economy).toEqual(review.economy);
      expect(state.random).toEqual(review.random);
      expect(state.journal).toEqual(review.journal);
      expect(run(state, confirm)).toMatchObject({ error: { code: 'STALE_COMMAND' } });
    }

    expect(state.clock).toEqual({ day: 30, phase: 'finished' });
    expect(state.turn.summary?.day).toBe(30);
    expect(run(state, execute(state))).toMatchObject({ error: { code: 'INVALID_PHASE' } });
    expect(run(state, { ...ack(state), commandId: 'after-end' }))
      .toMatchObject({ error: { code: 'INVALID_PHASE' } });
  },
);

it('reconciles immediate activity payments and a partial essential payment', () => {
  const start = makePlanningDay1();
  start.economy.cash = 250;
  const review = accepted(run(start, execute(start)));
  reconcile(review.economy, 250);
  expect(review.economy).toMatchObject({ cash: 0, unpaidEssentialCosts: 50 });
});

import type { ActivityOptionsProvider, CommandExecutor } from '../../src/application/ports/command-executor';
import { expect, it } from 'vitest';
import { createActivityOptionsProvider, createCommandExecutor } from '../../src/engine/execute-command';
import {
  fixtureGameplayContent, makePlanningDay1, makePlanningDay2, makeReviewDay1,
} from '../../src/testing/day-fixtures';
import { accepted, ack, execute } from './commands';

const run: CommandExecutor = createCommandExecutor(fixtureGameplayContent);
const options: ActivityOptionsProvider = createActivityOptionsProvider(fixtureGameplayContent);

it('matches the independent day-one snapshots without depending on adapter labels', () => {
  const start = makePlanningDay1();
  const review = accepted(run(start, execute(start)));
  const next = accepted(run(review, ack(review)));
  for (const [actual, expected] of [[review, makeReviewDay1()], [next, makePlanningDay2()]] as const) {
    const { ledger, ...balances } = expected.economy;
    expect(actual).toMatchObject({
      clock: expected.clock, character: expected.character, economy: balances,
      meta: { revision: expected.meta.revision }, turn: { activityId: expected.turn.activityId },
    });
    expect(actual.economy.ledger.filter((entry) => entry.kind !== 'payment')).toMatchObject(ledger.map(({ kind, amount }) => ({ kind, amount })));
  }
  expect(review.turn.summary?.day).toBe(1);
  expect(next.turn.summary).toBeNull();
  expect(next.meta.lastCommandId).toBe(ack(review).commandId);
  expect(start).toEqual(makePlanningDay1());
});

it.each([[29, 200, false], [30, 199, false], [30, 200, true]] as const)(
  'checks study after shift at energy %i and cash %i', (energy, cash, available) => {
    const state = makePlanningDay1();
    state.character.energy = energy;
    state.economy.cash = cash;
    const before = structuredClone(state);
    const option = options(state).find(({ id }) => id === 'fixture-study');
    expect(option?.available).toBe(available);
    const result = run(state, execute(state));
    expect(result.ok).toBe(available);
    if (!available) {
      expect(option?.unavailableReason).toBeTruthy();
      expect(result).toMatchObject({ error: {
        code: 'INSUFFICIENT_RESOURCES', message: option?.unavailableReason,
      } });
    }
    expect(state).toEqual(before);
  },
);

it('rejects stale, duplicate, unknown and out-of-phase commands without side effects', () => {
  const state = makePlanningDay1();
  const review = makeReviewDay1();
  expect(run(state, ack(state))).toMatchObject({ error: { code: 'INVALID_PHASE' } });
  expect(run(review, execute(review))).toMatchObject({ error: { code: 'INVALID_PHASE' } });
  expect(run(state, execute(state, 'unknown'))).toMatchObject({ error: { code: 'INVALID_CHOICE' } });
  expect(run(review, ack(state))).toMatchObject({ error: { code: 'STALE_COMMAND' } });
  expect(run(review, { ...ack(review), commandId: review.meta.lastCommandId! }))
    .toMatchObject({ error: { code: 'STALE_COMMAND' } });
  expect(options(review).every((option) => !option.available && option.unavailableReason)).toBe(true);
  expect(state).toEqual(makePlanningDay1());
  expect(review).toEqual(makeReviewDay1());
});

import { expect, it } from 'vitest';
import { createActivityOptionsProvider, createCommandExecutor } from '../../src/engine/execute-command';
import { fixtureGameplayContent, makePlanningDay1 } from '../../src/testing/day-fixtures';
import { accepted, ack, execute } from './commands';

const rules = fixtureGameplayContent.dayRules;
const run = createCommandExecutor({
  ...fixtureGameplayContent,
  dayRules: {
    ...rules, payrollDays: [3],
    endOfDay: {
      ...rules.endOfDay,
      exhaustion: { ...rules.endOfDay.exhaustion, healthLossChance: 1 },
    },
  },
});

it.each([[34, 89, 1], [35, 91, 0]])(
  'checks 19/20 after shift and study, before sleep (start %i)', (energy, health, exhausted) => {
    const state = makePlanningDay1();
    Object.assign(state.character, { energy, japaneseXp: 99, stress: 99 });
    const review = accepted(run(state, execute(state)));
    expect(review.character).toMatchObject({
      energy: energy - 5, health, japaneseXp: 104, stress: 98,
    });
    expect(review.counters.consecutiveExhaustedDays).toBe(exhausted);
    expect(review.random.state !== state.random.state).toBe(Boolean(exhausted));
  },
);

it('accrues once per shift, carries shortfalls and pays on a day off', () => {
  let state = makePlanningDay1();
  state.economy.cash = 40;
  for (const [activity, cash, unpaidWages, unpaidEssentialCosts, daysWithoutLivingMoney] of [
    ['fixture-overtime', 0, 1500, 60, 1],
    ['fixture-rest', 0, 2500, 160, 2],
    ['fixture-rest', 2240, 0, 0, 0],
    ['fixture-rest', 2140, 0, 0, 0],
  ] as const) {
    const before = structuredClone(state);
    const result = run(state, execute(state, activity));
    const review = accepted(result);
    expect(state).toEqual(before);
    expect(review.economy).toMatchObject({ cash, unpaidWages, unpaidEssentialCosts });
    expect(review.counters.daysWithoutLivingMoney).toBe(daysWithoutLivingMoney);
    expect(review.work.overtimeDays).toEqual([1]);
    if (review.clock.day === 3) {
      expect(result).toMatchObject({ notices: [{ kind: 'info' }] });
      expect(review.economy.paidPayrollPeriods).toHaveLength(1);
    }
    const snapshot = structuredClone(review);
    expect(run(review, execute(state))).toMatchObject({ error: { code: 'STALE_COMMAND' } });
    expect(run(review, { ...execute(review), commandId: 'wrong-phase' })).toMatchObject({ error: { code: 'INVALID_PHASE' } });
    state = accepted(run(review, ack(review)));
    expect(review).toEqual(snapshot);
    expect(state.economy).toEqual(review.economy);
  }
});

it('keeps previews and commands aligned even when minimum energy understates the cost', () => {
  const content = {
    ...fixtureGameplayContent,
    dayRules: { ...rules, activities: rules.activities.map((a) => ({ ...a, minimumEnergy: 0 })) },
  };
  const options = createActivityOptionsProvider(content);
  const dispatch = createCommandExecutor(content);
  for (const energy of [9, 10, 14, 15, 24, 25]) {
    const state = makePlanningDay1();
    state.character.energy = energy;
    const before = structuredClone(state);
    for (const option of options(state)) {
      const minimum = { 'fixture-rest': 10, 'fixture-study': 15, 'fixture-overtime': 25 };
      const allowed = energy >= minimum[option.id as keyof typeof minimum];
      expect(option.available).toBe(allowed);
      expect(dispatch(state, execute(state, option.id)).ok).toBe(allowed);
    }
    expect(state).toEqual(before);
  }
});

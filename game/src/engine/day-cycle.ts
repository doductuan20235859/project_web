import type { ActivityDefinition, DayEffects, DayRules } from '../domain/model/day-rules';
import type { GameState, LedgerEntry } from '../domain/model/game-state';
import { MVP_DAY_COUNT } from './calendar';

function bounded(value: number) {
  return Math.max(0, Math.min(100, value));
}

function record(state: GameState, kind: LedgerEntry['kind'], amount: number, reason: string, source: string) {
  const { day } = state.clock;
  if (amount) state.economy.ledger.push({ id: day + ':' + source, day, kind, amount, reason });
}

function apply(state: GameState, effects: DayEffects, source: string, reason: string) {
  const { character, economy } = state;
  character.energy = bounded(character.energy + effects.energyDelta);
  character.health = bounded(character.health + effects.healthDelta);
  character.stress = bounded(character.stress + effects.stressDelta);
  character.japaneseXp += effects.japaneseXpDelta;
  economy.unpaidWages += effects.unpaidWagesDelta;
  record(state, 'wage-accrual', effects.unpaidWagesDelta, reason, source);
}

// Preview and execution prepare the same private candidate. Settlement never runs in preview.
export function planDay(input: Readonly<GameState>, rules: DayRules, activity: ActivityDefinition) {
  const state = structuredClone<GameState>(input);
  const { character, economy, clock } = state;
  if (rules.workDays.includes(clock.day)) {
    if (character.energy + rules.basicShift.energyDelta < 0) return 'Không đủ thể lực cho ca làm.';
    apply(state, rules.basicShift, 'shift', 'Ca làm cơ bản');
  }
  if (character.energy < activity.minimumEnergy || character.energy + activity.effects.energyDelta < 0) {
    return 'Không đủ thể lực sau ca làm.';
  }
  if (economy.cash < activity.cashCost) return 'Không đủ tiền mặt cho hoạt động.';

  economy.cash -= activity.cashCost;
  record(state, 'expense', activity.cashCost, activity.name, 'activity');
  apply(state, activity.effects, 'bonus', activity.name);
  if (activity.isOvertime) state.work.overtimeDays.push(clock.day);
  state.turn.activityId = activity.id;
  return state;
}

export function settleDay(state: GameState, rules: DayRules, activity: ActivityDefinition) {
  const { clock, economy } = state;
  const { day } = clock;
  const { essentialCost, sleep } = rules.endOfDay;
  const paid = Math.min(economy.cash, essentialCost);
  economy.cash -= paid;
  economy.unpaidEssentialCosts += essentialCost - paid;
  record(state, 'expense', essentialCost, 'Sinh hoạt', 'essential');
  apply(state, sleep, 'sleep', 'Nghỉ đêm');
  const message = `Ngày ${day} · ${activity.name}. Tiền mặt ${economy.cash} JPY, lương chờ nhận ${economy.unpaidWages} JPY.`;
  state.turn.summary = { day, message };
  state.journal.push({ id: 'day:' + day, day, kind: 'system', message });
  clock.phase = 'review';
}

export function acknowledgeDay(input: Readonly<GameState>) {
  const state = structuredClone<GameState>(input);
  if (state.clock.day === MVP_DAY_COUNT) {
    state.clock.phase = 'finished';
  } else {
    state.clock = { day: state.clock.day + 1, phase: 'planning' };
    state.turn = { activityId: null, summary: null, eventQueue: [] };
  }
  return state;
}

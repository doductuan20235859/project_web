import type { ActivityOption } from '../domain/model/day-view';
import type { GameRuleError } from '../domain/errors';
import { assertGameState } from '../domain/invariants';
import type { EngineResult, GameCommand, GameNotice } from '../domain/model/command';
import type { DayEffects, GameplayContent } from '../domain/model/day-rules';
import type { GameState } from '../domain/model/game-state';
import { acknowledgeDay, planDay, settleDay } from './day-cycle';

function failure(code: GameRuleError['code'], message: string): EngineResult {
  return { ok: false, error: { code, message } };
}

function planningError(state: Readonly<GameState>, { registry, dayRules }: GameplayContent) {
  if (state.clock.phase !== 'planning') return 'Chỉ chọn hoạt động khi lập kế hoạch.';
  if (state.meta.contentVersion !== registry.version || state.meta.rulesVersion !== dayRules.version ||
      registry.rulesVersion !== dayRules.version) return 'Phiên bản luật hoặc nội dung không khớp.';
  return null;
}

function effectLabels(effects: DayEffects) {
  const labels: Record<keyof DayEffects, string> = {
    energyDelta: 'Thể lực', healthDelta: 'Sức khỏe', stressDelta: 'Căng thẳng',
    japaneseXpDelta: 'XP tiếng Nhật', unpaidWagesDelta: 'Lương chờ nhận (JPY)',
  };
  return (Object.keys(labels) as (keyof DayEffects)[])
    .filter((key) => effects[key] !== 0)
    .map((key) => labels[key] + (effects[key] > 0 ? ' +' : ' ') + effects[key]);
}

export function createActivityOptionsProvider(content: GameplayContent) {
  return (state: Readonly<GameState>): readonly ActivityOption[] => content.dayRules.activities.map((activity) => {
    const candidate = planningError(state, content) ?? planDay(state, content.dayRules, activity);
    const unavailableReason = typeof candidate === 'string' ? candidate : null;
    const { id, name, description, cashCost } = activity;
    return {
      id, name, description, cashCost, available: unavailableReason === null,
      unavailableReason, effectLabels: effectLabels(activity.effects),
    };
  });
}

export function createCommandExecutor(content: GameplayContent) {
  const rules = content.dayRules;
  return (state: Readonly<GameState>, command: GameCommand): EngineResult => {
    if (!command.commandId.trim() || command.expectedRevision !== state.meta.revision || command.commandId === state.meta.lastCommandId) {
      return failure('STALE_COMMAND', 'Lệnh đã cũ hoặc đã xử lý.');
    }
    const notices: GameNotice[] = [];
    let nextState: GameState;
    if (command.type === 'EXECUTE_DAY') {
      const error = planningError(state, content);
      if (error) return failure('INVALID_PHASE', error);
      const activity = rules.activities.find(({ id }) => id === command.activityId);
      if (!activity) return failure('INVALID_CHOICE', 'Hoạt động không tồn tại.');
      const candidate = planDay(state, rules, activity);
      if (typeof candidate === 'string') return failure('INSUFFICIENT_RESOURCES', candidate);
      nextState = candidate;
      const paycheck = settleDay(nextState, rules, activity);
      if (paycheck) notices.push({ kind: 'info', message: `Đã nhận lương ${paycheck} JPY.` });
    } else if (command.type === 'ACK_DAY' && state.clock.phase === 'review') {
      nextState = acknowledgeDay(state);
    } else {
      return failure('INVALID_PHASE', 'Không thể thực hiện lệnh ở bước này.');
    }
    nextState.meta.revision++;
    nextState.meta.lastCommandId = command.commandId;
    assertGameState(nextState);
    return { ok: true, nextState, notices };
  };
}

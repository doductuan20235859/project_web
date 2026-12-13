import type { EngineResult } from '../../src/domain/model/command';
import type { GameState } from '../../src/domain/model/game-state';

export function accepted(result: EngineResult) {
  if (!result.ok) throw new Error(result.error.message);
  return result.nextState;
}

export function execute(state: GameState, activityId = 'fixture-study') {
  return {
    type: 'EXECUTE_DAY', activityId, expectedRevision: state.meta.revision,
    commandId: 'execute-' + state.clock.day,
  } as const;
}

export function ack(state: GameState) {
  return {
    type: 'ACK_DAY', expectedRevision: state.meta.revision, commandId: 'ack-' + state.clock.day,
  } as const;
}

import type { EndOfDayRules } from '../../domain/model/day-rules';
import type { GameState } from '../../domain/model/game-state';
import { nextRandom } from '../rng';

export function checkExhaustion(state: GameState, risk: EndOfDayRules['exhaustion']) {
  const { character, counters } = state;
  if (character.energy >= risk.energyBelow) {
    counters.consecutiveExhaustedDays = 0;
    return;
  }
  counters.consecutiveExhaustedDays++;
  const draw = nextRandom(state.random);
  state.random = draw.random;
  if (draw.value < risk.healthLossChance) {
    character.health = Math.max(0, character.health - risk.healthLoss);
  }
}

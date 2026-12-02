import { selectJournalEntries, selectLedgerEntries } from '../application/journal-selectors';
import { ActivityPanel } from '../features/activities/ActivityPanel';
import { DayReview } from '../features/activities/DayReview';
import { GameDashboard } from '../features/dashboard/GameDashboard';
import { fixtureGameplayContent } from '../testing/day-fixtures';
import type { DayWorkbenchSlots } from './contracts';

export const workbenchSlots: DayWorkbenchSlots = {
  activityPanel: ({ state, activityOptions, status, error, actions }) => (
    <ActivityPanel
      key={`${state.meta.runId}:${state.clock.day}:${state.meta.revision}`}
      activityOptions={activityOptions}
      busy={status === 'saving'}
      error={error}
      onExecuteDay={actions.executeDay}
    />
  ),
  dayReview: ({ state, status, error, actions }) => (
    <DayReview
      key={`${state.meta.runId}:${state.clock.day}:${state.meta.revision}`}
      summary={state.turn.summary}
      busy={status === 'saving'}
      error={error}
      onAcknowledgeDay={actions.acknowledgeDay}
      journalEntries={selectJournalEntries(state, state.clock.day)}
      ledgerEntries={selectLedgerEntries(state, state.clock.day)}
    />
  ),
  dashboard: ({ state }) => <GameDashboard state={state} npcs={fixtureGameplayContent.registry.npcs} />,
};

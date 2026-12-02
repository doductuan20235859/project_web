import { ActivityPanel } from '../features/activities/ActivityPanel';
import { DayReview } from '../features/activities/DayReview';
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
    />
  ),
};

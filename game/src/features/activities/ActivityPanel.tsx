import { useId, useState } from 'react';
import type { DayActions } from '../../application/ports/day-actions';
import type { ActivityOption } from '../../domain/model/day-view';
import { Button } from '../../shared/ui/Button';
import { Money } from '../../shared/ui/Money';
import { useDayAction } from '../../shared/ui/use-day-action';
import './activities.css';

interface ActivityPanelProps {
  activityOptions: readonly ActivityOption[];
  busy: boolean;
  error: string | null;
  onExecuteDay: DayActions['executeDay'];
}

export function ActivityPanel({ activityOptions, busy, error, onExecuteDay }: ActivityPanelProps) {
  const id = useId();
  const [selectedId, setSelectedId] = useState('');
  const action = useDayAction(busy);
  const selected = activityOptions.find((option) => option.id === selectedId && option.available)
    ?? activityOptions.find((option) => option.available);
  const message = action.error ?? error;

  return (
    <form
      className="day-panel"
      aria-labelledby={`${id}-heading`}
      aria-busy={action.pending}
      onSubmit={(event) => {
        event.preventDefault();
        if (selected) void action.run(() => onExecuteDay(selected.id));
      }}
    >
      <p className="eyebrow">Một ngày, một lựa chọn</p>
      <h3 id={`${id}-heading`}>Hôm nay bạn muốn làm gì?</h3>
      <p className="day-panel__intro">Chọn một hoạt động và xem chi phí, tác động dự kiến trước khi kết thúc ngày.</p>

      <fieldset className="activity-options" disabled={action.pending}>
        <legend className="sr-only">Hoạt động trong ngày</legend>
        {activityOptions.map((option, index) => {
          const optionId = `${id}-option-${index}`;
          return (
            <label
              key={option.id}
              className={`activity-option${!option.available ? ' activity-option--locked' : ''}`}
            >
              <input
                type="radio"
                name={`${id}-activity`}
                value={option.id}
                checked={selected?.id === option.id}
                disabled={!option.available}
                aria-labelledby={`${optionId}-name`}
                aria-describedby={`${optionId}-description ${optionId}-details`}
                onChange={() => setSelectedId(option.id)}
              />
              <span className="activity-option__body">
                <span className="activity-option__heading">
                  <strong id={`${optionId}-name`}>{option.name}</strong>
                  <span className="activity-option__cost">
                    {option.cashCost === 0 ? 'Miễn phí' : <Money amount={option.cashCost} />}
                  </span>
                </span>
                <span id={`${optionId}-description`} className="activity-option__description">{option.description}</span>
                <span id={`${optionId}-details`}>
                  <span className="activity-option__effects">
                    {option.effectLabels.map((effect, effectIndex) => <span key={effectIndex}>{effect}</span>)}
                  </span>
                  {!option.available && (
                    <span className="activity-option__reason">Đang khóa: {option.unavailableReason ?? 'Hoạt động hiện chưa khả dụng.'}</span>
                  )}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      {!selected && <p className="day-panel__intro">Chưa có hoạt động khả dụng. Vui lòng kiểm tra lại sau.</p>}
      {message && <p className="inline-error" role="alert">{message}</p>}
      {action.pending && <p className="day-panel__status" role="status">Đang lưu kết quả, vui lòng chờ…</p>}
      <div className="day-panel__footer">
        <p>{selected ? <>Đã chọn: <strong>{selected.name}</strong></> : 'Chưa thể kết thúc ngày.'}</p>
        <Button type="submit" disabled={action.pending || !selected}>
          {action.pending ? 'Đang lưu…' : 'Thực hiện và kết thúc ngày'}
        </Button>
      </div>
    </form>
  );
}

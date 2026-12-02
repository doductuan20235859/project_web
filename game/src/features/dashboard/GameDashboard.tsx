import { selectBackgroundLabel, selectGoalLabel, selectJapaneseLevel } from '../../application/selectors';
import { selectJournalEntries, selectLedgerEntries } from '../../application/journal-selectors';
import { contentRegistry } from '../../content/registry';
import type { ContentRegistry } from '../../domain/model/content';
import type { GameState } from '../../domain/model/game-state';
import { Avatar } from '../../shared/ui/Avatar';
import { StatBar } from '../../shared/ui/StatBar';
import { JournalPanel } from '../journal/JournalPanel';
import { LedgerPanel } from '../journal/LedgerPanel';
import { FinancePanel } from './FinancePanel';
import { RelationshipsPanel } from './RelationshipsPanel';

interface GameDashboardProps {
  state: Readonly<GameState>;
  npcs?: ContentRegistry['npcs'];
}

export function GameDashboard({ state, npcs = contentRegistry.npcs }: GameDashboardProps) {
  const goal = contentRegistry.goals.find((item) => item.id === state.character.goalId);

  return (
    <div className="dashboard">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">Chương 01 · Ngày {state.clock.day} / 30</p>
          <h1>Chào {state.character.name},<br />hành trình đã bắt đầu.</h1>
        </div>
        <span className="save-indicator"><span aria-hidden="true" />Đã lưu trên thiết bị</span>
      </div>

      <div className="dashboard-grid">
        <section className="paper-card profile-card" aria-labelledby="profile-heading">
          <Avatar avatarId={state.character.avatarId} large />
          <p className="eyebrow">Trang nhật ký đầu tiên</p>
          <h2 id="profile-heading">{state.character.name}</h2>
          <p className="muted">{selectBackgroundLabel(state, contentRegistry)}</p>
          <div className="profile-goal">
            <span className="eyebrow">Điều bạn hướng tới</span>
            <strong>{selectGoalLabel(state, contentRegistry)}</strong>
            <p>{goal?.description}</p>
          </div>
        </section>

        <div className="dashboard-main">
          <FinancePanel economy={state.economy} />

          <section className="paper-card" aria-labelledby="wellbeing-heading">
            <div className="section-heading">
              <h2 id="wellbeing-heading">Bạn hôm nay</h2>
              <span className="small-label">Lắng nghe bản thân</span>
            </div>
            <div className="wellbeing-grid">
              <StatBar label="Thể lực" value={state.character.energy} />
              <StatBar label="Sức khỏe" value={state.character.health} tone="blue" />
              <StatBar label="Căng thẳng" value={state.character.stress} tone="rose" />
            </div>
            <div className="skill-row">
              <span>Năng lực tiếng Nhật<br /><span className="small-label">{selectJapaneseLevel(state)}</span></span>
              <strong>{state.character.japaneseXp} <span className="muted">XP</span></strong>
            </div>
          </section>

          <RelationshipsPanel relationships={state.relationships} npcs={npcs} />
          <JournalPanel entries={selectJournalEntries(state)} />
          <LedgerPanel entries={selectLedgerEntries(state)} />
        </div>
      </div>
    </div>
  );
}

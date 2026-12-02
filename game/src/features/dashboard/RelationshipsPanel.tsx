import { useId } from 'react';
import type { NamedDefinition } from '../../domain/model/content';
import type { GameState } from '../../domain/model/game-state';
import type { NpcId } from '../../domain/model/ids';

interface RelationshipsPanelProps {
  relationships: Readonly<GameState['relationships']>;
  npcs: readonly NamedDefinition<NpcId>[];
}

export function RelationshipsPanel({ relationships, npcs }: RelationshipsPanelProps) {
  const id = useId();
  return (
    <section className="paper-card" aria-labelledby={id}>
      <div className="section-heading"><h2 id={id}>Những người bên bạn</h2></div>
      <ul className="relationship-list">
        {npcs.map((npc) => (
          <li key={npc.id}>
            <span className="relationship-initial" aria-hidden="true">{npc.name.charAt(0)}</span>
            <span className="relationship-name">{npc.name}</span>
            <strong>{relationships[npc.id]}<span className="muted"> / 100</span></strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { settingsFor, strengthOf } from '@drownlight/engine';
import type { CSSProperties } from 'react';
import { useGame } from '../game-context.tsx';
import { Amount } from './Picture.tsx';
import { Boat, colourOf, Force } from './Pieces.tsx';

/** One plate per player: score, and their pieces at the battle. */
export function Nameplates() {
  const { view, pack, who, open } = useGame();
  const settings = settingsFor(pack, view.variants);
  return (
    <div className="nameplates">
      {view.players.map((player, seat) => {
        const strength = strengthOf(settings, player.battle);
        const state = view.waitingFor.includes(seat) ? 'now' : player.done ? 'done' : '';
        return (
          <button
            key={seat}
            className={`nameplate ${state}`}
            style={{ '--c': colourOf(seat) } as CSSProperties}
            onClick={() => open({ kind: 'player', seat })}
          >
            <span>
              <Boat seat={seat} />
              <span className="nameplate-name">{who(seat)}</span>
              <Amount id={settings.winResource} n={player.stores[settings.winResource] ?? 0} />
            </span>
            <span className="nameplate-pieces">
              {strength > 0 && (
                <>
                  <Force seat={seat} pieces={player.battle} most={3} />
                  {strength}
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

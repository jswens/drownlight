import { useGame } from '../../game-context.tsx';
import { Cost } from '../../parts/Card.tsx';
import { Dock } from '../../parts/Dock.tsx';
import { Header } from '../../parts/Header.tsx';
import { Nameplates } from '../../parts/Nameplates.tsx';
import { Amounts, Picture, Token } from '../../parts/Picture.tsx';
import { Boat } from '../../parts/Pieces.tsx';
import './compact.css';

function Line({ id }: { id: string }) {
  const { pack, theme, view, selection, canSend, pickSpace } = useGame();
  const space = pack.spaces[id]!;
  const card = selection.card === null ? undefined : view.own.hand[selection.card];
  const lit = !!card && canSend(card, id);
  return (
    <button className={`line ${lit ? 'lit' : card ? 'dim' : ''}`} onClick={() => pickSpace(id)}>
      <Picture item={view.closed.includes(id) ? 'table.back' : `space.${id}`} />
      <span className="line-main">
        <b>
          <Token item={`faction.${space.flag}`} />
          {theme.name(`space.${id}`)}
        </b>
        <span>
          {view.closed.includes(id) ? (
            'Closed this round'
          ) : (
            <>
              <Cost amounts={space.pay} />
              <Amounts of={space.gain} />
            </>
          )}
        </span>
      </span>
      {(view.occupied[id] ?? []).map((seat) => (
        <Boat key={seat} seat={seat} />
      ))}
    </button>
  );
}

/** One line per space, for small screens or a quick turn. */
export function CompactMode() {
  const { pack, theme, view, open } = useGame();
  return (
    <main className="game">
      <Header />
      <section className="lines" aria-label="The board">
        <button className="line line-prize" onClick={() => open({ kind: 'prize' })}>
          <Picture item={`prize.${view.prize}`} />
          <span className="line-main">
            <b>{theme.name(`prize.${view.prize}`)}</b>
            <span>
              First place: <Amounts of={pack.prizes[view.prize]?.places[0] ?? {}} />
            </span>
          </span>
        </button>
        <Nameplates />
        {Object.keys(pack.spaces).map((id) => (
          <Line key={id} id={id} />
        ))}
      </section>
      <Dock />
    </main>
  );
}

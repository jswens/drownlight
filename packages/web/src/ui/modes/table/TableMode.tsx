import { useGame } from '../../game-context.tsx';
import { PrizeCard, SpaceCard } from '../../parts/Card.tsx';
import { Dock } from '../../parts/Dock.tsx';
import { Header } from '../../parts/Header.tsx';
import { Mat } from '../../parts/Mat.tsx';
import { Nameplates } from '../../parts/Nameplates.tsx';
import './table.css';

/** Board spaces as cards around the prize, on a mat. */
export function TableMode() {
  const { pack, view, open } = useGame();
  const spaces = Object.keys(pack.spaces);
  const top = spaces.slice(0, 3);
  return (
    <main className="game">
      <Header />
      <section className="board" aria-label="The table">
        <div className="mat">
          <Mat />
        </div>
        {top.map((id) => (
          <SpaceCard key={id} id={id} />
        ))}
        <PrizeCard id={view.prize} onClick={() => open({ kind: 'prize' })} />
        <Nameplates />
        {spaces.slice(3).map((id) => (
          <SpaceCard key={id} id={id} />
        ))}
      </section>
      <Dock />
    </main>
  );
}

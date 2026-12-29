import type { BattlePieces, Seat } from '@drownlight/engine';
import type { CSSProperties } from 'react';
import { useGame } from '../game-context.tsx';
import { Amount, Token } from './Picture.tsx';

const COLOURS = ['#d0207f', '#2766b8', '#e2730f', '#1f9160', '#7a4bb0', '#8a6a3a', '#3a8f9a', '#b03a3a'];
export const colourOf = (seat: Seat): string => COLOURS[seat % COLOURS.length]!;
const HULL = 'M14 1v15H3zM17 5l9 11h-9zM1 18h28l-5.5 8.5h-17z';

/** A player's captain piece. */
export function Boat({ seat }: { seat: Seat }) {
  const { who } = useGame();
  return (
    <svg className="boat" viewBox="0 0 32 29" role="img" aria-label={who(seat)}>
      <path d={HULL} transform="translate(1.8 2)" opacity=".5" />
      <path d={HULL} fill={colourOf(seat)} stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" paintOrder="stroke" />
    </svg>
  );
}

function Crew({ seat, n, most }: { seat: Seat; n: number; most: number }) {
  const cube = (key: number) => <span key={key} className="cube" style={{ '--c': colourOf(seat) } as CSSProperties} />;
  if (n > most)
    return (
      <span className="amount">
        {cube(0)}&times;{n}
      </span>
    );
  return <span className="cubes">{Array.from({ length: n }, (_, i) => cube(i))}</span>;
}

/** A player's pieces at the battle. `full` also shows cannon and tricks. */
export function Force({
  seat,
  pieces,
  most,
  full = false,
}: {
  seat: Seat;
  pieces: BattlePieces;
  most: number;
  full?: boolean;
}) {
  return (
    <>
      {pieces.crew > 0 && <Crew seat={seat} n={pieces.crew} most={most} />}
      {Array.from({ length: Math.min(3, pieces.beast) }, (_, i) => (
        <Token key={i} item="resource.beast" />
      ))}
      {full && pieces.cannon > 0 && <Amount id="cannon" n={pieces.cannon} />}
      {full && pieces.trick > 0 && <Amount id="trick" n={pieces.trick} sign="+" />}
    </>
  );
}

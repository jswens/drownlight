import type { GameSummary } from '@drownlight/protocol';

/** Who the game is waiting for, or who won. */
export function status({ players, waitingFor, winner }: GameSummary): string {
  const name = (seat: number) => players[seat]?.name ?? `Player ${seat + 1}`;
  if (winner !== null) return `${name(winner)} won`;
  return `Waiting for ${waitingFor.map(name).join(' and ')}`;
}

const UNITS: [unit: Intl.RelativeTimeFormatUnit, seconds: number][] = [
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
];
const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** How long ago, as of when it was drawn. The exact time shows on hover. */
export function Ago({ at }: { at: string }) {
  const seconds = (Date.now() - Date.parse(at)) / 1000;
  const [unit, size] = UNITS.find(([, size]) => seconds >= size) ?? [];
  return (
    <time dateTime={at} title={new Date(at).toLocaleString()}>
      {unit && size ? words.format(-Math.floor(seconds / size), unit) : 'just now'}
    </time>
  );
}

import type { PlayerView, Seat } from '@drownlight/engine';

/** Which panel is open. Some open by themselves; see `automaticSheet`. */
export type SheetState =
  | { kind: 'send'; card: string; space: string }
  | { kind: 'look'; item: string }
  | { kind: 'pile'; pile: 'deck' | 'discard' }
  | { kind: 'raiseSails' }
  | { kind: 'player'; seat: Seat }
  | { kind: 'prize' }
  | { kind: 'log' }
  | { kind: 'options' }
  | { kind: 'adjust' }
  | { kind: 'editor'; item: string | null }
  | { kind: 'battle' }
  | { kind: 'catchUp' }
  | { kind: 'trick' }
  | { kind: 'over' };

/** How far this player has read. Kept on the device. */
export interface Seen {
  log: number;
  battleRound: number;
  over: boolean;
}

export const NOTHING_SEEN: Seen = { log: 0, battleRound: 0, over: false };

export const newsFor = (view: PlayerView, seen: Seen) =>
  view.log.filter((e) => e.id > seen.log && !('seat' in e && e.seat === view.seat));

/** The panel that should open without being asked for, most urgent first. */
export function automaticSheet(view: PlayerView, seen: Seen): SheetState | null {
  if (view.lastBattle && view.lastBattle.round > seen.battleRound) return { kind: 'battle' };
  if (view.phase === 'tricks' && view.waitingFor.includes(view.seat)) return { kind: 'trick' };
  if (view.phase === 'over' && !seen.over) return { kind: 'over' };
  const othersMoved = newsFor(view, seen).some((e) => 'seat' in e);
  if (view.phase === 'place' && view.waitingFor.includes(view.seat) && othersMoved) return { kind: 'catchUp' };
  return null;
}

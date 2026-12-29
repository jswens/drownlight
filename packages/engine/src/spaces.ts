import { canAfford, sum } from './amounts.ts';
import type { Amounts, GamePack, Space } from './pack.ts';
import { settingsFor } from './settings.ts';
import type { Seat } from './state.ts';

/** The public part of a game that these checks need. Both the full state and a player's view have it. */
export interface Board {
  players: readonly { stores: Amounts; standing: Amounts }[];
  variants: Record<string, string>;
  occupied: Record<string, Seat[]>;
  closed: string[];
}

export type Blocked =
  | { reason: 'closed' }
  | { reason: 'yours' }
  | { reason: 'taken'; by: Seat }
  | { reason: 'needs'; needs: Amounts }
  | { reason: 'cost'; cost: Amounts };

export function getSpace(pack: GamePack, id: string): Space {
  const space = pack.spaces[id];
  if (!space) throw new Error(`Unknown space ${id}`);
  return space;
}

/** What it costs this player to use a space right now. */
export function spaceCost(pack: GamePack, board: Board, seat: Seat, id: string): Amounts {
  const { sharedSpaces } = settingsFor(pack, board.variants);
  const others = (board.occupied[id] ?? []).some((s) => s !== seat);
  const base = getSpace(pack, id).pay;
  return others && sharedSpaces.allowed ? sum(base, sharedSpaces.cost) : base;
}

/** Why this player can't use a space, or null if they can. */
export function whyBlocked(pack: GamePack, board: Board, seat: Seat, id: string): Blocked | null {
  const space = getSpace(pack, id);
  const player = board.players[seat];
  if (!player) throw new Error(`No player at seat ${seat}`);
  const here = board.occupied[id] ?? [];
  if (board.closed.includes(id)) return { reason: 'closed' };
  if (here.includes(seat)) return { reason: 'yours' };
  if (here[0] !== undefined && !settingsFor(pack, board.variants).sharedSpaces.allowed)
    return { reason: 'taken', by: here[0] };
  if (!canAfford(player.standing, space.needs)) return { reason: 'needs', needs: space.needs };
  const cost = spaceCost(pack, board, seat, id);
  return canAfford(player.stores, cost) ? null : { reason: 'cost', cost };
}

export const cardFits = (pack: GamePack, card: string, space: string): boolean =>
  pack.cards[card]?.flags.includes(getSpace(pack, space).flag) ?? false;

/** The most crew a player could send along with this card, counting crew gained on the way. */
export function maxCrew(pack: GamePack, board: Board, seat: Seat, card: string, space: string): number {
  const target = getSpace(pack, space);
  if (!target.sendsCrew) return 0;
  const { crewResource: crew, maxCrewPerSend } = settingsFor(pack, board.variants);
  const have = board.players[seat]?.stores[crew] ?? 0;
  const cost = spaceCost(pack, board, seat, space)[crew] ?? 0;
  const gained = (target.gain[crew] ?? 0) + (pack.cards[card]?.gain[crew] ?? 0);
  return Math.min(maxCrewPerSend, have - cost + gained);
}

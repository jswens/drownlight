import { waitingFor } from './apply.ts';
import type { Amounts } from './pack.ts';
import type { BattlePieces, BattleReport, GameEvent, GameState, Phase, Seat, TrickOrder } from './state.ts';

/** What everyone can see about a player. Hidden cards are only counted. */
export interface PublicPlayer {
  stores: Amounts;
  standing: Amounts;
  captains: number;
  battle: BattlePieces;
  done: boolean;
  counts: { hand: number; deck: number; tricks: number };
}

/** What only the player themselves can see. The deck is sorted, so its order stays secret. */
export interface OwnCards {
  hand: string[];
  deck: string[];
  discard: string[];
  tricks: string[];
  trickOrder: TrickOrder;
}

/** What anyone at the table can see. */
export interface PublicView {
  packId: string;
  round: number;
  firstSeat: Seat;
  turn: Seat;
  phase: Phase;
  waitingFor: Seat[];
  players: PublicPlayer[];
  variants: Record<string, string>;
  occupied: Record<string, Seat[]>;
  closed: string[];
  prize: string;
  market: string[];
  manualCard: string | null;
  lastBattle: BattleReport | null;
  winner: Seat | null;
  log: GameEvent[];
}

export interface PlayerView extends PublicView {
  seat: Seat;
  own: OwnCards;
  canUndo: boolean;
}

/**
 * The game as anyone at the table may see it, with no hidden cards. Players and the host's window both start from this.
 * Fields are listed one by one on purpose: anything new in GameState stays hidden until it is added here.
 */
export function publicView(state: GameState): PublicView {
  return {
    packId: state.packId,
    round: state.round,
    firstSeat: state.firstSeat,
    turn: state.turn,
    phase: state.phase,
    waitingFor: waitingFor(state),
    players: state.players.map((p) => ({
      stores: p.stores,
      standing: p.standing,
      captains: p.captains,
      battle: p.battle,
      done: p.done,
      counts: { hand: p.hand.length, deck: p.deck.length, tricks: p.tricks.length },
    })),
    variants: state.variants,
    occupied: state.occupied,
    closed: state.closed,
    prize: state.prize,
    market: state.market,
    manualCard: state.manualCard,
    lastBattle: state.lastBattle,
    winner: state.winner,
    log: state.log,
  };
}

/** One player's hidden cards. Only for that player, or a host who asked to see them. */
export function ownCards(state: GameState, seat: Seat): OwnCards {
  const me = state.players[seat];
  if (!me) throw new Error(`No player at seat ${seat}`);
  return {
    hand: me.hand,
    deck: [...me.deck].sort(),
    discard: [...me.discard, ...me.played],
    tricks: me.tricks,
    trickOrder: me.trickOrder,
  };
}

/** The game as one player may see it. This is the only form of the game that a player's screen gets. */
export function viewFor(state: GameState, seat: Seat): PlayerView {
  return {
    ...publicView(state),
    seat,
    own: ownCards(state, seat),
    canUndo: waitingFor(state).includes(seat) && state.checkpoints.length > 0,
  };
}

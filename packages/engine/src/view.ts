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

export interface PlayerView {
  packId: string;
  seat: Seat;
  round: number;
  firstSeat: Seat;
  turn: Seat;
  phase: Phase;
  waitingFor: Seat[];
  players: PublicPlayer[];
  own: OwnCards;
  variants: Record<string, string>;
  occupied: Record<string, Seat[]>;
  closed: string[];
  prize: string;
  market: string[];
  manualCard: string | null;
  lastBattle: BattleReport | null;
  winner: Seat | null;
  log: GameEvent[];
  canUndo: boolean;
}

/**
 * The game as one player may see it. This is the only form of the game that leaves the server.
 * Fields are listed one by one on purpose: anything new in GameState stays hidden until it is added here.
 */
export function viewFor(state: GameState, seat: Seat): PlayerView {
  const me = state.players[seat];
  if (!me) throw new Error(`No player at seat ${seat}`);
  const waiting = waitingFor(state);
  return {
    packId: state.packId,
    seat,
    round: state.round,
    firstSeat: state.firstSeat,
    turn: state.turn,
    phase: state.phase,
    waitingFor: waiting,
    players: state.players.map((p) => ({
      stores: p.stores,
      standing: p.standing,
      captains: p.captains,
      battle: p.battle,
      done: p.done,
      counts: { hand: p.hand.length, deck: p.deck.length, tricks: p.tricks.length },
    })),
    own: {
      hand: me.hand,
      deck: [...me.deck].sort(),
      discard: [...me.discard, ...me.played],
      tricks: me.tricks,
      trickOrder: me.trickOrder,
    },
    variants: state.variants,
    occupied: state.occupied,
    closed: state.closed,
    prize: state.prize,
    market: state.market,
    manualCard: state.manualCard,
    lastBattle: state.lastBattle,
    winner: state.winner,
    log: state.log,
    canUndo: waiting.includes(seat) && state.checkpoints.length > 0,
  };
}

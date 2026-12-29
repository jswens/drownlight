import type { Amounts } from './pack.ts';

/** A player's position at the table, from 0. */
export type Seat = number;

/** What to do with trick cards if the battle runs while the player is away. */
export type TrickOrder = 'win' | 'ask' | 'never';

export interface BattlePieces {
  crew: number;
  beast: number;
  cannon: number;
  /** Strength added by trick cards. */
  trick: number;
}

export interface PlayerState {
  stores: Amounts;
  standing: Amounts;
  captains: number;
  hand: string[];
  deck: string[];
  discard: string[];
  played: string[];
  tricks: string[];
  battle: BattlePieces;
  trickOrder: TrickOrder;
  /** Finished for this round. */
  done: boolean;
}

/**
 * place:  the player on turn sends a captain or raises sails
 * placed: the captain is down; the player may undo, adjust or end the turn
 * tricks: everyone has finished; players who asked to be asked decide on tricks
 * over:   someone has won
 */
export type Phase = 'place' | 'placed' | 'tricks' | 'over';

export interface BattleRow {
  seat: Seat;
  battle: BattlePieces;
  strength: number;
  won: Amounts | null;
  multiplied: boolean;
}

export interface BattleReport {
  round: number;
  prize: string;
  rows: BattleRow[];
}

export interface Adjustment {
  seat: Seat;
  /** A resource id, or `battle` for crew at the battle. */
  key: string;
  from: number;
  to: number;
}

/** What happened, in public terms. Never put hidden information in an event. */
export type GameEvent = { id: number; round: number } & (
  | { type: 'roundStarted'; prize: string; closed: string[] }
  | { type: 'placed'; seat: Seat; space: string; card: string; crew: number; beast: number }
  | { type: 'standingReward'; seat: Seat; faction: string; gained: Amounts }
  | { type: 'finished'; seat: Seat; bought: string[] }
  | { type: 'trickPlayed'; seat: Seat; trick: string; strength: number }
  | { type: 'prizeWon'; seat: Seat; place: number; prize: string; gained: Amounts }
  | { type: 'adjusted'; seat: Seat; changes: Adjustment[]; card: string | null }
  | { type: 'variantChanged'; seat: Seat; variant: string; option: string }
  | { type: 'gameWon'; seat: Seat }
);

/** The full game, hidden information included. Plain JSON, so it can be stored and copied as is. */
export interface GameState {
  packId: string;
  round: number;
  firstSeat: Seat;
  turn: Seat;
  phase: Phase;
  players: PlayerState[];
  /** Chosen option per variant. */
  variants: Record<string, string>;
  /** Captains per space, in the order they arrived. */
  occupied: Record<string, Seat[]>;
  closed: string[];
  prize: string;
  prizeDeck: string[];
  market: string[];
  marketDeck: string[];
  /** Seats still to answer in the `tricks` phase. */
  trickQueue: Seat[];
  /** A manual card played this turn, so a hand adjustment can name it. */
  manualCard: string | null;
  lastBattle: BattleReport | null;
  winner: Seat | null;
  log: GameEvent[];
  /** Random number generator state. Keeping it here makes every game replayable. */
  rng: number;
  /** Earlier states in this turn that the player may still go back to. */
  checkpoints: Omit<GameState, 'checkpoints'>[];
}

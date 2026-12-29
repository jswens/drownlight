import type { GamePack, GameSetup, GameState, LoggedMove, Move, Seat } from '@drownlight/engine';
import type { PlayerKind } from '@drownlight/protocol';

export interface StoredSeat {
  name: string;
  kind: PlayerKind;
  /** Hash of the player's private link. Null for bots. */
  tokenHash: string | null;
}

export interface StoredGame {
  id: string;
  theme: string;
  /** The rules as they were when the game began. Editing the pack later never changes a game in progress. */
  pack: GamePack;
  setup: GameSetup;
  seats: StoredSeat[];
  /** The current game. It can always be rebuilt from the pack, the setup and the moves. */
  state: GameState;
  /** Number of moves made. */
  seq: number;
}

export interface MoveRecord extends LoggedMove {
  seq: number;
  at: string;
}

/** Where games are kept. To use another database, write another class with these methods. */
export interface GameStore {
  create(game: StoredGame): void;
  get(id: string): StoredGame | null;
  /** Adds one move and saves the state after it, together or not at all. Fails if `seq` isn't the next number. */
  append(id: string, seq: number, seat: Seat, move: Move, state: GameState): void;
  moves(id: string): MoveRecord[];
  close(): void;
}

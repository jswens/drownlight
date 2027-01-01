import type { GamePack, GameSetup, GameState, LoggedMove } from '@drownlight/engine';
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

/** A game in the host's list. */
export interface ListedGame extends Pick<StoredGame, 'id' | 'theme' | 'seats' | 'state' | 'seq'> {
  createdAt: string;
  updatedAt: string;
}

/** Where a page of the list ended. */
export type ListPosition = Pick<ListedGame, 'id' | 'updatedAt'>;

/** Moves made in answer to one request: a person's, then any by bots. */
export type NewMove = LoggedMove;

/** Where games are kept. To use another database, write another class with these methods. */
export interface GameStore {
  /** Saves a new game with the moves bots made before anyone else, together or not at all. */
  create(game: StoredGame, moves: readonly NewMove[]): Promise<void>;
  get(id: string): Promise<(StoredGame & ListedGame) | null>;
  /** Games with the latest move first, starting after `after`. */
  list(limit: number, after?: ListPosition): Promise<ListedGame[]>;
  /**
   * Adds moves after move number `after` and saves the state they lead to, together or not at all.
   * Returns false, and saves nothing, if someone else has moved since `after`.
   */
  append(id: string, after: number, moves: readonly NewMove[], state: GameState): Promise<boolean>;
  moves(id: string): Promise<MoveRecord[]>;
  close(): Promise<void>;
}

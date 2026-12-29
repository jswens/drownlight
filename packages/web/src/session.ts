import type { GamePack, Move } from '@drownlight/engine';
import type { GameInfo, GameSnapshot } from '@drownlight/protocol';

/**
 * A game the player is sitting at. The screens only know this interface, so they work the same
 * whether the game runs on the server (`online/remote-session.ts`) or on the device (`local/local-session.ts`).
 */
export interface GameSession {
  readonly game: GameInfo;
  readonly pack: GamePack;
  getSnapshot(): GameSnapshot;
  subscribe(listener: () => void): () => void;
  /** Rejects with a message for the player if the move isn't accepted. */
  submit(move: Move): Promise<void>;
  /** Starts over, for games that belong to this device only. */
  restart?(): void;
}

/** A small subscribable value, for sessions and theme stores to build on. */
export class Observable<T> {
  #value: T;
  readonly #listeners = new Set<() => void>();
  constructor(value: T) {
    this.#value = value;
  }
  get = (): T => this.#value;
  set = (value: T): void => {
    this.#value = value;
    for (const listener of this.#listeners) listener();
  };
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}

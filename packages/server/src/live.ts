/** Tells open screens that a game has changed. Only the move number is sent; each screen then asks for its own view. */
export class LiveUpdates {
  readonly #listeners = new Map<string, Set<(seq: number) => void>>();

  subscribe(gameId: string, listener: (seq: number) => void): () => void {
    const set = this.#listeners.get(gameId) ?? new Set();
    this.#listeners.set(gameId, set.add(listener));
    return () => {
      set.delete(listener);
      if (!set.size) this.#listeners.delete(gameId);
    };
  }

  publish(gameId: string, seq: number): void {
    for (const listener of this.#listeners.get(gameId) ?? []) listener(seq);
  }
}

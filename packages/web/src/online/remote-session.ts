import type { GameSnapshot } from '@drownlight/protocol';
import { Observable, type GameSession } from '../session.ts';
import { api, RequestFailed } from './api.ts';
import { followMoves } from './live.ts';

export interface RemoteSession extends GameSession {
  close(): void;
}

/** A game on the server. The server decides everything; this only sends moves and keeps the screen up to date. */
export async function openRemoteSession(id: string, token: string): Promise<RemoteSession> {
  const { game, pack, live, ...first } = await api.openGame(id, token);
  const current = new Observable<GameSnapshot>(first);
  const stop = new AbortController();

  const accept = (snapshot: GameSnapshot) => {
    if (snapshot.seq > current.get().seq) current.set(snapshot);
  };
  const refresh = async () => accept(await api.view(id, token));
  followMoves(live, id, token, stop.signal, (seq) => {
    if (seq === null || seq > current.get().seq) void refresh().catch(() => {});
  });

  return {
    game,
    pack,
    getSnapshot: current.get,
    subscribe: current.subscribe,
    async submit(move) {
      try {
        accept(await api.move(id, token, { seq: current.get().seq, move }));
      } catch (error) {
        if (error instanceof RequestFailed && error.code === 'outOfDate') await refresh();
        throw error;
      }
    },
    close() {
      stop.abort();
    },
  };
}

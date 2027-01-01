import type { GameSnapshot } from '@drownlight/protocol';
import { Observable, type GameSession } from '../session.ts';
import { api, RequestFailed } from './api.ts';

const RETRY_MS = 3000;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Reads the live channel and reports each move number it carries. Ends when the connection does. */
async function listen(id: string, token: string, signal: AbortSignal, onSeq: (seq: number) => void): Promise<void> {
  const { body } = await api.live(id, token, signal);
  const reader = body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const messages = buffer.split('\n\n');
    buffer = messages.pop() ?? '';
    for (const message of messages) {
      const seq = /^event: seq$/m.test(message) ? /^data: (\d+)$/m.exec(message)?.[1] : undefined;
      if (seq !== undefined) onSeq(Number(seq));
    }
  }
}

export interface RemoteSession extends GameSession {
  close(): void;
}

/** A game on the server. The server decides everything; this only sends moves and keeps the screen up to date. */
export async function openRemoteSession(id: string, token: string): Promise<RemoteSession> {
  const { game, pack, live, ...first } = await api.openGame(id, token);
  const listenToMoves = live === 'firestore' ? (await import('./firestore-live.ts')).listen : listen;
  const current = new Observable<GameSnapshot>(first);
  const stop = new AbortController();

  const accept = (snapshot: GameSnapshot) => {
    if (snapshot.seq > current.get().seq) current.set(snapshot);
  };
  const refresh = async () => accept(await api.view(id, token));
  const keepListening = async () => {
    while (!stop.signal.aborted) {
      await listenToMoves(id, token, stop.signal, (seq) => {
        if (seq > current.get().seq) void refresh().catch(() => {});
      }).catch(() => {});
      if (!stop.signal.aborted) await wait(RETRY_MS);
    }
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') void refresh().catch(() => {});
  };
  void keepListening();
  document.addEventListener('visibilitychange', onVisible);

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
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}

import type { GameOpened } from '@drownlight/protocol';
import { api } from './api.ts';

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

/**
 * Reports each new move number until `signal` stops it, reconnecting when needed.
 * Reports null when the page comes back into view, because a phone may have missed something meanwhile.
 */
export function followMoves(
  live: GameOpened['live'],
  id: string,
  token: string,
  signal: AbortSignal,
  onSeq: (seq: number | null) => void,
): void {
  const keepListening = async () => {
    while (!signal.aborted) {
      try {
        const connect = live === 'firestore' ? (await import('./firestore-live.ts')).listen : listen;
        await connect(id, token, signal, onSeq);
      } catch {
        // Tried again below.
      }
      if (!signal.aborted) await wait(RETRY_MS);
    }
  };
  void keepListening();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && onSeq(null), {
    signal,
  });
}

import { deleteApp, initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectFirestoreEmulator, doc, getFirestore, onSnapshot } from 'firebase/firestore';

/** Firebase Hosting serves this project's settings here, so none are kept in the code. */
const SETTINGS = '/__/firebase/init.json';

/**
 * Watches `live/<game>`, which holds only the move number. Loaded only when the game runs on Firebase.
 * Ends when `signal` says so or the connection is refused, like the server's own stream.
 */
export async function listen(id: string, _token: string, signal: AbortSignal, onSeq: (seq: number) => void) {
  const settings = (await (await fetch(SETTINGS, { signal })).json()) as FirebaseOptions;
  const app = initializeApp(settings, `live-${id}-${Date.now()}`);
  try {
    const db = getFirestore(app);
    // Names that start with "demo-" are kept by Firebase for projects that only exist in its emulator.
    if (settings.projectId?.startsWith('demo-')) connectFirestoreEmulator(db, location.hostname, 8080);
    await new Promise<void>((done, fail) => {
      const stop = onSnapshot(
        doc(db, 'live', id),
        (record) => {
          const seq: unknown = record.get('seq');
          if (typeof seq === 'number') onSeq(seq);
        },
        fail,
      );
      signal.addEventListener('abort', () => (stop(), done()), { once: true });
      if (signal.aborted) (stop(), done());
    });
  } finally {
    await deleteApp(app);
  }
}

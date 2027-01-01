import type { Firestore } from 'firebase-admin/firestore';
import type { Storage } from 'firebase-admin/storage';
import type { Hono } from 'hono';
import { join } from 'node:path';
import { GameService } from '../games/service.ts';
import { createApp } from '../http/app.ts';
import type { Channel } from '../notify/channels.ts';
import { TurnAlerts } from '../notify/turn-alerts.ts';
import { PackService } from '../packs/service.ts';
import { ThemeService } from '../themes/service.ts';
import { FirestoreGameStore } from './game-store.ts';
import { FirestorePackEdits } from './pack-edits.ts';
import { FirebaseThemeEdits } from './theme-edits.ts';

export interface FirebaseAppOptions {
  db: Firestore;
  bucket: ReturnType<Storage['bucket']>;
  /** Packs and themes as they were deployed. Read only. */
  contentDir: string;
  hostKey: string;
  publicUrl: string;
  channels: Channel[];
}

/** Puts the parts together for Firebase, where nothing in memory or on disk outlasts a request. */
export function createFirebaseApp({ db, bucket, contentDir, hostKey, publicUrl, channels }: FirebaseAppOptions): Hono {
  const themes = new ThemeService(contentDir, new FirebaseThemeEdits(db, bucket));
  const packs = new PackService(contentDir, new FirestorePackEdits(db));
  const alerts = new TurnAlerts({
    channels,
    publicUrl,
    loadTheme: (id) => themes.load(id),
    log: console.warn,
    isNews: (gameId, turn) =>
      db.runTransaction(async (tx) => {
        const last = db.collection('alerts').doc(gameId);
        if ((await tx.get(last)).get('turn') === turn) return false;
        tx.set(last, { turn });
        return true;
      }),
  });
  const games = new GameService({
    store: new FirestoreGameStore(db),
    loadPack: (id) => packs.load(id),
    // Waited for, because the function is paused once it has answered. A failed alert must not fail the move.
    onChange: (game) => alerts.gameChanged(game).catch(console.error),
  });
  return createApp({
    games,
    themes,
    packs,
    live: null,
    contentDir,
    hostKey,
    // Firebase Hosting serves the web app, so there is nothing here.
    webDir: join(contentDir, 'no-web-app'),
  });
}

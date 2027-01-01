import { OVERRIDES_FILE, PACK_EDITS } from '@drownlight/content';
import { serve, type ServerType } from '@hono/node-server';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { createFirebaseApp } from '../src/firebase/app.ts';
import { HOST, PUBLIC_URL, testServer } from './suite.ts';

/** Firestore and Cloud Storage, in Firebase's emulator. Run with `npm run test:firebase`. */
const { FIRESTORE_EMULATOR_HOST: firestore, FIREBASE_STORAGE_EMULATOR_HOST: storage } = process.env;
if (!firestore || !storage) throw new Error('Run this with: npm run test:firebase');

const PROJECT = 'demo-drownlight';
const BUCKET = `${PROJECT}.firebasestorage.app`;
const connect = (name: string) => initializeApp({ projectId: PROJECT, storageBucket: BUCKET }, name);
/** For looking at what was stored, apart from the server. */
const inspector = connect('inspector');
let starts = 0;

testServer({
  live: 'firestore',
  async start(channels) {
    // A new connection each time, so nothing can be carried over a restart in memory.
    const firebase = connect(`server-${++starts}`);
    const app = createFirebaseApp({
      db: getFirestore(firebase),
      bucket: getStorage(firebase).bucket(),
      contentDir: join(import.meta.dirname, '../../../content'),
      hostKey: HOST,
      publicUrl: PUBLIC_URL,
      channels,
    });
    const { server, port } = await new Promise<{ server: ServerType; port: number }>((ready) => {
      const s: ServerType = serve({ fetch: app.fetch, port: 0 }, ({ port }) => ready({ server: s, port }));
    });
    return {
      port,
      async close() {
        if ('closeAllConnections' in server) server.closeAllConnections();
        await new Promise((done) => server.close(done));
        await deleteApp(firebase);
      },
    };
  },
  async overrides() {
    const theme = await getFirestore(inspector).doc('themes/drownlight').get();
    return OVERRIDES_FILE.parse(JSON.parse(theme.get('overrides')));
  },
  async packEdits() {
    const pack = await getFirestore(inspector).doc('packs/drownlight').get();
    return PACK_EDITS.parse(JSON.parse(pack.get('edits')));
  },
  async breakPackEdits(edits) {
    await getFirestore(inspector)
      .doc('packs/drownlight')
      .set({ edits: JSON.stringify(edits) });
  },
  hasPicture: async (file) => (await getStorage(inspector).bucket().file(`themes/drownlight/${file}`).exists())[0],
  cleanUp: () => deleteApp(inspector),
});

describe('what a browser can reach without the server', () => {
  const records = `http://${firestore}/v1/projects/${PROJECT}/databases/(default)/documents`;
  const files = `http://${storage}/v0/b/${BUCKET}/o`;
  const status = async (url: string, init?: RequestInit) => (await fetch(url, init)).status;

  it('sees only the move number of a game it knows', async () => {
    const db = getFirestore(inspector);
    await db.doc('live/rules-test').set({ seq: 3 });
    await db.doc('games/rules-test').set({ state: 'secret' });
    await db.doc('games/rules-test/moves/1').set({ move: 'secret' });
    assert.equal(await status(`${records}/live/rules-test`), 200);
    for (const path of [
      'live',
      'games',
      'games/rules-test',
      'games/rules-test/moves/1',
      'themes/drownlight',
      'packs/drownlight',
      'alerts/x',
    ])
      assert.equal(await status(`${records}/${path}`), 403, path);
    const write = { method: 'PATCH', body: JSON.stringify({ fields: { seq: { integerValue: '9' } } }) };
    assert.equal(await status(`${records}/live/rules-test`, write), 403);
  });

  it('can neither list nor add pictures', async () => {
    assert.equal(await status(files), 403);
    const upload = { method: 'POST', headers: { 'content-type': 'image/png' }, body: 'x' };
    assert.equal(await status(`${files}?name=${encodeURIComponent('themes/drownlight/uploads/x.png')}`, upload), 403);
  });
});

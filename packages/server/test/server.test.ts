import { loadOverrides, loadPackEdits } from '@drownlight/content/node';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../src/server.ts';
import { HOST, PUBLIC_URL, testServer } from './suite.ts';

/** One computer with a disk: SQLite and files. */
const dir = mkdtempSync(join(tmpdir(), 'drownlight-'));
const contentDir = join(dir, 'content');
cpSync(join(import.meta.dirname, '../../../content'), contentDir, { recursive: true });
for (const file of ['themes/drownlight/overrides.json', 'packs/drownlight/edits.json'])
  rmSync(join(contentDir, file), { force: true });

testServer({
  live: 'stream',
  start: (channels) =>
    startServer(
      {
        port: 0,
        publicUrl: PUBLIC_URL,
        contentDir,
        dataDir: dir,
        webDir: join(dir, 'web'),
        hostKey: HOST,
        telegram: null,
        slackWebhook: null,
      },
      channels,
    ),
  overrides: async () => loadOverrides(contentDir, 'drownlight'),
  packEdits: async () => loadPackEdits(contentDir, 'drownlight'),
  async breakPackEdits(edits) {
    writeFileSync(join(contentDir, 'packs/drownlight/edits.json'), JSON.stringify(edits));
  },
  hasPicture: async (file) => existsSync(join(contentDir, 'themes/drownlight', file)),
  cleanUp: () => rmSync(dir, { recursive: true, force: true }),
});

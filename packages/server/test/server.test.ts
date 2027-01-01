import { loadOverrides } from '@drownlight/content/node';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../src/server.ts';
import { HOST, PUBLIC_URL, testServer } from './suite.ts';

/** One computer with a disk: SQLite and files. */
const dir = mkdtempSync(join(tmpdir(), 'drownlight-'));
const contentDir = join(dir, 'content');
cpSync(join(import.meta.dirname, '../../../content'), contentDir, { recursive: true });
rmSync(join(contentDir, 'themes/drownlight/overrides.json'), { force: true });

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
  hasPicture: async (file) => existsSync(join(contentDir, 'themes/drownlight', file)),
  cleanUp: () => rmSync(dir, { recursive: true, force: true }),
});

import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface Config {
  port: number;
  /** Where players reach the server, used for links in turn alerts. */
  publicUrl: string;
  /** Packs and themes. Can live outside the project. */
  contentDir: string;
  /** The database and the host key. Back this folder up. */
  dataDir: string;
  /** The built web app. */
  webDir: string;
  /** Needed to create games and change themes. */
  hostKey: string;
  telegram: { token: string; chatId: string } | null;
  slackWebhook: string | null;
}

const root = join(import.meta.dirname, '../../..');

/** Uses HOST_KEY if set. Otherwise makes a key on the first run and keeps it in the data folder. */
function loadHostKey(dataDir: string, fromEnv: string | undefined): string {
  if (fromEnv) return fromEnv;
  const path = join(dataDir, 'host-key.txt');
  if (!existsSync(path)) writeFileSync(path, randomBytes(12).toString('base64url'), { mode: 0o600 });
  return readFileSync(path, 'utf8').trim();
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const port = Number(env.PORT ?? 3000);
  const dataDir = resolve(env.DATA_DIR ?? join(root, 'data'));
  mkdirSync(dataDir, { recursive: true });
  return {
    port,
    publicUrl: (env.PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/$/, ''),
    contentDir: resolve(env.CONTENT_DIR ?? join(root, 'content')),
    dataDir,
    webDir: resolve(env.WEB_DIR ?? join(root, 'packages/web/dist')),
    hostKey: loadHostKey(dataDir, env.HOST_KEY),
    telegram:
      env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
        ? { token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID }
        : null,
    slackWebhook: env.SLACK_WEBHOOK_URL || null,
  };
}

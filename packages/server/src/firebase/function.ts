import { getRequestListener } from '@hono/node-server';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { join } from 'node:path';
import { channelsFrom } from '../notify/channels.ts';
import { createFirebaseApp } from './app.ts';

const hostKey = defineSecret('HOST_KEY');
let listener: ReturnType<typeof getRequestListener> | undefined;

/** Made on the first request, because the secret can't be read before then. */
function start(): ReturnType<typeof getRequestListener> {
  initializeApp();
  const { env } = process;
  const app = createFirebaseApp({
    db: getFirestore(),
    bucket: getStorage().bucket(),
    contentDir: join(import.meta.dirname, 'content'),
    hostKey: hostKey.value().trim(),
    publicUrl: (env.PUBLIC_URL || `https://${env.GCLOUD_PROJECT}.web.app`).replace(/\/$/, ''),
    channels: channelsFrom({
      telegram:
        env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
          ? { token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID }
          : null,
      slackWebhook: env.SLACK_WEBHOOK_URL || null,
    }),
  });
  return getRequestListener(app.fetch);
}

/** The game server as one Cloud Function. `maxInstances` keeps a flood of requests from running up a bill. */
export const app = onRequest(
  {
    region: 'us-central1',
    memory: '512MiB',
    concurrency: 80,
    maxInstances: 2,
    timeoutSeconds: 60,
    invoker: 'public',
    secrets: [hostKey],
  },
  (request, response) => (listener ??= start())(request, response),
);

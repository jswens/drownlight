import { CREATE_GAME, SUBMIT_MOVE, type ApiError, type ServerInfo } from '@drownlight/protocol';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { streamSSE } from 'hono/streaming';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { z } from 'zod';
import { AppError, STATUS } from '../errors.ts';
import type { GameService } from '../games/service.ts';
import type { LiveUpdates } from '../live.ts';
import type { ThemeService } from '../themes/service.ts';
import { sendFile } from './static-files.ts';

const PING_MS = 25_000;
const MAX_PICTURE = 8 * 1024 * 1024;

export interface AppOptions {
  games: GameService;
  themes: ThemeService;
  live: LiveUpdates;
  hostKey: string;
  contentDir: string;
  webDir: string;
  info(): ServerInfo;
  logError?(error: unknown): void;
}

const tokenOf = (c: Context): string => /^Bearer (.+)$/.exec(c.req.header('authorization') ?? '')?.[1] ?? '';

async function readBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  const result = schema.safeParse(await c.req.json().catch(() => undefined));
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new AppError('badRequest', `${issue?.path.join('.') || 'request'}: ${issue?.message ?? 'not valid'}`);
}

/** The web API. Routes only translate between HTTP and the services; the decisions are made there. */
export function createApp({
  games,
  themes,
  live,
  hostKey,
  contentDir,
  webDir,
  info,
  logError = console.error,
}: AppOptions): Hono {
  const app = new Hono();
  const digest = (s: string) => createHash('sha256').update(s).digest();
  const requireHost = (c: Context) => {
    if (!timingSafeEqual(digest(tokenOf(c)), digest(hostKey)))
      throw new AppError('unauthorized', 'That host key is not right.');
  };

  app.use(secureHeaders({ referrerPolicy: 'no-referrer' }));
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_PICTURE,
      onError: () => {
        throw new AppError('tooLarge', 'That is too big. Pictures can be up to 8 MB.');
      },
    }),
  );
  app.onError((error, c) => {
    const known = error instanceof AppError ? error : new AppError('internal', 'Something went wrong on the server.');
    if (known.code === 'internal') logError(error);
    return c.json<ApiError>({ error: { code: known.code, message: known.message } }, STATUS[known.code]);
  });

  app.get('/api/info', (c) => c.json(info()));

  app.post('/api/games', async (c) => {
    requireHost(c);
    return c.json(games.create(await readBody(c, CREATE_GAME)), 201);
  });
  app.get('/api/games/:id', (c) => c.json(games.open(c.req.param('id'), tokenOf(c))));
  app.get('/api/games/:id/view', (c) => c.json(games.snapshot(c.req.param('id'), tokenOf(c))));
  app.post('/api/games/:id/moves', async (c) => {
    const { seq, move } = await readBody(c, SUBMIT_MOVE);
    return c.json(games.submit(c.req.param('id'), tokenOf(c), seq, move));
  });
  app.get('/api/games/:id/history', (c) => {
    requireHost(c);
    return c.json(games.history(c.req.param('id')));
  });
  app.get('/api/games/:id/live', (c) => {
    const id = c.req.param('id');
    const seq = games.check(id, tokenOf(c));
    c.header('x-accel-buffering', 'no');
    return streamSSE(c, async (stream) => {
      const send = (n: number) => void stream.writeSSE({ event: 'seq', data: String(n) });
      const stop = live.subscribe(id, send);
      stream.onAbort(stop);
      send(seq);
      while (!stream.aborted) {
        await stream.sleep(PING_MS);
        await stream.writeSSE({ event: 'ping', data: '' });
      }
    });
  });

  app.put('/api/themes/:id/items/:key', async (c) => {
    requireHost(c);
    return c.json(themes.setOverride(c.req.param('id'), c.req.param('key'), await c.req.json().catch(() => null)));
  });
  app.post('/api/themes/:id/pictures', async (c) => {
    requireHost(c);
    return c.json({ file: themes.addPicture(c.req.param('id'), new Uint8Array(await c.req.arrayBuffer())) }, 201);
  });
  app.all('/api/*', () => {
    throw new AppError('notFound', 'There is no such address.');
  });

  app.get(
    '/content/themes/*',
    (c) =>
      sendFile(c, `${contentDir}/themes`, decodeURIComponent(c.req.path.slice('/content/themes/'.length))) ??
      c.notFound(),
  );
  app.get('*', (c) => {
    const path = decodeURIComponent(c.req.path);
    const hashed = path.startsWith('/assets/');
    return (
      sendFile(c, webDir, path, hashed ? 'public, max-age=31536000, immutable' : 'no-cache') ??
      (hashed ? c.notFound() : sendFile(c, webDir, 'index.html')) ??
      c.text('The web app has not been built yet. Run: npm run build', 503)
    );
  });
  return app;
}

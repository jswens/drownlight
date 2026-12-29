import type { Context } from 'hono';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
};

/** Sends a file from `root`, or null if there is none. Paths that lead outside `root` are treated as missing. */
export function sendFile(c: Context, root: string, path: string, cache = 'no-cache'): Response | null {
  const base = resolve(root);
  const file = resolve(base, `.${sep}${path}`);
  const type = TYPES[extname(file).toLowerCase()];
  if (!type || !file.startsWith(base + sep)) return null;
  const info = statSync(file, { throwIfNoEntry: false });
  if (!info?.isFile()) return null;
  const etag = `"${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}"`;
  const headers = { 'content-type': type, 'cache-control': cache, etag };
  if (c.req.header('if-none-match') === etag) return new Response(null, { status: 304, headers });
  return new Response(Readable.toWeb(createReadStream(file)) as unknown as ReadableStream, {
    headers: { ...headers, 'content-length': String(info.size) },
  });
}

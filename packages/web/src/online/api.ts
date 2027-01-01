import type { ThemeOverride, ThemeOverrides } from '@drownlight/content';
import type {
  ApiError,
  ApiErrorCode,
  CreateGame,
  GameCreated,
  GameList,
  GameOpened,
  GameSnapshot,
  GameWatched,
  HiddenCards,
  ServerInfo,
  SubmitMove,
} from '@drownlight/protocol';

/** A request the server refused. `message` is meant for the player. */
export class RequestFailed extends Error {
  readonly code: ApiErrorCode | 'offline';
  constructor(code: ApiErrorCode | 'offline', message: string) {
    super(message);
    this.name = 'RequestFailed';
    this.code = code;
  }
}

async function request(
  method: string,
  path: string,
  token: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  const isBlob = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(token && { authorization: `Bearer ${token}` }),
        ...(body && !isBlob ? { 'content-type': 'application/json' } : {}),
      },
      ...(body === undefined ? {} : { body: isBlob ? body : JSON.stringify(body) }),
      ...(signal && { signal }),
    });
  } catch {
    throw new RequestFailed('offline', 'Can’t reach the server. Check your connection and try again.');
  }
  if (response.ok) return response;
  const { error } = (await response
    .json()
    .catch(() => ({ error: { code: 'internal', message: 'Something went wrong on the server.' } }))) as ApiError;
  throw new RequestFailed(error.code, error.message);
}

const json = async <T>(response: Promise<Response>): Promise<T> => (await response).json() as Promise<T>;
const e = encodeURIComponent;

export const api = {
  info: () => json<ServerInfo>(request('GET', '/info', '')),
  createGame: (hostKey: string, game: CreateGame) => json<GameCreated>(request('POST', '/games', hostKey, game)),
  listGames: (hostKey: string, after: string | null) =>
    json<GameList>(request('GET', `/games${after ? `?after=${e(after)}` : ''}`, hostKey)),
  watchGame: (hostKey: string, id: string) => json<GameWatched>(request('GET', `/games/${e(id)}/watch`, hostKey)),
  hiddenCards: (hostKey: string, id: string) => json<HiddenCards>(request('GET', `/games/${e(id)}/hidden`, hostKey)),
  backup: (hostKey: string, id: string) => json<unknown>(request('GET', `/games/${e(id)}/backup`, hostKey)),
  openGame: (id: string, token: string) => json<GameOpened>(request('GET', `/games/${e(id)}`, token)),
  view: (id: string, token: string) => json<GameSnapshot>(request('GET', `/games/${e(id)}/view`, token)),
  move: (id: string, token: string, body: SubmitMove) =>
    json<GameSnapshot>(request('POST', `/games/${e(id)}/moves`, token, body)),
  live: (id: string, token: string, signal: AbortSignal) =>
    request('GET', `/games/${e(id)}/live`, token, undefined, signal),
  saveItem: (hostKey: string, theme: string, key: string, change: ThemeOverride) =>
    json<ThemeOverrides>(request('PUT', `/themes/${e(theme)}/items/${e(key)}`, hostKey, change)),
  addPicture: (hostKey: string, theme: string, picture: Blob) =>
    json<{ file: string }>(request('POST', `/themes/${e(theme)}/pictures`, hostKey, picture)),
};

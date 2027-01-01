import { api } from '../api.ts';
import { download } from './download.ts';

/**
 * Collects every game and saves them as one file. Games are fetched one by one, so no single request gets too big.
 * A game played meanwhile moves to the front of the list, so the front is read again until it holds nothing new.
 */
export async function downloadBackup(hostKey: string, onProgress: (done: number) => void): Promise<number> {
  const games = new Map<string, unknown>();
  for (let found = true; found;) {
    found = false;
    let after: string | null = null;
    do {
      const page = await api.listGames(hostKey, after);
      const fresh = page.games.filter((g) => !games.has(g.id));
      for (const { id } of fresh) {
        onProgress(games.size + 1);
        games.set(id, await api.backup(hostKey, id));
        found = true;
      }
      after = fresh.length ? page.next : null;
    } while (after);
  }
  const savedAt = new Date().toISOString();
  download(`drownlight-games-${savedAt.slice(0, 10)}.json`, JSON.stringify({ savedAt, games: [...games.values()] }));
  return games.size;
}

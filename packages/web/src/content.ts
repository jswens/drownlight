import {
  OVERRIDES_FILE,
  PACK_FILES,
  parsePack,
  Theme,
  THEME_FILE,
  type PackFile,
  type ThemeOverrides,
} from '@drownlight/content';
import type { GamePack } from '@drownlight/engine';

/** Loads content over HTTP. The folder looks the same on the server and in the demo build. */
const base = import.meta.env.MODE === 'demo' ? './content' : '/content';

async function getJson(path: string): Promise<unknown> {
  const response = await fetch(`${base}/${path}`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path} could not be loaded (${response.status})`);
  return response.json();
}

export async function fetchPack(id: string): Promise<GamePack> {
  const files = await Promise.all(
    PACK_FILES.map(async (name) => [name, await getJson(`packs/${id}/${name}.json`)] as const),
  );
  return parsePack(Object.fromEntries(files) as Record<PackFile, unknown>);
}

/** Pictures the player has just chosen, or that are stored elsewhere, are already full addresses. */
const isAddress = (file: string) => /^(blob:|https:|\/)/.test(file);

export async function fetchTheme(id: string, overrides: ThemeOverrides = {}): Promise<Theme> {
  const { items } = THEME_FILE.parse(await getJson(`themes/${id}/theme.json`));
  return new Theme(items, overrides, (file) => (isAddress(file) ? file : `${base}/themes/${id}/${file}`));
}

export async function fetchOverrides(id: string): Promise<ThemeOverrides> {
  const response = await fetch(`${base}/themes/${id}/overrides.json`, { cache: 'no-cache' });
  return response.ok ? OVERRIDES_FILE.parse(await response.json()) : {};
}

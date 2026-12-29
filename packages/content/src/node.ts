import type { GamePack } from '@drownlight/engine';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentError, PACK_FILES, parsePack, type PackFile } from './pack-schema.ts';
import { missingKeys, OVERRIDES_FILE, THEME_FILE, type ThemeItems, type ThemeOverrides } from './theme-schema.ts';

/** Reads packs and themes from a content folder on disk. */

const readJson = (path: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new ContentError(path, [(error as Error).message]);
  }
};

const folders = (path: string): string[] =>
  existsSync(path) ? readdirSync(path, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];

export const listPacks = (contentDir: string): string[] => folders(join(contentDir, 'packs'));
export const listThemes = (contentDir: string): string[] => folders(join(contentDir, 'themes'));

export function loadPack(contentDir: string, id: string): GamePack {
  const files = Object.fromEntries(PACK_FILES.map((name) => [name, readJson(join(contentDir, 'packs', id, `${name}.json`))]));
  return parsePack(files as Record<PackFile, unknown>);
}

export function loadOverrides(contentDir: string, id: string): ThemeOverrides {
  const path = join(contentDir, 'themes', id, 'overrides.json');
  return existsSync(path) ? OVERRIDES_FILE.parse(readJson(path)) : {};
}

export function loadThemeItems(contentDir: string, id: string): ThemeItems {
  const path = join(contentDir, 'themes', id, 'theme.json');
  const result = THEME_FILE.safeParse(readJson(path));
  if (!result.success) throw new ContentError(path, result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  return result.data.items;
}

/** Everything wrong with a theme for a pack: names that are missing and pictures that aren't there. */
export function checkTheme(contentDir: string, id: string, pack: GamePack): string[] {
  const items = loadThemeItems(contentDir, id);
  const arts = [items, loadOverrides(contentDir, id)].flatMap((set) => Object.entries(set))
    .flatMap(([key, item]) => (item.art ? [[key, typeof item.art === 'string' ? item.art : item.art.file] as const] : []));
  return [
    ...missingKeys(pack, items).map((key) => `${key} has no name in theme.json`),
    ...arts.filter(([, file]) => !existsSync(join(contentDir, 'themes', id, file))).map(([key, file]) => `${key}: ${file} does not exist`),
  ];
}

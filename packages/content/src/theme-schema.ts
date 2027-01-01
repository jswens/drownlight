import { SPECIAL_EFFECTS, type GamePack } from '@drownlight/engine';
import { z } from 'zod';

/** Schemas for `content/themes/<id>/`: `theme.json` is the base, `overrides.json` holds changes made in the app. */

export const THEME_KEY = z.string().regex(/^(word|card|space|prize|trick|resource|faction|table)\.[a-z][a-z0-9-]*$/, 'use kind.id, such as card.bosun');
const artPath = z.string().regex(/^(?!.*\.\.)[\w-]+(\/[\w.-]+)*\.(svg|png|jpe?g|webp|gif)$/i, 'use a picture path inside the theme folder');

/** A picture, optionally moved (x and y, in percent) and zoomed inside its frame. */
export const ART = z.union([
  artPath,
  z.strictObject({ file: artPath, x: z.number().min(0).max(100), y: z.number().min(0).max(100), zoom: z.number().min(1).max(4) }),
]);

const name = z.string().trim().min(1).max(40);
const text = z.string().trim().min(1).max(240);

export const THEME_ITEM = z.strictObject({ name, plural: name.optional(), text: text.optional(), art: ART.optional() });
export const THEME_OVERRIDE = THEME_ITEM.partial();

export const THEME_FILE = z.strictObject({ $schema: z.string().optional(), id: z.string(), items: z.record(THEME_KEY, THEME_ITEM) });
export const OVERRIDES_FILE = z.record(THEME_KEY, THEME_OVERRIDE);

/** New wording for many items at once. Pictures are left alone, and empty text goes back to the original. */
export const THEME_NAMES = z.record(THEME_KEY, z.strictObject({
  name: name.or(z.literal('')), plural: name.or(z.literal('')), text: text.or(z.literal('')),
}).partial());

export type Art = z.output<typeof ART>;
export type ThemeItem = z.output<typeof THEME_ITEM>;
export type ThemeOverride = z.output<typeof THEME_OVERRIDE>;
export type ThemeNames = z.output<typeof THEME_NAMES>;
export type ThemeItems = Record<string, ThemeItem>;
export type ThemeOverrides = Record<string, ThemeOverride>;

export const WORDS = ['title', 'captain', 'harbour', 'wreck', 'sail'] as const;

/** Every name a theme must provide for a pack. */
export function requiredKeys(pack: GamePack): string[] {
  const keys = (kind: string, ids: readonly string[]) => ids.map((id) => `${kind}.${id}`);
  return [
    ...keys('word', WORDS),
    ...keys('card', Object.keys(pack.cards)),
    ...keys('space', Object.keys(pack.spaces)),
    ...keys('prize', Object.keys(pack.prizes)),
    ...keys('trick', Object.keys(pack.tricks)),
    ...keys('resource', [...pack.resources, 'sway', 'cannon', ...SPECIAL_EFFECTS]),
    ...keys('faction', pack.factions.map((f) => f.id)),
    ...keys('table', ['back', 'mat']),
  ];
}

export const missingKeys = (pack: GamePack, items: ThemeItems): string[] => requiredKeys(pack).filter((key) => !items[key]);

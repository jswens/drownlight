import type { GamePack } from '@drownlight/engine';
import { z } from 'zod';
import { FILES, ID, parsePack, type PackFiles } from './pack-schema.ts';

/**
 * Changes to a pack made in the app, kept apart from its files: one new value per card, setting and so on.
 * Everything not listed still comes from the files, so a later version of them isn't hidden by old copies.
 */
const entries = z.record(ID, z.unknown());
export const PACK_EDITS = z.strictObject({
  /** One entry per setting. */
  settings: z.partialRecord(z.enum(Object.keys(FILES.game.shape.settings.shape)), z.unknown()),
  /** The other parts of `game.json`, each replaced as a whole. */
  game: z.partialRecord(z.enum(['players', 'resources', 'factions', 'start', 'variants']), z.unknown()),
  /** New or changed items by id. `null` removes one. */
  cards: entries,
  spaces: entries,
  prizes: entries,
  tricks: entries,
}).partial();
export type PackEdits = z.output<typeof PACK_EDITS>;
export type Section = keyof PackEdits;
export const SECTIONS = Object.keys(PACK_EDITS.shape) as Section[];

type Entries = Record<string, unknown>;
const put = (base: unknown, edits: Entries = {}): Entries =>
  Object.fromEntries(Object.entries({ ...(base as Entries), ...edits }).filter(([, value]) => value !== null));

/** The pack's files with the changes made to them. They still have to be checked with `parsePack`. */
export function withEdits(files: PackFiles, edits: PackEdits): PackFiles {
  const { settings, ...game } = files.game as Entries;
  return {
    game: { ...put(game, edits.game), settings: put(settings, edits.settings) },
    cards: put(files.cards, edits.cards),
    spaces: put(files.spaces, edits.spaces),
    prizes: put(files.prizes, edits.prizes),
    tricks: put(files.tricks, edits.tricks),
  };
}

const sectionOf = (pack: GamePack, section: Section): Entries => {
  if (section !== 'game') return pack[section] as unknown as Entries;
  const { players, resources, factions, start, variants } = pack;
  return { players, resources, factions, start, variants };
};
/** Compared as text, because the order of rewards on a prize matters. */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What turns one pack into another. */
export function comparePacks(from: GamePack, to: GamePack): PackEdits {
  const edits: PackEdits = {};
  for (const section of SECTIONS) {
    const [before, after] = [sectionOf(from, section), sectionOf(to, section)];
    const changed = Object.keys({ ...before, ...after }).filter((id) => !same(before[id], after[id]));
    if (changed.length) edits[section] = Object.fromEntries(changed.map((id) => [id, after[id] ?? null]));
  }
  return edits;
}

/**
 * Adds a change to the ones made before. Throws a `ContentError` if the game would no longer work.
 * Anything that ends up as it was in the files is dropped, so changing something back leaves no trace.
 */
export function changePack(files: PackFiles, edits: PackEdits, change: PackEdits): PackEdits {
  const merged = Object.fromEntries(SECTIONS.map((s) => [s, { ...edits[s], ...change[s] }])) as PackEdits;
  return comparePacks(parsePack(files), parsePack(withEdits(files, merged)));
}

import type { GamePack } from '@drownlight/engine';
import { readCsv } from './csv.ts';
import type { PackEdits } from './pack-edits.ts';
import {
  adviseCard, choiceKey, choicesFor, decidedByOptions, getAt, RULE_FIELDS, setAt, TABLE_FIELDS, TABLES, themeKind, tidyItem,
  type Choice, type Field, type Table,
} from './pack-fields.ts';
import { listChoices } from './pack-schema.ts';
import { THEME_NAMES, type ThemeNames } from './theme-schema.ts';
import type { Theme } from './theme.ts';

/** Reads rules brought in from a spreadsheet or a JSON file, in any of the shapes that can be downloaded. */
export interface Import {
  change: PackEdits;
  names: ThemeNames;
  /** Lists of items that were in the file. These can also be replaced as a whole. */
  tables: Table[];
  /** Reasons not to go ahead. Whether the rules work together is checked later, by `parsePack`. */
  problems: string[];
  /** Things that are probably not what was meant. */
  warnings: string[];
}

type Entries = Record<string, unknown>;
const isObject = (value: unknown): value is Entries => typeof value === 'object' && value !== null && !Array.isArray(value);
const plain = (s: string) => s.trim().toLowerCase();

/** "Storm pilot" becomes "storm-pilot". */
export function toId(name: string): string {
  const id = name.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return (/^\d/.test(id) ? `n-${id}` : id).slice(0, 60).replace(/-$/, '');
}

const KINDS: Record<Choice, string> = {
  faction: 'a faction', tracked: 'a faction with standing', resource: 'a resource', reward: 'a reward', card: 'a card',
};

class BadCell extends Error {}

/** Turns cells into values. Things can be written as their id or as their name in the theme. */
class CellReader {
  readonly #pack: GamePack;
  readonly #theme: Theme;
  /** Cards in the same file, which a starting deck may use. */
  readonly #known = new Map<Choice, Map<string, string>>();

  constructor(pack: GamePack, theme: Theme) {
    this.#pack = pack;
    this.#theme = theme;
  }

  #lookup(of: Choice, written: string): string | undefined {
    let known = this.#known.get(of);
    if (!known) {
      const ids = choicesFor(this.#pack, of);
      const names = (name: (key: string) => string) => ids.map((id) => [plain(name(choiceKey(this.#pack, of, id))), id] as const);
      known = new Map([...names((k) => this.#theme.plural(k)), ...names((k) => this.#theme.name(k)), ...ids.map((id) => [id, id] as const)]);
      this.#known.set(of, known);
    }
    return known.get(plain(written));
  }

  #find(of: Choice, written: string): string {
    const id = this.#lookup(of, written);
    if (!id) throw new BadCell(`"${written}" is not ${KINDS[of]}${listChoices(choicesFor(this.#pack, of))}`);
    return id;
  }

  #ids(of: Choice, cell: string): string[] {
    const split = (by: RegExp) => cell.split(by).map((s) => s.trim()).filter(Boolean);
    const parts = split(/[;,|/\n]/);
    // "sea lamp" means two flags, unless something has that name.
    const spaced = parts.length === 1 && !this.#lookup(of, parts[0]!) ? split(/\s+/) : parts;
    return [...new Set(spaced.map((part) => this.#find(of, part)))];
  }

  #amounts(of: Choice, cell: string): Record<string, number> {
    const amounts: Record<string, number> = {};
    for (const part of cell.split(/[;,|+\n]/).map((s) => s.trim()).filter(Boolean)) {
      const [, before, after] = /^(\d+)\s*[x×*]?\s+(.+)$/i.exec(part) ?? [];
      const [, name, n] = after ? [, after, before] : (/^(.+?)\s*[:=x×*\s]\s*(\d+)$/i.exec(part) ?? [, part, '1']);
      const id = this.#find(of, name!);
      if (Number(n)) amounts[id] = (amounts[id] ?? 0) + Number(n);
    }
    return amounts;
  }

  read(field: Field, cell: string): unknown {
    switch (field.kind) {
      case 'number':
        if (!cell) return field.optional ? undefined : (field.min ?? 0);
        if (!/^\d+$/.test(cell)) throw new BadCell(`"${cell}" is not a whole number`);
        return Number(cell);
      case 'limit':
        if (plain(cell) === 'all') return 'all';
        if (!/^\d+$/.test(cell)) throw new BadCell(`"${cell}" is not "all" or a whole number`);
        return Number(cell);
      case 'yesNo':
        if (/^(yes|y|true|1|x|✓)$/i.test(cell)) return true;
        if (/^(no|n|false|0|)$/i.test(cell)) return false;
        throw new BadCell(`"${cell}" is not yes or no`);
      case 'id':
        return this.#find(field.of, cell);
      case 'ids':
        return this.#ids(field.of, cell);
      case 'amounts':
        return this.#amounts(field.of, cell);
    }
  }
}

/** What an item is before anything is filled in. */
export const BLANK_ITEMS: Record<Table, Entries> = {
  cards: { flags: [], gain: {}, reveal: { sway: 0, cannon: 0 }, copies: 0, manual: false, homebrew: false },
  spaces: { pay: {}, gain: {}, needs: {}, sendsCrew: false },
  prizes: { places: [] },
  tricks: { strength: 0 },
};

/** A column that only one kind of item has. */
const MARKS: Record<Table, string[]> = {
  cards: ['flags', 'cost', 'copies', 'sway', 'cannon'], spaces: ['flag', 'pay', 'needs', 'sendscrew'], prizes: ['place1'], tricks: ['strength'],
};

function readSpreadsheet(text: string, pack: GamePack, theme: Theme, into: Import, expected: Table): void {
  const [heading, ...rows] = readCsv(text);
  const columns = (heading?.cells ?? []).map((c) => plain(c).replace(/[\s_-]/g, ''));
  const reader = new CellReader(pack, theme);
  const attempt = (where: string, work: () => void) => {
    try {
      work();
    } catch (error) {
      if (!(error instanceof BadCell)) throw error;
      into.problems.push(`${where}: ${error.message}`);
    }
  };

  if (columns.includes('setting') && columns.includes('value')) {
    const fields = RULE_FIELDS.flatMap((g) => g.fields);
    let after = pack;
    for (const { line, cells } of rows) {
      const setting = cells[columns.indexOf('setting')] ?? '';
      const field = fields.find((f) => plain(f.column) === plain(setting));
      if (!field) into.problems.push(`Row ${line}: there is no setting called "${setting}"`);
      else attempt(`Row ${line} (${setting})`, () => (after = setAt(after, field.path, reader.read(field, cells[columns.indexOf('value')] ?? ''))));
    }
    for (const key of Object.keys(pack.settings) as (keyof GamePack['settings'])[])
      if (after.settings[key] !== pack.settings[key]) (into.change.settings ??= {})[key] = after.settings[key];
    for (const key of ['players', 'start'] as const)
      if (after[key] !== pack[key]) (into.change.game ??= {})[key] = after[key];
    return;
  }

  if (!columns.includes('id') && !columns.includes('name')) {
    into.problems.push('The first row must hold column names, with "id" or "name" among them. Download a file to see how it looks.');
    return;
  }
  const table = TABLES.find((t) => MARKS[t].some((mark) => columns.includes(mark))) ?? expected;
  const kind = themeKind(table);
  const fields = TABLE_FIELDS[table].filter((f) => columns.includes(plain(f.column)));
  const used = ['id', 'name', ...(table === 'cards' ? ['text'] : []), ...fields.map((f) => plain(f.column))];
  columns.forEach((column, i) => {
    if (column && !used.includes(column)) into.warnings.push(`The column "${heading!.cells[i]}" isn’t used.`);
    if (column && columns.indexOf(column) !== i) into.problems.push(`There are two columns called "${heading!.cells[i]}".`);
  });
  into.tables.push(table);
  const byName = new Map(Object.keys(pack[table]).map((id) => [plain(theme.name(`${kind}.${id}`)), id]));
  const items: Entries = (into.change[table] ??= {});
  for (const { line, cells } of rows) {
    const cell = (column: string) => cells[columns.indexOf(column)] ?? '';
    const name = cell('name');
    const id = cell('id') ? toId(cell('id')) : (byName.get(plain(name)) ?? toId(name));
    const where = `Row ${line}${name || id ? ` (${name || id})` : ''}`;
    if (!id) {
      into.problems.push(`${where}: it needs an id or a name`);
      continue;
    }
    if (id in items) into.problems.push(`${where}: "${id}" is in the file twice`);
    // Columns that aren't in the file keep what the item had.
    let item = (Object.hasOwn(pack[table], id) ? pack[table][id] : BLANK_ITEMS[table]) as unknown as Entries;
    for (const field of fields)
      attempt(`${where}, ${field.column}`, () => (item = setAt(item, field.path, reader.read(field, cell(plain(field.column))))));
    items[id] = tidyItem(table, item);
    const key = `${kind}.${id}`;
    const wording = { ...(name && { name }), ...(columns.includes('text') && used.includes('text') && { text: cell('text') }) };
    if (Object.keys(wording).length) into.names[key] = wording;
  }
}

const GAME_PARTS = ['players', 'resources', 'factions', 'start', 'variants'] as const;

function readJson(data: unknown, pack: GamePack, into: Import): void {
  if (!isObject(data)) {
    into.problems.push('The file should hold an object in { }, like the one you can download.');
    return;
  }
  const readTable = (table: Table, items: unknown) => {
    if (!isObject(items)) return void into.problems.push(`${table} should be an object of id and item`);
    into.tables.push(table);
    const entries = Object.entries(items).filter(([id]) => id !== '$schema');
    into.change[table] = Object.fromEntries(entries.map(([id, item]) => {
      if (!isObject(item)) return [id, item];
      // Wording may be written with the item, though the game keeps it in the theme.
      const { name, text, ...rest } = item;
      const wording = { ...(name !== undefined && { name }), ...(text !== undefined && { text }) };
      if (Object.keys(wording).length) into.names[`${themeKind(table)}.${id}`] = wording as ThemeNames[string];
      return [id, rest];
    }));
  };
  const readGame = ({ settings, ...game }: Entries) => {
    if (game.id !== undefined && game.id !== pack.id)
      into.warnings.push(`This file was made for "${String(game.id)}", and you are changing "${pack.id}".`);
    if (settings !== undefined) {
      if (!isObject(settings)) into.problems.push('settings should be an object');
      else into.change.settings = settings;
    }
    const parts = Object.fromEntries(GAME_PARTS.filter((key) => key in game).map((key) => [key, game[key]]));
    if (Object.keys(parts).length) into.change.game = parts;
    for (const key of Object.keys(game))
      if (!['$schema', 'id', ...GAME_PARTS].includes(key)) into.problems.push(`"${key}" is not part of the rules`);
  };

  if (Object.keys(data).every((key) => ['$schema', 'id', 'settings', ...GAME_PARTS].includes(key))) return readGame(data);
  const { names, game, cards, spaces, prizes, tricks, ...rest } = data;
  const whole = { cards, spaces, prizes, tricks };
  // A card could be called "game" or "names", so these count only when they hold what they should.
  const isWhole = [names, game, ...Object.values(whole)].some((part) => isObject(part) && !TABLES.some((t) => looksLike(t, part)));
  if (isWhole) {
    if (isObject(names)) Object.assign(into.names, names);
    else if (names !== undefined) into.problems.push('names should be an object');
    for (const table of TABLES) if (whole[table] !== undefined) readTable(table, whole[table]);
    readGame({ ...rest, ...(isObject(game) ? game : {}) });
    return;
  }
  const [first] = Object.entries(data).filter(([id]) => id !== '$schema').map(([, item]) => item);
  const table = TABLES.find((t) => looksLike(t, first));
  if (table) readTable(table, data);
  else readGame(data);
}

const looksLike = (table: Table, item: unknown): boolean =>
  isObject(item) && { cards: 'flags', spaces: 'flag', prizes: 'places', tricks: 'strength' }[table] in item && !('winAt' in item);

/** `expected` is what a spreadsheet holds when its columns don't say. */
export function readImport(text: string, pack: GamePack, theme: Theme, expected: Table = 'cards'): Import {
  const result: Import = { change: {}, names: {}, tables: [], problems: [], warnings: [] };
  if (!text.trim()) return { ...result, problems: ['There is nothing to import.'] };
  if (text.startsWith('PK\u0003'))
    return { ...result, problems: ['That is an Excel or other office file. Save the sheet as CSV first, or copy its cells and paste them.'] };
  if (/^\uFEFF?\s*[[{]/.test(text)) {
    try {
      readJson(JSON.parse(text.replace(/^\uFEFF/, '')), pack, result);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      result.problems.push(`The file isn’t valid JSON: ${error.message}`);
    }
  } else readSpreadsheet(text, pack, theme, result, expected);

  const names = THEME_NAMES.safeParse(result.names);
  if (names.success) result.names = names.data;
  else result.problems.push(...names.error.issues.map((i) => `${i.path.join(', ')}: ${i.message}`));

  for (const [id, card] of Object.entries(result.change.cards ?? {})) {
    const key = `card.${id}`;
    const wording = result.names[key];
    const advice = isObject(card) && adviseCard(card, wording?.text || theme.item(key).text);
    if (advice) result.warnings.push(`${wording?.name || theme.name(key)}: ${advice}`);
  }
  const variants = decidedByOptions(pack);
  for (const key of Object.keys(result.change.settings ?? {})) {
    const variant = pack.variants.find((v) => v.id === variants[key]);
    const now = pack.settings[key as keyof GamePack['settings']];
    if (variant && JSON.stringify(getAt(result.change.settings, [key])) !== JSON.stringify(now))
      result.warnings.push(`${key} has no effect, because the option “${theme.text(variant.name)}” decides it.`);
  }
  return result;
}

import { SPECIAL_EFFECTS, type GamePack } from '@drownlight/engine';
import { amountKey } from './theme.ts';

/** What can be changed about each part of a pack. The host's forms and the spreadsheet columns are both made from this. */

/** What an id in a field may refer to. `tracked` is a faction that players have standing with. */
export type Choice = 'faction' | 'tracked' | 'resource' | 'reward' | 'card';

export type Field = {
  /** The heading in a spreadsheet. */
  column: string;
  /** Where the value is in the item. */
  path: readonly (string | number)[];
  /** May hold names, such as `{resource.crew}`. */
  label: string;
  help?: string;
} & (
  | { kind: 'number'; min?: number; optional?: boolean }
  | { kind: 'yesNo' }
  /** A number, or "all". */
  | { kind: 'limit' }
  | { kind: 'id' | 'ids' | 'amounts'; of: Choice }
);

export const TABLES = ['cards', 'spaces', 'prizes', 'tricks'] as const;
export type Table = (typeof TABLES)[number];

/** `card.` and so on: how the theme names the items of a table. */
export const themeKind = (table: Table) => table.slice(0, -1) as 'card' | 'space' | 'prize' | 'trick';

const PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export const TABLE_FIELDS: Record<Table, readonly Field[]> = {
  cards: [
    { column: 'flags', path: ['flags'], kind: 'ids', of: 'faction', label: 'Flags', help: 'The {word.harbour+} it can go to.' },
    { column: 'cost', path: ['cost'], kind: 'number', optional: true, label: 'Price in the shop', help: 'Leave it empty for a card that is never sold.' },
    { column: 'copies', path: ['copies'], kind: 'number', label: 'Copies in the shop deck' },
    { column: 'gain', path: ['gain'], kind: 'amounts', of: 'reward', label: 'Gives when sent' },
    { column: 'sway', path: ['reveal', 'sway'], kind: 'number', label: '{resource.sway} if kept in hand' },
    { column: 'cannon', path: ['reveal', 'cannon'], kind: 'number', label: '{resource.cannon} if kept in hand' },
    { column: 'manual', path: ['manual'], kind: 'yesNo', label: 'Players carry out its text by hand' },
    { column: 'homebrew', path: ['homebrew'], kind: 'yesNo', label: 'Mark as homebrew', help: 'The card says “Homebrew” in place of what it gives.' },
  ],
  spaces: [
    { column: 'flag', path: ['flag'], kind: 'id', of: 'faction', label: 'Flag', help: 'Cards with this flag can go here.' },
    { column: 'pay', path: ['pay'], kind: 'amounts', of: 'resource', label: 'Costs' },
    { column: 'gain', path: ['gain'], kind: 'amounts', of: 'reward', label: 'Gives' },
    { column: 'needs', path: ['needs'], kind: 'amounts', of: 'tracked', label: 'Standing needed' },
    { column: 'sendsCrew', path: ['sendsCrew'], kind: 'yesNo', label: '{resource.crew} can be sent to the {word.wreck} from here' },
  ],
  prizes: PLACES.map((place, i): Field => ({
    column: `place${i + 1}`, path: ['places', i], kind: 'amounts', of: 'reward', label: `${place} place`,
  })),
  tricks: [{ column: 'strength', path: ['strength'], kind: 'number', label: 'Strength' }],
};

/** Every setting, by its place in `game.json`. */
export const RULE_FIELDS: readonly { title: string; fields: readonly Field[] }[] = [
  {
    title: 'Winning',
    fields: [
      { column: 'winAt', path: ['settings', 'winAt'], kind: 'number', min: 1, label: 'Needed to win' },
      { column: 'winResource', path: ['settings', 'winResource'], kind: 'id', of: 'resource', label: 'Counted to win' },
      { column: 'tieBreak', path: ['settings', 'tieBreak'], kind: 'ids', of: 'resource', label: 'Settles a tie', help: 'The first one picked counts first.' },
    ],
  },
  {
    title: 'Each round',
    fields: [
      { column: 'handSize', path: ['settings', 'handSize'], kind: 'number', min: 1, label: 'Cards in hand' },
      { column: 'captainsPerRound', path: ['settings', 'captainsPerRound'], kind: 'number', min: 1, label: '{word.captain+} for each player' },
      { column: 'marketSize', path: ['settings', 'marketSize'], kind: 'number', label: 'Cards in the shop' },
      { column: 'closedSpacesPerRound', path: ['settings', 'closedSpacesPerRound'], kind: 'number', label: '{word.harbour+} closed each round' },
      { column: 'sharedSpaces.allowed', path: ['settings', 'sharedSpaces', 'allowed'], kind: 'yesNo', label: '{word.harbour+} can be shared' },
      { column: 'sharedSpaces.cost', path: ['settings', 'sharedSpaces', 'cost'], kind: 'amounts', of: 'resource', label: 'Price for joining someone' },
    ],
  },
  {
    title: 'The {word.wreck}',
    fields: [
      { column: 'crewResource', path: ['settings', 'crewResource'], kind: 'id', of: 'resource', label: 'Sent to fight' },
      { column: 'maxCrewPerSend', path: ['settings', 'maxCrewPerSend'], kind: 'number', label: 'Most sent at once' },
      { column: 'strength.crew', path: ['settings', 'strength', 'crew'], kind: 'number', label: 'Strength of each {resource.crew}' },
      { column: 'strength.beast', path: ['settings', 'strength', 'beast'], kind: 'number', label: 'Strength of each {resource.beast}' },
      { column: 'strength.cannon', path: ['settings', 'strength', 'cannon'], kind: 'number', label: 'Strength of each {resource.cannon}' },
      { column: 'beastPrize.multiply', path: ['settings', 'beastPrize', 'multiply'], kind: 'number', min: 1, label: 'A {resource.beast} multiplies the prize by' },
      { column: 'beastPrize.items', path: ['settings', 'beastPrize', 'items'], kind: 'limit', label: 'Rewards it multiplies', help: 'A number counts from the first reward on the card.' },
    ],
  },
  {
    title: 'Standing',
    fields: [
      { column: 'standing.rewardAt', path: ['settings', 'standing', 'rewardAt'], kind: 'number', min: 1, label: 'Standing that earns a reward' },
      { column: 'standing.reward', path: ['settings', 'standing', 'reward'], kind: 'amounts', of: 'reward', label: 'The reward' },
    ],
  },
  {
    title: 'Starting a game',
    fields: [
      { column: 'players.min', path: ['players', 'min'], kind: 'number', min: 2, label: 'Fewest players' },
      { column: 'players.max', path: ['players', 'max'], kind: 'number', min: 2, label: 'Most players' },
      { column: 'start.resources', path: ['start', 'resources'], kind: 'amounts', of: 'resource', label: 'Each player starts with' },
      { column: 'start.standing', path: ['start', 'standing'], kind: 'amounts', of: 'tracked', label: 'Starting standing' },
      { column: 'start.tricks', path: ['start', 'tricks'], kind: 'number', label: 'Starting {resource.trick+}' },
      { column: 'start.deck', path: ['start', 'deck'], kind: 'amounts', of: 'card', label: 'Starting deck' },
    ],
  },
];

export function choicesFor(pack: GamePack, of: Choice): string[] {
  const tracked = pack.factions.filter((f) => f.standing).map((f) => f.id);
  switch (of) {
    case 'faction':
      return pack.factions.map((f) => f.id);
    case 'tracked':
      return tracked;
    case 'resource':
      return pack.resources;
    case 'reward':
      return [...pack.resources, ...tracked, ...SPECIAL_EFFECTS];
    case 'card':
      return Object.keys(pack.cards);
  }
}

/** The theme key for an id picked from `choicesFor`. */
export const choiceKey = (pack: GamePack, of: Choice, id: string): string =>
  of === 'card' ? `card.${id}` : amountKey(pack, id);

type Path = Field['path'];
export const getAt = (from: unknown, path: Path): unknown =>
  path.reduce<unknown>((value, key) => (value as Record<string | number, unknown> | undefined)?.[key], from);

/** A copy with one value changed. `undefined` takes it out. */
export function setAt<T>(from: T, [key, ...rest]: Path, value: unknown): T {
  if (key === undefined) return value as T;
  const copy = (Array.isArray(from) ? [...from] : { ...from }) as Record<string | number, unknown>;
  copy[key] = setAt(copy[key], rest, value);
  if (copy[key] === undefined && !Array.isArray(copy)) delete copy[key];
  return copy as T;
}

/** Takes unused places off the end of a prize, and fills gaps before them. Other items stay as they are. */
export function tidyItem(table: Table, item: Record<string, unknown>): Record<string, unknown> {
  if (table !== 'prizes') return item;
  const places = Array.from((item.places ?? []) as object[], (place) => place ?? {});
  while (places.length && !Object.keys(places.at(-1)!).length) places.pop();
  return { ...item, places };
}

/** Settings that every option of a variant replaces, with that variant's id. Changing them elsewhere does nothing. */
export const decidedByOptions = (pack: GamePack): Record<string, string> =>
  Object.fromEntries(pack.variants.flatMap((v) =>
    Object.keys(v.options[0]?.set ?? {}).filter((key) => v.options.every((o) => key in o.set)).map((key) => [key, v.id])));

/** What is probably a slip in a card that is otherwise allowed. */
export function adviseCard(card: { cost?: unknown; copies?: unknown; manual?: unknown }, text: string | undefined): string | null {
  if (card.cost !== undefined && !card.copies) return 'It has a price but no copies, so it will never be in the shop.';
  if (card.cost === undefined && card.copies) return 'It has copies but no price, so it will never be in the shop.';
  if (card.manual && !text) return 'Players carry it out by hand, but it has no text to tell them how.';
  return null;
}

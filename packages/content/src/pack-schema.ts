import { SPECIAL_EFFECTS, type GamePack } from '@drownlight/engine';
import { z } from 'zod';

/** Schemas for the files in `content/packs/<id>/`. Unknown fields are errors, so typos don't pass silently. */

export const ID = z.string().regex(/^[a-z][a-z0-9-]*$/, 'use lower-case letters, digits and dashes').max(60);
/** More than any game needs. It stops a slip such as 20000 copies from making a game too big to run. */
const MOST = 999;
const count = z.int().min(0).max(MOST);
const amounts = z.record(ID, z.int().min(1).max(MOST));

const settings = z.strictObject({
  winAt: z.int().min(1),
  winResource: ID,
  tieBreak: z.array(ID),
  handSize: z.int().min(1).max(20),
  captainsPerRound: z.int().min(1).max(10),
  marketSize: count.max(20),
  crewResource: ID,
  maxCrewPerSend: count,
  strength: z.strictObject({ crew: count, beast: count, cannon: count }),
  standing: z.strictObject({ rewardAt: z.int().min(1), reward: amounts }),
  sharedSpaces: z.strictObject({ allowed: z.boolean(), cost: amounts }),
  closedSpacesPerRound: count,
  beastPrize: z.strictObject({ multiply: z.int().min(1), items: z.union([z.literal('all'), z.int().min(1)]) }),
});

const variant = z.strictObject({
  id: ID,
  name: z.string().min(1),
  default: ID,
  options: z.array(z.strictObject({ id: ID, name: z.string().min(1), set: settings.partial() })).min(2),
});

const $schema = z.string().optional();
/** A file that is one object of id → item, with an optional `$schema` line for editors. */
const table = <T extends z.ZodType>(item: T) => z.object({ $schema }).catchall(item);

export const FILES = {
  game: z.strictObject({
    $schema,
    id: ID,
    players: z.strictObject({ min: z.int().min(2), max: z.int().max(8) }),
    resources: z.array(ID).min(1),
    factions: z.array(z.strictObject({ id: ID, standing: z.boolean() })).min(1),
    settings,
    start: z.strictObject({ resources: amounts, standing: amounts, tricks: count, deck: amounts }),
    variants: z.array(variant),
  }),
  cards: table(z.strictObject({
    flags: z.array(ID).min(1),
    gain: amounts.default({}),
    reveal: z.strictObject({ sway: count.default(0), cannon: count.default(0) }).default({ sway: 0, cannon: 0 }),
    cost: count.optional(),
    copies: count.default(0),
    manual: z.boolean().default(false),
    homebrew: z.boolean().default(false),
  })),
  spaces: table(z.strictObject({
    flag: ID,
    pay: amounts.default({}),
    gain: amounts.default({}),
    needs: amounts.default({}),
    sendsCrew: z.boolean().default(false),
  })),
  prizes: table(z.strictObject({ places: z.array(amounts).min(1) })),
  tricks: table(z.strictObject({ strength: count })),
} as const;

export type PackFile = keyof typeof FILES;
export const PACK_FILES = Object.keys(FILES) as PackFile[];
/** A pack's files as they are written, before they are checked. */
export type PackFiles = Record<PackFile, unknown>;

export class ContentError extends Error {
  readonly problems: string[];
  constructor(what: string, problems: string[]) {
    super(`${what} has ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ContentError';
    this.problems = problems;
  }
}

const withoutSchema = <T extends object>(file: T): Omit<T, '$schema'> => {
  const { $schema: _, ...rest } = file as T & { $schema?: string };
  return rest as Omit<T, '$schema'>;
};

/** What would have been right, unless there are too many to read. */
export const listChoices = (ids: readonly string[]): string => (ids.length > 15 ? '' : ` (${ids.join(', ')})`);

/** Things a schema can't see: ids that point at something in another file. */
function findBrokenLinks(pack: GamePack): string[] {
  const problems: string[] = [];
  const factions = pack.factions.map((f) => f.id);
  const tracked = pack.factions.filter((f) => f.standing).map((f) => f.id);
  const rewards = [...pack.resources, ...tracked, ...SPECIAL_EFFECTS];
  const check = (where: string, ids: Iterable<string>, allowed: readonly string[], what: string) => {
    for (const id of ids) if (!allowed.includes(id)) problems.push(`${where}: "${id}" is not ${what}${listChoices(allowed)}`);
  };
  const checkSettings = (where: string, s: Partial<GamePack['settings']>) => {
    check(`${where}.winResource`, s.winResource ? [s.winResource] : [], pack.resources, 'a resource');
    check(`${where}.crewResource`, s.crewResource ? [s.crewResource] : [], pack.resources, 'a resource');
    check(`${where}.tieBreak`, s.tieBreak ?? [], pack.resources, 'a resource');
    check(`${where}.standing.reward`, Object.keys(s.standing?.reward ?? {}), rewards, 'a reward');
    check(`${where}.sharedSpaces.cost`, Object.keys(s.sharedSpaces?.cost ?? {}), pack.resources, 'a resource');
  };

  const repeated = rewards.filter((id, i) => rewards.indexOf(id) !== i);
  for (const id of repeated) problems.push(`game.json: "${id}" is used twice among resources, factions and special effects`);
  if (pack.players.min > pack.players.max) problems.push('game.json players: min is more than max');
  checkSettings('game.json settings', pack.settings);
  check('game.json start.resources', Object.keys(pack.start.resources), pack.resources, 'a resource');
  check('game.json start.standing', Object.keys(pack.start.standing), tracked, 'a faction with standing');
  check('game.json start.deck', Object.keys(pack.start.deck), Object.keys(pack.cards), 'a card');
  for (const v of pack.variants) {
    check(`game.json variant ${v.id} default`, [v.default], v.options.map((o) => o.id), 'one of its options');
    for (const o of v.options) checkSettings(`game.json variant ${v.id}/${o.id}`, o.set);
  }
  for (const [id, card] of Object.entries(pack.cards)) {
    check(`cards.json ${id}.flags`, card.flags, factions, 'a faction');
    check(`cards.json ${id}.gain`, Object.keys(card.gain), rewards, 'a reward');
  }
  for (const [id, space] of Object.entries(pack.spaces)) {
    check(`spaces.json ${id}.flag`, [space.flag], factions, 'a faction');
    check(`spaces.json ${id}.pay`, Object.keys(space.pay), pack.resources, 'a resource');
    check(`spaces.json ${id}.gain`, Object.keys(space.gain), rewards, 'a reward');
    check(`spaces.json ${id}.needs`, Object.keys(space.needs), tracked, 'a faction with standing');
  }
  for (const [id, prize] of Object.entries(pack.prizes)) {
    prize.places.forEach((p, i) => check(`prizes.json ${id} place ${i + 1}`, Object.keys(p), rewards, 'a reward'));
  }
  for (const file of ['cards', 'spaces', 'prizes', 'tricks'] as const) {
    if (!Object.keys(pack[file]).length) problems.push(`${file}.json is empty`);
    for (const id of Object.keys(pack[file])) {
      const named = ID.safeParse(id);
      if (!named.success) problems.push(`${file}.json ${id}: ${named.error.issues[0]!.message}`);
    }
  }
  return problems;
}

/** Turns the raw files into a pack the engine can use, or explains everything that is wrong with them. */
export function parsePack(files: PackFiles): GamePack {
  const problems: string[] = [];
  const read = <F extends PackFile>(name: F): z.output<(typeof FILES)[F]> | null => {
    const result = FILES[name].safeParse(files[name]);
    if (result.success) return result.data as z.output<(typeof FILES)[F]>;
    problems.push(...result.error.issues.map((i) => `${name}.json ${i.path.join('.') || '(top level)'}: ${i.message}`));
    return null;
  };
  const game = read('game');
  const cards = read('cards');
  const spaces = read('spaces');
  const prizes = read('prizes');
  const tricks = read('tricks');
  if (!game || !cards || !spaces || !prizes || !tricks) throw new ContentError('The game pack', problems);

  const pack = {
    ...withoutSchema(game),
    cards: withoutSchema(cards),
    spaces: withoutSchema(spaces),
    prizes: withoutSchema(prizes),
    tricks: withoutSchema(tricks),
  } as unknown as GamePack;
  const broken = findBrokenLinks(pack);
  if (broken.length) throw new ContentError(`The ${pack.id} pack`, broken);
  return pack;
}

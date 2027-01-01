import { chooseMove } from '@drownlight/bots';
import {
  applyMove,
  createGame,
  IllegalMove,
  ownCards,
  publicView,
  viewFor,
  waitingFor,
  type GamePack,
  type Move,
  type Seat,
} from '@drownlight/engine';
import type {
  CREATE_GAME,
  GameCreated,
  GameList,
  GameOpened,
  GameSnapshot,
  GameSummary,
  GameWatched,
  HiddenCards,
} from '@drownlight/protocol';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { z } from 'zod';
import { AppError } from '../errors.ts';
import type { GameStore, ListedGame, ListPosition, MoveRecord, NewMove, StoredGame } from './store.ts';

/** Bots answer one after another; this stops a rules mistake from looping forever. */
const MAX_BOT_MOVES = 500;
const PAGE = 25;

export interface GameServiceOptions {
  store: GameStore;
  loadPack(id: string): Promise<GamePack>;
  /** Called after every request that changed a game, once it is safely saved. The answer waits for it. */
  onChange?(game: StoredGame): void | Promise<void>;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const newId = (bytes: number) => randomBytes(bytes).toString('base64url');

/** A place in the list as text for a web address, and back. */
const toPosition = ({ updatedAt, id }: ListPosition) => `${updatedAt}~${id}`;
function fromPosition(text: string): ListPosition {
  const [updatedAt, id] = text.split('~');
  if (!updatedAt || !id || !/^[\w-]+$/.test(id)) throw new AppError('badRequest', 'There is no such page.');
  return { updatedAt, id };
}

const summary = ({ id, theme, seats, state, seq, createdAt, updatedAt }: ListedGame): GameSummary => ({
  id,
  theme,
  players: seats.map(({ name, kind }) => ({ name, kind })),
  round: state.round,
  phase: state.phase,
  waitingFor: waitingFor(state),
  winner: state.winner,
  seq,
  createdAt,
  updatedAt,
});

/** The one place games are created and changed. It owns the rules about who may do what. */
export class GameService {
  readonly #store: GameStore;
  readonly #loadPack: (id: string) => Promise<GamePack>;
  readonly #onChange: NonNullable<GameServiceOptions['onChange']>;

  constructor({ store, loadPack, onChange = () => {} }: GameServiceOptions) {
    this.#store = store;
    this.#loadPack = loadPack;
    this.#onChange = onChange;
  }

  async create(request: z.output<typeof CREATE_GAME>): Promise<GameCreated> {
    const pack = await this.#loadPack(request.pack);
    const { players } = request;
    if (players.length < pack.players.min || players.length > pack.players.max) {
      throw new AppError('badRequest', `This game needs ${pack.players.min} to ${pack.players.max} players.`);
    }
    if (!players.some((p) => p.kind === 'human'))
      throw new AppError('badRequest', 'At least one player must be a person.');

    const id = newId(6);
    const tokens = players.map((p) => (p.kind === 'human' ? newId(18) : null));
    const setup = { seed: randomInt(2 ** 31), players: players.length, variants: request.variants };
    const game: StoredGame = {
      id,
      theme: request.theme,
      pack,
      setup,
      seats: players.map((p, i) => ({ ...p, tokenHash: tokens[i] ? hash(tokens[i]) : null })),
      state: createGame(pack, setup),
      seq: 0,
    };
    const moves: NewMove[] = [];
    this.#runBots(game, moves);
    await this.#store.create(game, moves);
    await this.#onChange(game);
    return {
      id,
      links: players.map((p, seat) => ({
        seat,
        name: p.name,
        kind: p.kind,
        path: tokens[seat] ? `/g/${id}#${tokens[seat]}` : null,
      })),
    };
  }

  async open(id: string, token: string): Promise<Omit<GameOpened, 'live'>> {
    const { game, seat } = await this.#authorize(id, token);
    return {
      game: { id, theme: game.theme, players: game.seats.map(({ name, kind }) => ({ name, kind })) },
      pack: game.pack,
      ...this.#snapshot(game, seat),
    };
  }

  async snapshot(id: string, token: string): Promise<GameSnapshot> {
    const { game, seat } = await this.#authorize(id, token);
    return this.#snapshot(game, seat);
  }

  async submit(id: string, token: string, expectedSeq: number, move: Move): Promise<GameSnapshot> {
    const { game, seat } = await this.#authorize(id, token);
    const outOfDate = () => new AppError('outOfDate', 'The game has moved on. Here is the latest.');
    if (expectedSeq !== game.seq) throw outOfDate();
    const moves: NewMove[] = [];
    try {
      this.#apply(game, seat, move, moves);
    } catch (error) {
      if (error instanceof IllegalMove) throw new AppError('illegalMove', error.message);
      throw error;
    }
    this.#runBots(game, moves);
    if (!(await this.#store.append(id, expectedSeq, moves, game.state))) throw outOfDate();
    await this.#onChange(game);
    return this.#snapshot(game, seat);
  }

  /** The full record of a game, hidden information included. For the host only. */
  async history(id: string): Promise<Omit<StoredGame, 'seats'> & { moves: MoveRecord[] }> {
    const { seats: _, ...game } = await this.#find(id);
    return { ...game, moves: await this.#store.moves(id) };
  }

  /** Every game, a page at a time. For the host only, like the three below. */
  async list(after?: string): Promise<GameList> {
    // One more than a page, to learn whether there is another.
    const games = await this.#store.list(PAGE + 1, after ? fromPosition(after) : undefined);
    const page = games.slice(0, PAGE);
    return { games: page.map(summary), next: games.length > PAGE ? toPosition(page.at(-1)!) : null };
  }

  /** What anyone at the table can see. */
  async watch(id: string): Promise<Omit<GameWatched, 'live'>> {
    const game = await this.#find(id);
    return { game: summary(game), pack: game.pack, view: publicView(game.state) };
  }

  async hiddenCards(id: string): Promise<HiddenCards> {
    const { seq, state } = await this.#find(id);
    return { seq, players: state.players.map((_, seat) => ownCards(state, seat)) };
  }

  /** Everything stored about a game. Links are in it only as hashes. */
  async backup(id: string): Promise<StoredGame & ListedGame & { moves: MoveRecord[] }> {
    return { ...(await this.#find(id)), moves: await this.#store.moves(id) };
  }

  async seq(id: string): Promise<number> {
    return (await this.#find(id)).seq;
  }

  /** Whether a private link is valid. Throws if not. */
  async check(id: string, token: string): Promise<number> {
    return (await this.#authorize(id, token)).game.seq;
  }

  async #find(id: string): Promise<StoredGame & ListedGame> {
    const game = await this.#store.get(id);
    if (!game) throw new AppError('notFound', 'There is no such game.');
    return game;
  }

  async #authorize(id: string, token: string): Promise<{ game: StoredGame; seat: Seat }> {
    const game = await this.#find(id);
    const seat = token ? game.seats.findIndex((s) => s.tokenHash === hash(token)) : -1;
    if (seat < 0) throw new AppError('unauthorized', 'Open the game with your own private link.');
    return { game, seat };
  }

  #snapshot = (game: StoredGame, seat: Seat): GameSnapshot => ({ seq: game.seq, view: viewFor(game.state, seat) });

  /** Every move, by a person or a bot, goes through here. `moves` collects them, to be saved in one go. */
  #apply(game: StoredGame, seat: Seat, move: Move, moves: NewMove[]): void {
    game.state = applyMove(game.pack, game.state, seat, move);
    game.seq++;
    moves.push({ seat, move });
  }

  #runBots(game: StoredGame, moves: NewMove[]): void {
    for (let i = 0; i < MAX_BOT_MOVES; i++) {
      const seat = waitingFor(game.state).find((s) => game.seats[s]?.kind === 'bot');
      if (seat === undefined) return;
      this.#apply(game, seat, chooseMove(game.pack, viewFor(game.state, seat)), moves);
    }
    throw new Error(`Bots made ${MAX_BOT_MOVES} moves in a row in game ${game.id}`);
  }
}

import { chooseMove } from '@drownlight/bots';
import {
  applyMove,
  createGame,
  IllegalMove,
  viewFor,
  waitingFor,
  type GamePack,
  type Move,
  type Seat,
} from '@drownlight/engine';
import type { CREATE_GAME, GameCreated, GameOpened, GameSnapshot } from '@drownlight/protocol';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { z } from 'zod';
import { AppError } from '../errors.ts';
import type { GameStore, MoveRecord, StoredGame } from './store.ts';

/** Bots answer one after another; this stops a rules mistake from looping forever. */
const MAX_BOT_MOVES = 500;

export interface GameServiceOptions {
  store: GameStore;
  loadPack(id: string): GamePack;
  /** Called after every request that changed a game, once it is safely saved. */
  onChange?(game: StoredGame, previousSeq: number): void;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const newId = (bytes: number) => randomBytes(bytes).toString('base64url');

/** The one place games are created and changed. It owns the rules about who may do what. */
export class GameService {
  readonly #store: GameStore;
  readonly #loadPack: (id: string) => GamePack;
  readonly #onChange: NonNullable<GameServiceOptions['onChange']>;

  constructor({ store, loadPack, onChange = () => {} }: GameServiceOptions) {
    this.#store = store;
    this.#loadPack = loadPack;
    this.#onChange = onChange;
  }

  create(request: z.output<typeof CREATE_GAME>): GameCreated {
    const pack = this.#loadPack(request.pack);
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
    this.#store.create(game);
    this.#runBots(game);
    this.#onChange(game, -1);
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

  open(id: string, token: string): GameOpened {
    const { game, seat } = this.#authorize(id, token);
    return {
      game: { id, theme: game.theme, players: game.seats.map(({ name, kind }) => ({ name, kind })) },
      pack: game.pack,
      ...this.#snapshot(game, seat),
    };
  }

  snapshot(id: string, token: string): GameSnapshot {
    const { game, seat } = this.#authorize(id, token);
    return this.#snapshot(game, seat);
  }

  submit(id: string, token: string, expectedSeq: number, move: Move): GameSnapshot {
    const { game, seat } = this.#authorize(id, token);
    if (expectedSeq !== game.seq) throw new AppError('outOfDate', 'The game has moved on. Here is the latest.');
    const previousSeq = game.seq;
    try {
      this.#apply(game, seat, move);
    } catch (error) {
      if (error instanceof IllegalMove) throw new AppError('illegalMove', error.message);
      throw error;
    }
    this.#runBots(game);
    this.#onChange(game, previousSeq);
    return this.#snapshot(game, seat);
  }

  /** The full record of a game, hidden information included. For the host only. */
  history(id: string): Omit<StoredGame, 'seats'> & { moves: MoveRecord[] } {
    const { seats: _, ...game } = this.#find(id);
    return { ...game, moves: this.#store.moves(id) };
  }

  /** Whether a private link is valid. Throws if not. */
  check(id: string, token: string): number {
    return this.#authorize(id, token).game.seq;
  }

  #find(id: string): StoredGame {
    const game = this.#store.get(id);
    if (!game) throw new AppError('notFound', 'There is no such game.');
    return game;
  }

  #authorize(id: string, token: string): { game: StoredGame; seat: Seat } {
    const game = this.#find(id);
    const seat = token ? game.seats.findIndex((s) => s.tokenHash === hash(token)) : -1;
    if (seat < 0) throw new AppError('unauthorized', 'Open the game with your own private link.');
    return { game, seat };
  }

  #snapshot = (game: StoredGame, seat: Seat): GameSnapshot => ({ seq: game.seq, view: viewFor(game.state, seat) });

  /** Every move, by a person or a bot, goes through here: rules first, then saved, then remembered. */
  #apply(game: StoredGame, seat: Seat, move: Move): void {
    const state = applyMove(game.pack, game.state, seat, move);
    this.#store.append(game.id, game.seq + 1, seat, move, state);
    game.state = state;
    game.seq++;
  }

  #runBots(game: StoredGame): void {
    for (let i = 0; i < MAX_BOT_MOVES; i++) {
      const seat = waitingFor(game.state).find((s) => game.seats[s]?.kind === 'bot');
      if (seat === undefined) return;
      this.#apply(game, seat, chooseMove(game.pack, viewFor(game.state, seat)));
    }
    throw new Error(`Bots made ${MAX_BOT_MOVES} moves in a row in game ${game.id}`);
  }
}

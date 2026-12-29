import { applyMove } from './apply.ts';
import { createContext } from './context.ts';
import { gain } from './effects.ts';
import type { Move } from './move.ts';
import type { GamePack } from './pack.ts';
import { shuffled } from './random.ts';
import { refillMarket, startRound } from './rounds.ts';
import { defaultVariants, settingsFor } from './settings.ts';
import type { GameState, PlayerState, Seat } from './state.ts';

/** Everything needed to start a game. With the move log, it is enough to rebuild it exactly. */
export interface GameSetup {
  seed: number;
  players: number;
  variants: Record<string, string>;
}

export interface LoggedMove {
  seat: Seat;
  move: Move;
}

const copies = (counts: Record<string, number>): string[] =>
  Object.entries(counts).flatMap(([id, n]) => Array.from({ length: n }, () => id));

function newPlayer(pack: GamePack): PlayerState {
  return {
    stores: { ...Object.fromEntries(pack.resources.map((id) => [id, 0])), ...pack.start.resources },
    standing: {
      ...Object.fromEntries(pack.factions.filter((f) => f.standing).map((f) => [f.id, 0])),
      ...pack.start.standing,
    },
    captains: 0,
    hand: [],
    deck: [],
    discard: copies(pack.start.deck),
    played: [],
    tricks: [],
    battle: { crew: 0, beast: 0, cannon: 0, trick: 0 },
    trickOrder: 'win',
    done: false,
  };
}

export function createGame(pack: GamePack, setup: GameSetup): GameState {
  if (setup.players < pack.players.min || setup.players > pack.players.max) {
    throw new Error(`${pack.id} needs ${pack.players.min} to ${pack.players.max} players`);
  }
  const state: GameState = {
    packId: pack.id,
    round: 1,
    firstSeat: 0,
    turn: 0,
    phase: 'place',
    players: Array.from({ length: setup.players }, () => newPlayer(pack)),
    variants: { ...defaultVariants(pack), ...setup.variants },
    occupied: {},
    closed: [],
    prize: '',
    prizeDeck: [],
    market: [],
    marketDeck: [],
    trickQueue: [],
    manualCard: null,
    lastBattle: null,
    winner: null,
    log: [],
    rng: setup.seed | 0,
    checkpoints: [],
  };
  const ctx = createContext(pack, settingsFor(pack, state.variants), state);
  const forSale = Object.fromEntries(
    Object.entries(pack.cards)
      .filter(([, c]) => c.cost !== undefined)
      .map(([id, c]) => [id, c.copies]),
  );
  state.marketDeck = shuffled(state, copies(forSale));
  refillMarket(ctx);
  state.players.forEach((_, seat) => gain(ctx, seat, { trick: pack.start.tricks }));
  startRound(ctx);
  return state;
}

/** Rebuilds a game from its setup and move log. */
export const replay = (pack: GamePack, setup: GameSetup, moves: readonly LoggedMove[]): GameState =>
  moves.reduce((state, { seat, move }) => applyMove(pack, state, seat, move), createGame(pack, setup));

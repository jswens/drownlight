import { applyMove, createGame, viewFor, waitingFor, type GameState, type LoggedMove } from '../src/index.ts';
import { chooseMove } from '../../bots/src/index.ts';
import { loadPack } from '../../content/src/node.ts';
import { join } from 'node:path';

export const pack = loadPack(join(import.meta.dirname, '../../../content'), 'drownlight');

export const newGame = (seed = 1, players = 3, variants: Record<string, string> = {}): GameState =>
  createGame(pack, { seed, players, variants });

/** A game where the player on turn holds exactly these cards. */
export function withHand(hand: string[], change: (state: GameState) => void = () => {}): GameState {
  const state = newGame();
  state.players[state.turn]!.hand = hand;
  change(state);
  return state;
}

/** Repeatable randomness for bots in tests. */
export function seeded(seed: number): () => number {
  let x = seed;
  return () => (x = (x * 48271) % 2147483647) / 2147483647;
}

export function playToEnd(
  seed: number,
  players: number,
  variants: Record<string, string>,
  check: (s: GameState) => void = () => {},
) {
  const setup = { seed, players, variants };
  const random = seeded(seed + 1);
  const moves: LoggedMove[] = [];
  let state = createGame(pack, setup);
  while (state.phase !== 'over' && moves.length < 5000) {
    const seat = waitingFor(state)[0]!;
    const move = chooseMove(pack, viewFor(state, seat), random);
    state = applyMove(pack, state, seat, move);
    moves.push({ seat, move });
    check(state);
  }
  return { setup, moves, state };
}

import { clone } from './clone.ts';
import { createContext } from './context.ts';
import { IllegalMove, type Move } from './move.ts';
import { MOVE_RULES, type MoveRule } from './moves/index.ts';
import type { GamePack } from './pack.ts';
import { settingsFor } from './settings.ts';
import type { GameState, Seat } from './state.ts';

/** The seats the game is waiting for. Empty when it is over. */
export function waitingFor(state: Pick<GameState, 'phase' | 'turn' | 'trickQueue'>): Seat[] {
  if (state.phase === 'over') return [];
  return state.phase === 'tricks' ? state.trickQueue : [state.turn];
}

function undo(state: GameState): GameState {
  const previous = state.checkpoints.at(-1);
  if (!previous) throw new IllegalMove('nothingToUndo', 'There is nothing to undo.');
  return { ...clone(previous), checkpoints: state.checkpoints.slice(0, -1) };
}

/**
 * The heart of the engine: takes a game and a move, returns the next game.
 * It never changes its input and has no side effects, so the same moves always give the same game.
 */
export function applyMove(pack: GamePack, state: GameState, seat: Seat, move: Move): GameState {
  if (!waitingFor(state).includes(seat)) throw new IllegalMove('notYourTurn', 'It is not your turn.');
  if (move.type === 'undo') return undo(state);

  const rule = MOVE_RULES[move.type] as MoveRule<typeof move.type>;
  if (!rule.phases.includes(state.phase)) throw new IllegalMove('wrongPhase', 'You cannot do that right now.');

  const { checkpoints, ...before } = state;
  const next: GameState = { ...clone(before), checkpoints };
  const ctx = createContext(pack, settingsFor(pack, state.variants), next);
  rule.apply(ctx, seat, move as never);
  next.checkpoints = rule.undoable && !ctx.revealed ? [...checkpoints, before] : [];
  return next;
}

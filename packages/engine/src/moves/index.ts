import type { Context } from '../context.ts';
import type { Move, MoveType } from '../move.ts';
import type { Phase, Seat } from '../state.ts';
import { adjust } from './adjust.ts';
import { answerTrick } from './answer-trick.ts';
import { endTurn } from './end-turn.ts';
import { place } from './place.ts';
import { raiseSails } from './raise-sails.ts';
import { setVariant } from './set-variant.ts';

type MoveOf<T extends MoveType> = Extract<Move, { type: T }>;

export interface MoveRule<T extends MoveType> {
  /** Phases in which the move is allowed. */
  phases: readonly Phase[];
  /** Whether the player can take the move back until the turn ends. */
  undoable: boolean;
  /** Checks the move, throwing IllegalMove if it breaks a rule, and applies it to `ctx.state`. */
  apply(ctx: Context, seat: Seat, move: MoveOf<T>): void;
}

/** One file per move. `undo` is handled in `apply.ts`, because it replaces the state instead of changing it. */
export const MOVE_RULES: { [T in Exclude<MoveType, 'undo'>]: MoveRule<T> } = {
  place,
  endTurn,
  raiseSails,
  answerTrick,
  adjust,
  setVariant,
};

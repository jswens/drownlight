import { advanceTurn } from '../rounds.ts';
import type { MoveRule } from './index.ts';

export const endTurn: MoveRule<'endTurn'> = {
  phases: ['placed'],
  undoable: false,
  apply: (ctx) => advanceTurn(ctx),
};

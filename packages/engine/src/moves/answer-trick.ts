import { playTrick } from '../battle.ts';
import { playerAt } from '../context.ts';
import { IllegalMove } from '../move.ts';
import { finishRound } from '../rounds.ts';
import type { MoveRule } from './index.ts';

/** Playing a trick keeps the player in the queue while they hold more. `null` passes. */
export const answerTrick: MoveRule<'answerTrick'> = {
  phases: ['tricks'],
  undoable: false,
  apply(ctx, seat, { trick }) {
    const { state } = ctx;
    const player = playerAt(state, seat);
    if (trick !== null) {
      if (!player.tricks.includes(trick)) throw new IllegalMove('notInHand', 'You do not hold that trick.');
      playTrick(ctx, seat, trick);
    }
    if (trick === null || !player.tricks.length) state.trickQueue = state.trickQueue.filter((s) => s !== seat);
    if (!state.trickQueue.length) finishRound(ctx);
  },
};

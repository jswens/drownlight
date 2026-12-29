import { playerAt } from '../context.ts';
import { IllegalMove } from '../move.ts';
import type { Adjustment } from '../state.ts';
import type { MoveRule } from './index.ts';

const MAX = 999;

/** Lets players carry out homebrew the engine doesn't know. Every change is written to the log. */
export const adjust: MoveRule<'adjust'> = {
  phases: ['place', 'placed'],
  undoable: true,
  apply(ctx, by, { changes }) {
    const { state, pack } = ctx;
    const made: Adjustment[] = [];
    for (const { seat, key, to } of changes) {
      if (!state.players[seat] || !Number.isInteger(to) || to < 0 || to > MAX)
        throw new IllegalMove('badValue', 'That is not a valid adjustment.');
      const player = playerAt(state, seat);
      if (key === 'battle') {
        made.push({ seat, key, from: player.battle.crew, to });
        player.battle.crew = to;
      } else if (pack.resources.includes(key)) {
        made.push({ seat, key, from: player.stores[key] ?? 0, to });
        player.stores[key] = to;
      } else throw new IllegalMove('badValue', `Nothing called ${key} can be adjusted.`);
    }
    const real = made.filter((c) => c.from !== c.to);
    if (!real.length) throw new IllegalMove('badValue', 'Nothing was changed.');
    ctx.emit({ type: 'adjusted', seat: by, changes: real, card: state.manualCard });
  },
};

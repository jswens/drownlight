import { IllegalMove } from '../move.ts';
import type { MoveRule } from './index.ts';

/** Switches a homebrew rule during a game, for trying things out. Applies from the next move. */
export const setVariant: MoveRule<'setVariant'> = {
  phases: ['place', 'placed'],
  undoable: true,
  apply(ctx, seat, { variant, option }) {
    const known = ctx.pack.variants.find((v) => v.id === variant)?.options.some((o) => o.id === option);
    if (!known) throw new IllegalMove('badValue', 'There is no such rule option.');
    ctx.state.variants[variant] = option;
    ctx.emit({ type: 'variantChanged', seat, variant, option });
  },
};

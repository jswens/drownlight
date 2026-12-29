import { takeOne } from '../amounts.ts';
import { playerAt } from '../context.ts';
import { IllegalMove } from '../move.ts';
import type { GamePack } from '../pack.ts';
import { advanceTurn, refillMarket } from '../rounds.ts';
import type { MoveRule } from './index.ts';

/** What the cards still in hand are worth at the end of a player's round. */
export const revealTotal = (pack: GamePack, hand: readonly string[], key: 'sway' | 'cannon'): number =>
  hand.reduce((total, id) => total + (pack.cards[id]?.reveal[key] ?? 0), 0);

export const raiseSails: MoveRule<'raiseSails'> = {
  phases: ['place'],
  undoable: false,
  apply(ctx, seat, { buy, trickOrder }) {
    const { pack, state } = ctx;
    const player = playerAt(state, seat);
    const price = buy.reduce((total, id) => total + (pack.cards[id]?.cost ?? Infinity), 0);
    for (const id of buy)
      if (!takeOne(state.market, id)) throw new IllegalMove('notForSale', 'That card is no longer in the shop.');
    if (price > revealTotal(pack, player.hand, 'sway'))
      throw new IllegalMove('tooExpensive', 'You cannot afford those cards.');

    player.battle.cannon += revealTotal(pack, player.hand, 'cannon');
    player.played.push(...player.hand);
    player.hand = [];
    player.discard.push(...buy);
    player.captains = 0;
    player.done = true;
    player.trickOrder = trickOrder;
    refillMarket(ctx);
    ctx.emit({ type: 'finished', seat, bought: buy });
    advanceTurn(ctx);
  },
};

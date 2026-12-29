import { addTo, takeOne } from '../amounts.ts';
import { playerAt } from '../context.ts';
import { gain } from '../effects.ts';
import { IllegalMove } from '../move.ts';
import { cardFits, getSpace, maxCrew, spaceCost, whyBlocked } from '../spaces.ts';
import type { MoveRule } from './index.ts';

export const place: MoveRule<'place'> = {
  phases: ['place'],
  undoable: true,
  apply(ctx, seat, { card, space, crew }) {
    const { pack, state, settings } = ctx;
    const player = playerAt(state, seat);
    if (player.captains < 1) throw new IllegalMove('noCaptains', 'No captains left this round.');
    if (!player.hand.includes(card)) throw new IllegalMove('notInHand', 'That card is not in your hand.');
    if (!pack.spaces[space]) throw new IllegalMove('badValue', 'There is no such space.');
    if (!cardFits(pack, card, space)) throw new IllegalMove('wrongFlag', 'That card cannot go there.');
    if (whyBlocked(pack, state, seat, space))
      throw new IllegalMove('spaceBlocked', 'You cannot use that space right now.');
    if (!Number.isInteger(crew) || crew < 0 || crew > maxCrew(pack, state, seat, card, space)) {
      throw new IllegalMove('badCrew', 'You cannot send that much crew.');
    }

    const target = getSpace(pack, space);
    const beastBefore = player.battle.beast;
    for (const [key, n] of Object.entries(spaceCost(pack, state, seat, space))) addTo(player.stores, key, -n);
    takeOne(player.hand, card);
    player.played.push(card);
    player.captains--;
    state.occupied[space] = [...(state.occupied[space] ?? []), seat];
    state.phase = 'placed';
    if (pack.cards[card]?.manual) state.manualCard = card;

    gain(ctx, seat, target.gain);
    gain(ctx, seat, pack.cards[card]?.gain ?? {});
    addTo(player.stores, settings.crewResource, -crew);
    player.battle.crew += crew;
    ctx.emit({ type: 'placed', seat, space, card, crew, beast: player.battle.beast - beastBefore });
  },
};

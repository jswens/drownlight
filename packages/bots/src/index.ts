import {
  cardFits,
  maxCrew,
  revealTotal,
  whyBlocked,
  type GamePack,
  type Move,
  type PlayerView,
  type Space,
} from '@drownlight/engine';

/** Rough worth of each reward, used to compare moves. Anything not listed counts 1. */
const WORTH: Record<string, number> = { renown: 4, beast: 4, trick: 2, draw: 1.5, pearl: 1.5 };

const worth = (space: Space): number =>
  Object.entries(space.gain).reduce((total, [key, n]) => total + n * (WORTH[key] ?? 1), 0) +
  (space.sendsCrew ? 1.5 : 0);

function shoppingList(pack: GamePack, view: PlayerView): string[] {
  let left = revealTotal(pack, view.own.hand, 'sway');
  const cost = (id: string) => pack.cards[id]?.cost ?? Infinity;
  return [...view.market]
    .sort((a, b) => cost(b) - cost(a))
    .filter((id) => {
      if (cost(id) > left) return false;
      left -= cost(id);
      return true;
    });
}

/**
 * A simple opponent. It sees only what a player in its seat would see and plays through the same moves,
 * so it can't cheat and never needs special cases in the rules.
 */
export function chooseMove(pack: GamePack, view: PlayerView, random: () => number = Math.random): Move {
  if (view.phase === 'tricks') return { type: 'answerTrick', trick: view.own.tricks[0] ?? null };
  if (view.phase === 'placed') return { type: 'endTurn' };

  const options =
    (view.players[view.seat]?.captains ?? 0) < 1
      ? []
      : view.own.hand.flatMap((card) =>
          Object.entries(pack.spaces)
            .filter(([space]) => cardFits(pack, card, space) && !whyBlocked(pack, view, view.seat, space))
            .map(([space, def]) => ({ card, space, score: worth(def) + random() * 3 })),
        );
  const best = options.sort((a, b) => b.score - a.score)[0];
  if (!best) return { type: 'raiseSails', buy: shoppingList(pack, view), trickOrder: 'win' };

  const most = maxCrew(pack, view, view.seat, best.card, best.space);
  return { type: 'place', card: best.card, space: best.space, crew: Math.round(most * (0.5 + random() / 2)) };
}

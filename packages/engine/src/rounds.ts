import { isPresent, resolveBattle, seatsInOrder } from './battle.ts';
import { playerAt, type Context } from './context.ts';
import { drawCards } from './effects.ts';
import { shuffled } from './random.ts';
import type { Seat } from './state.ts';

export function refillMarket({ state, settings }: Context): void {
  while (state.market.length < settings.marketSize) {
    const card = state.marketDeck.pop();
    if (card === undefined) return;
    state.market.push(card);
  }
}

export function startRound(ctx: Context): void {
  const { state, settings, pack } = ctx;
  for (const [seat, player] of state.players.entries()) {
    player.captains = settings.captainsPerRound;
    player.done = false;
    player.battle = { crew: 0, beast: 0, cannon: 0, trick: 0 };
    player.discard.push(...player.hand, ...player.played);
    player.hand = [];
    player.played = [];
    drawCards(ctx, seat, settings.handSize);
  }
  if (!state.prizeDeck.length)
    state.prizeDeck = shuffled(
      state,
      Object.keys(pack.prizes).filter((id) => id !== state.prize),
    );
  state.prize = state.prizeDeck.pop() ?? state.prize;
  state.occupied = {};
  state.closed = shuffled(state, Object.keys(pack.spaces)).slice(0, settings.closedSpacesPerRound);
  state.turn = state.firstSeat;
  state.phase = 'place';
  ctx.emit({ type: 'roundStarted', prize: state.prize, closed: state.closed });
}

function leader({ state, settings }: Context): Seat | null {
  const amount = (seat: Seat, key: string) => playerAt(state, seat).stores[key] ?? 0;
  const keys = [settings.winResource, ...settings.tieBreak];
  const [best] = seatsInOrder(state).sort((a, b) => {
    for (const key of keys) {
      const difference = amount(b, key) - amount(a, key);
      if (difference) return difference;
    }
    return 0;
  });
  return best !== undefined && amount(best, settings.winResource) >= settings.winAt ? best : null;
}

/** Runs the battle, then either ends the game or starts the next round. */
export function finishRound(ctx: Context): void {
  const { state } = ctx;
  resolveBattle(ctx);
  state.winner = leader(ctx);
  if (state.winner !== null) {
    state.phase = 'over';
    ctx.emit({ type: 'gameWon', seat: state.winner });
    return;
  }
  state.round++;
  state.firstSeat = (state.firstSeat + 1) % state.players.length;
  startRound(ctx);
}

/** Passes the turn to the next player who still has something to do. */
export function advanceTurn(ctx: Context): void {
  const { state } = ctx;
  const count = state.players.length;
  state.manualCard = null;
  for (let step = 1; step <= count; step++) {
    const seat = (state.turn + step) % count;
    if (!playerAt(state, seat).done) {
      state.turn = seat;
      state.phase = 'place';
      return;
    }
  }
  state.trickQueue = seatsInOrder(state).filter((seat) => {
    const player = playerAt(state, seat);
    return player.trickOrder === 'ask' && player.tricks.length > 0 && isPresent(player.battle);
  });
  if (state.trickQueue.length) state.phase = 'tricks';
  else finishRound(ctx);
}

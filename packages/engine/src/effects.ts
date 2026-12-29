import { addTo } from './amounts.ts';
import { playerAt, type Context } from './context.ts';
import type { Amounts, SpecialEffect } from './pack.ts';
import { pick, shuffled } from './random.ts';
import type { Seat } from './state.ts';

export function drawCards(ctx: Context, seat: Seat, count: number): void {
  const player = playerAt(ctx.state, seat);
  for (let i = 0; i < count; i++) {
    if (!player.deck.length) {
      player.deck = shuffled(ctx.state, player.discard);
      player.discard = [];
    }
    const card = player.deck.pop();
    if (card === undefined) return;
    player.hand.push(card);
    ctx.revealed = true;
  }
}

/** Rewards that do more than add to a pile. To add one, name it in `SPECIAL_EFFECTS` and handle it here. */
const SPECIAL: Record<SpecialEffect, (ctx: Context, seat: Seat, n: number) => void> = {
  draw: drawCards,
  trick(ctx, seat, n) {
    const ids = Object.keys(ctx.pack.tricks);
    for (let i = 0; i < n; i++) playerAt(ctx.state, seat).tricks.push(pick(ctx.state, ids));
    ctx.revealed = true;
  },
  beast(ctx, seat, n) {
    playerAt(ctx.state, seat).battle.beast += n;
  },
};

function gainStanding(ctx: Context, seat: Seat, faction: string, n: number): void {
  const { rewardAt, reward } = ctx.settings.standing;
  const player = playerAt(ctx.state, seat);
  const before = player.standing[faction] ?? 0;
  addTo(player.standing, faction, n);
  if (before < rewardAt && before + n >= rewardAt) {
    gain(ctx, seat, reward);
    ctx.emit({ type: 'standingReward', seat, faction, gained: reward });
  }
}

/** Gives a player everything in `amounts`: resources, standing and special effects. */
export function gain(ctx: Context, seat: Seat, amounts: Amounts): void {
  for (const [key, n] of Object.entries(amounts)) {
    if (key in SPECIAL) SPECIAL[key as SpecialEffect](ctx, seat, n);
    else if (ctx.pack.factions.some((f) => f.id === key)) gainStanding(ctx, seat, key, n);
    else addTo(playerAt(ctx.state, seat).stores, key, n);
  }
}

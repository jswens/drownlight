import { takeOne } from './amounts.ts';
import { playerAt, type Context } from './context.ts';
import { gain } from './effects.ts';
import type { Amounts, Settings } from './pack.ts';
import type { BattlePieces, BattleRow, GameState, Seat } from './state.ts';

export const isPresent = (pieces: BattlePieces): boolean => pieces.crew > 0 || pieces.beast > 0;

/** Cannon and tricks only count for players who have someone there. */
export function strengthOf(settings: Settings, pieces: BattlePieces): number {
  if (!isPresent(pieces)) return 0;
  const { crew, beast, cannon } = settings.strength;
  return pieces.crew * crew + pieces.beast * beast + pieces.cannon * cannon + pieces.trick;
}

/** Everyone in the battle, strongest first. Ties go to whoever plays later in the round. */
export function rankBattle(
  settings: Settings,
  game: { firstSeat: Seat; players: readonly { battle: BattlePieces }[] },
): { seat: Seat; strength: number }[] {
  const order = (seat: Seat) => (seat - game.firstSeat + game.players.length) % game.players.length;
  return game.players
    .map((p, seat) => ({ seat, strength: strengthOf(settings, p.battle) }))
    .filter((row) => row.strength > 0)
    .sort((a, b) => b.strength - a.strength || order(b.seat) - order(a.seat));
}

/** What a place pays, after the leviathan rule. */
export function prizeFor(
  settings: Settings,
  places: readonly Amounts[],
  place: number,
  hasBeast: boolean,
): Amounts | null {
  const reward = places[place];
  if (!reward) return null;
  const { multiply, items } = settings.beastPrize;
  if (!hasBeast || multiply === 1) return reward;
  const limit = items === 'all' ? Infinity : items;
  return Object.fromEntries(Object.entries(reward).map(([key, n], i) => [key, i < limit ? n * multiply : n]));
}

export function playTrick(ctx: Context, seat: Seat, trick: string): void {
  const player = playerAt(ctx.state, seat);
  const strength = ctx.pack.tricks[trick]?.strength;
  if (strength === undefined || !takeOne(player.tricks, trick)) throw new Error(`Seat ${seat} does not hold ${trick}`);
  player.battle.trick += strength;
  ctx.emit({ type: 'trickPlayed', seat, trick, strength });
}

const placeOf = (ctx: Context, seat: Seat) => rankBattle(ctx.settings, ctx.state).findIndex((r) => r.seat === seat);

/** Carries out "play it if it wins a better place": the fewest tricks, strongest first, that move the player up. */
function followTrickOrder(ctx: Context, seat: Seat, places: number): void {
  const player = playerAt(ctx.state, seat);
  const before = placeOf(ctx, seat);
  if (player.trickOrder !== 'win' || before < 0) return;
  const strength = (id: string) => ctx.pack.tricks[id]?.strength ?? 0;
  const best = [...player.tricks].sort((a, b) => strength(b) - strength(a));
  for (let n = 1; n <= best.length; n++) {
    const extra = best.slice(0, n).reduce((total, id) => total + strength(id), 0);
    player.battle.trick += extra;
    const after = placeOf(ctx, seat);
    player.battle.trick -= extra;
    if (after < before && after < places) {
      for (const id of best.slice(0, n)) playTrick(ctx, seat, id);
      return;
    }
  }
}

export const seatsInOrder = (state: GameState): Seat[] =>
  state.players.map((_, i) => (state.firstSeat + i) % state.players.length);

export function resolveBattle(ctx: Context): void {
  const { state, settings } = ctx;
  const places = ctx.pack.prizes[state.prize]?.places ?? [];
  for (const seat of seatsInOrder(state)) followTrickOrder(ctx, seat, places.length);

  const rows = rankBattle(settings, state).map(({ seat, strength }, place): BattleRow => {
    const { battle } = playerAt(state, seat);
    const won = prizeFor(settings, places, place, battle.beast > 0);
    return {
      seat,
      strength,
      battle: { ...battle },
      won,
      multiplied: !!won && battle.beast > 0 && settings.beastPrize.multiply !== 1,
    };
  });
  state.lastBattle = { round: state.round, prize: state.prize, rows };
  rows.forEach(({ seat, won }, place) => {
    if (!won) return;
    gain(ctx, seat, won);
    ctx.emit({ type: 'prizeWon', seat, place, prize: state.prize, gained: won });
  });
}

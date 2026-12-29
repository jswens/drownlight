/** Seeded randomness (mulberry32). The state lives in the game, so the same seed and moves give the same game. */
export interface HasRng {
  rng: number;
}

function next(holder: HasRng): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randomInt = (holder: HasRng, below: number): number => Math.floor(next(holder) * below);

export function pick<T>(holder: HasRng, items: readonly T[]): T {
  const item = items[randomInt(holder, items.length)];
  if (item === undefined) throw new Error('Cannot pick from an empty list');
  return item;
}

export function shuffled<T>(holder: HasRng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(holder, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

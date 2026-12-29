import type { Amounts } from './pack.ts';

export const canAfford = (stores: Amounts, cost: Amounts): boolean =>
  Object.entries(cost).every(([key, n]) => (stores[key] ?? 0) >= n);

export function addTo(target: Amounts, key: string, n: number): void {
  target[key] = (target[key] ?? 0) + n;
}

export function sum(a: Amounts, b: Amounts): Amounts {
  const out = { ...a };
  for (const [key, n] of Object.entries(b)) addTo(out, key, n);
  return out;
}

/** Removes one copy of `item` from a list that may hold several. Returns whether it was there. */
export function takeOne(list: string[], item: string): boolean {
  const index = list.indexOf(item);
  if (index < 0) return false;
  list.splice(index, 1);
  return true;
}

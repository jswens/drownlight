import { recall, remember } from '../storage.ts';

/** The private links opened on this device, so a player can come back to a game without theirs. */
export interface KnownGame {
  id: string;
  token: string;
  name: string;
}

export const knownGames = (): KnownGame[] => recall<KnownGame[]>('games') ?? [];

export function rememberGame(game: KnownGame): void {
  remember('games', [game, ...knownGames().filter((g) => g.id !== game.id)].slice(0, 30));
}

import type { Theme, ThemeOverride } from '@drownlight/content';

/**
 * all:       names and pictures can be changed and are kept
 * names:     only names can be changed
 * temporary: changes work, but pictures last only until the page closes
 * locked:    a host key is needed first
 */
export type ThemeAccess = 'all' | 'names' | 'temporary' | 'locked';

/** Where names and pictures come from and are saved to. */
export interface ThemeStore {
  getTheme(): Theme;
  getAccess(): ThemeAccess;
  subscribe(listener: () => void): () => void;
  /** Saves one item's changes; an empty change restores the original. `picture` is a new one to upload with it. */
  save(key: string, change: ThemeOverride, picture: Blob | null): Promise<void>;
  /** Unlocks editing, for stores that ask for a host key. */
  unlock?(hostKey: string): void;
}

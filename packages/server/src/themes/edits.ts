import type { ThemeOverrides } from '@drownlight/content';

/** Where changes made in the app are kept: new names, and pictures. The theme's own files are never touched. */
export interface ThemeEdits {
  overrides(theme: string): Promise<ThemeOverrides>;
  /** Replaces the changes with what `change` makes of them. Two changes at once must not lose either. */
  update(theme: string, change: (overrides: ThemeOverrides) => ThemeOverrides): Promise<ThemeOverrides>;
  hasPicture(theme: string, file: string): Promise<boolean>;
  addPicture(theme: string, file: string, bytes: Uint8Array): Promise<void>;
  removePicture(theme: string, file: string): Promise<void>;
  /** Where browsers can fetch an uploaded picture, or null if it is one of this server's own files. */
  pictureUrl(theme: string, file: string): string | null;
}

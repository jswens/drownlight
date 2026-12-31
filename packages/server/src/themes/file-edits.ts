import type { ThemeOverrides } from '@drownlight/content';
import { loadOverrides } from '@drownlight/content/node';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ThemeEdits } from './edits.ts';

/** Saves changes beside the theme, as plain files you can also edit by hand. */
export class FileThemeEdits implements ThemeEdits {
  readonly #contentDir: string;

  constructor(contentDir: string) {
    this.#contentDir = contentDir;
  }

  #path = (theme: string, file: string) => join(this.#contentDir, 'themes', theme, file);

  async overrides(theme: string): Promise<ThemeOverrides> {
    return loadOverrides(this.#contentDir, theme);
  }

  async update(theme: string, change: (overrides: ThemeOverrides) => ThemeOverrides): Promise<ThemeOverrides> {
    const overrides = change(loadOverrides(this.#contentDir, theme));
    // Written to a temporary file first, so a crash can't leave half a file behind.
    const path = this.#path(theme, 'overrides.json');
    writeFileSync(`${path}.tmp`, `${JSON.stringify(overrides, null, 2)}\n`);
    renameSync(`${path}.tmp`, path);
    return overrides;
  }

  async hasPicture(theme: string, file: string): Promise<boolean> {
    return existsSync(this.#path(theme, file));
  }

  async addPicture(theme: string, file: string, bytes: Uint8Array): Promise<void> {
    mkdirSync(dirname(this.#path(theme, file)), { recursive: true });
    writeFileSync(this.#path(theme, file), bytes);
  }

  async removePicture(theme: string, file: string): Promise<void> {
    rmSync(this.#path(theme, file), { force: true });
  }

  pictureUrl(): null {
    return null;
  }
}

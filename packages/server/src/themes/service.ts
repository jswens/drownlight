import { Theme, THEME_KEY, THEME_OVERRIDE, type ThemeNames, type ThemeOverrides } from '@drownlight/content';
import { listThemes, loadThemeItems } from '@drownlight/content/node';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AppError } from '../errors.ts';
import type { ThemeEdits } from './edits.ts';

/** Picture types by their first bytes. SVG is left out on purpose: an uploaded one could carry scripts. */
const SIGNATURES: [ext: string, matches: (b: Uint8Array) => boolean][] = [
  ['png', (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ['jpg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['gif', (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38],
  [
    'webp',
    (b) => Buffer.from(b.subarray(0, 4)).toString() === 'RIFF' && Buffer.from(b.subarray(8, 12)).toString() === 'WEBP',
  ],
];

const artFile = (override: ThemeOverrides[string] | undefined) =>
  typeof override?.art === 'string' ? override.art : override?.art?.file;

/** The names `addPicture` gives. */
const UPLOAD = /^uploads\/[0-9a-f]{24}\.(png|jpg|gif|webp)$/;

/** Reads themes, and checks changes made in the app before they are saved. */
export class ThemeService {
  readonly #contentDir: string;
  readonly #edits: ThemeEdits;

  constructor(contentDir: string, edits: ThemeEdits) {
    this.#contentDir = contentDir;
    this.#edits = edits;
  }

  #dir(id: string): string {
    if (!listThemes(this.#contentDir).includes(id)) throw new AppError('notFound', 'There is no such theme.');
    return join(this.#contentDir, 'themes', id);
  }

  async load(id: string): Promise<Theme> {
    return new Theme(loadThemeItems(this.#contentDir, id), await this.overrides(id), (file) => file);
  }

  async overrides(id: string): Promise<ThemeOverrides> {
    this.#dir(id);
    return this.#edits.overrides(id);
  }

  /** Where an uploaded picture is, if it isn't among this server's own files. */
  pictureUrl(id: string, file: string): string | null {
    return UPLOAD.test(file) ? this.#edits.pictureUrl(id, file) : null;
  }

  /** Saves one item's changes. An empty change goes back to the original. Pictures no longer used are removed. */
  async setOverride(id: string, key: string, change: unknown): Promise<ThemeOverrides> {
    const dir = this.#dir(id);
    const override = THEME_OVERRIDE.safeParse(change);
    if (!THEME_KEY.safeParse(key).success || !override.success)
      throw new AppError('badRequest', 'That is not a valid name or picture.');
    const file = artFile(override.data);
    if (file && !existsSync(join(dir, file)) && !(await this.#edits.hasPicture(id, file)))
      throw new AppError('badRequest', 'That picture was not uploaded.');

    let previous: string | undefined;
    const overrides = await this.#edits.update(id, (current) => {
      previous = artFile(current[key]);
      const { [key]: _, ...others } = current;
      return Object.keys(override.data).length ? { ...others, [key]: override.data } : others;
    });
    if (previous?.startsWith('uploads/') && !Object.values(overrides).some((o) => artFile(o) === previous))
      await this.#edits.removePicture(id, previous);
    return overrides;
  }

  /** Changes the wording of many items at once and leaves their pictures alone. What matches the original isn't kept. */
  async setNames(id: string, names: ThemeNames): Promise<ThemeOverrides> {
    this.#dir(id);
    const base = loadThemeItems(this.#contentDir, id);
    return this.#edits.update(id, (current) => {
      const changed = Object.entries(names).map(([key, wording]) => {
        const merged = Object.entries({ ...current[key], ...wording });
        const kept = merged.filter(([part, value]) => value && value !== base[key]?.[part as keyof typeof wording]);
        return [key, Object.fromEntries(kept)] as const;
      });
      return Object.fromEntries(
        Object.entries({ ...current, ...Object.fromEntries(changed) }).filter(([, item]) => Object.keys(item).length),
      );
    });
  }

  /** Stores a picture under a name made from its content, and returns its path inside the theme. */
  async addPicture(id: string, bytes: Uint8Array): Promise<string> {
    this.#dir(id);
    const ext = SIGNATURES.find(([, matches]) => matches(bytes))?.[0];
    if (!ext) throw new AppError('badRequest', 'Use a JPG, PNG, WebP or GIF picture.');
    const file = `uploads/${createHash('sha256').update(bytes).digest('hex').slice(0, 24)}.${ext}`;
    await this.#edits.addPicture(id, file, bytes);
    return file;
  }
}

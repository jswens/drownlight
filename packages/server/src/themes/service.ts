import { Theme, THEME_KEY, THEME_OVERRIDE, type ThemeOverrides } from '@drownlight/content';
import { listThemes, loadOverrides, loadThemeItems } from '@drownlight/content/node';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppError } from '../errors.ts';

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

/** Reads themes and saves changes made in the app to the same folder, as plain files you can also edit by hand. */
export class ThemeService {
  readonly #contentDir: string;

  constructor(contentDir: string) {
    this.#contentDir = contentDir;
  }

  #dir(id: string): string {
    if (!listThemes(this.#contentDir).includes(id)) throw new AppError('notFound', 'There is no such theme.');
    return join(this.#contentDir, 'themes', id);
  }

  load(id: string): Theme {
    this.#dir(id);
    return new Theme(loadThemeItems(this.#contentDir, id), loadOverrides(this.#contentDir, id), (file) => file);
  }

  /** Saves one item's changes. An empty change goes back to the original. Pictures no longer used are removed. */
  setOverride(id: string, key: string, change: unknown): ThemeOverrides {
    const dir = this.#dir(id);
    const override = THEME_OVERRIDE.safeParse(change);
    if (!THEME_KEY.safeParse(key).success || !override.success)
      throw new AppError('badRequest', 'That is not a valid name or picture.');
    const file = artFile(override.data);
    if (file && !existsSync(join(dir, file))) throw new AppError('badRequest', 'That picture was not uploaded.');

    const overrides = loadOverrides(this.#contentDir, id);
    const previous = artFile(overrides[key]);
    if (Object.keys(override.data).length) overrides[key] = override.data;
    else delete overrides[key];
    this.#save(dir, overrides);
    if (previous?.startsWith('uploads/') && !Object.values(overrides).some((o) => artFile(o) === previous))
      rmSync(join(dir, previous), { force: true });
    return overrides;
  }

  /** Stores a picture under a name made from its content, and returns its path inside the theme. */
  addPicture(id: string, bytes: Uint8Array): string {
    const dir = this.#dir(id);
    const ext = SIGNATURES.find(([, matches]) => matches(bytes))?.[0];
    if (!ext) throw new AppError('badRequest', 'Use a JPG, PNG, WebP or GIF picture.');
    const file = `uploads/${createHash('sha256').update(bytes).digest('hex').slice(0, 24)}.${ext}`;
    mkdirSync(join(dir, 'uploads'), { recursive: true });
    writeFileSync(join(dir, file), bytes);
    return file;
  }

  /** Written to a temporary file first, so a crash can't leave half a file behind. */
  #save(dir: string, overrides: ThemeOverrides): void {
    const path = join(dir, 'overrides.json');
    writeFileSync(`${path}.tmp`, `${JSON.stringify(overrides, null, 2)}\n`);
    renameSync(`${path}.tmp`, path);
  }
}

import { changePack, ContentError, parsePack, withEdits, type PackEdits } from '@drownlight/content';
import { checkTheme, listPacks, listThemes, loadPack, loadPackFiles } from '@drownlight/content/node';
import type { GamePack } from '@drownlight/engine';
import type { PackRules, ServerInfo } from '@drownlight/protocol';
import { AppError } from '../errors.ts';
import type { PackEditStore } from './edits.ts';

/** Every game carries a copy of its rules, and Firestore holds at most 1 MB for a game. */
const MAX_PACK = 400_000;

/** Reads the rules for new games, and checks changes made in the app before they are saved. */
export class PackService {
  readonly #contentDir: string;
  readonly #edits: PackEditStore;
  readonly #log: (message: string) => void;

  constructor(contentDir: string, edits: PackEditStore, log: (message: string) => void = console.warn) {
    this.#contentDir = contentDir;
    this.#edits = edits;
    this.#log = log;
  }

  #check(id: string): void {
    if (!listPacks(this.#contentDir).includes(id)) throw new AppError('notFound', 'There are no such rules.');
  }

  /**
   * The rules a new game gets. A new version of the files may not fit the changes made to an older one.
   * Then the files are used as they are, so games can still be made, and the host's window says what is wrong.
   */
  async load(id: string): Promise<GamePack> {
    this.#check(id);
    try {
      return parsePack(withEdits(loadPackFiles(this.#contentDir, id), await this.#edits.get(id)));
    } catch (error) {
      if (!(error instanceof ContentError)) throw error;
      this.#log(`Changes made to ${id} in the app are not used. ${error.message}`);
      return loadPack(this.#contentDir, id);
    }
  }

  /** The files and the changes, apart, so the host can see and undo what was changed. */
  async rules(id: string): Promise<PackRules> {
    this.#check(id);
    return { files: loadPackFiles(this.#contentDir, id), edits: await this.#edits.get(id) };
  }

  /** Saves all of a change or none of it. */
  async change(id: string, change: PackEdits): Promise<PackRules> {
    this.#check(id);
    const files = loadPackFiles(this.#contentDir, id);
    try {
      const edits = await this.#edits.update(id, (before) => {
        const after = changePack(files, before, change);
        if (Buffer.byteLength(JSON.stringify(withEdits(files, after))) > MAX_PACK)
          throw new AppError('tooLarge', 'That is more than one game can hold. Remove some cards first.');
        return after;
      });
      return { files, edits };
    } catch (error) {
      if (!(error instanceof ContentError)) throw error;
      throw new AppError('badRequest', `The game would not work like that: ${error.problems[0]}`, error.problems);
    }
  }

  /**
   * The packs and themes a new game can use. Themes with something missing are left out.
   * Items added in the app don't count as missing: they show under their id until they are named.
   */
  async info(): Promise<ServerInfo> {
    const themes = listThemes(this.#contentDir);
    return {
      packs: await Promise.all(
        listPacks(this.#contentDir).map(async (id) => {
          const original = loadPack(this.#contentDir, id);
          return {
            id,
            pack: await this.load(id),
            themes: themes.filter((theme) => !checkTheme(this.#contentDir, theme, original).length),
          };
        }),
      ),
    };
  }
}

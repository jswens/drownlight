import type { PackEdits } from '@drownlight/content';
import { loadPackEdits } from '@drownlight/content/node';
import { join } from 'node:path';
import { writeJson } from '../write-json.ts';
import type { PackEditStore } from './edits.ts';

/** Saves changes beside the pack, in `edits.json`. */
export class FilePackEdits implements PackEditStore {
  readonly #contentDir: string;

  constructor(contentDir: string) {
    this.#contentDir = contentDir;
  }

  async get(pack: string): Promise<PackEdits> {
    return loadPackEdits(this.#contentDir, pack);
  }

  async update(pack: string, change: (edits: PackEdits) => PackEdits): Promise<PackEdits> {
    const edits = change(loadPackEdits(this.#contentDir, pack));
    writeJson(join(this.#contentDir, 'packs', pack, 'edits.json'), edits);
    return edits;
  }
}

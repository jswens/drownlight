import type { PackEdits } from '@drownlight/content';

/** Where rules changed in the app are kept. The pack's own files are never touched. */
export interface PackEditStore {
  get(pack: string): Promise<PackEdits>;
  /**
   * Replaces the changes with what `change` makes of them. Two changes at once must not lose either.
   * If `change` throws, nothing is saved.
   */
  update(pack: string, change: (edits: PackEdits) => PackEdits): Promise<PackEdits>;
}

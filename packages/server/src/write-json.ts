import { renameSync, writeFileSync } from 'node:fs';

/** Written to a temporary file first, so a crash can't leave half a file behind. */
export function writeJson(path: string, value: unknown): void {
  writeFileSync(`${path}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${path}.tmp`, path);
}

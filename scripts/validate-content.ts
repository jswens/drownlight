/** Checks every pack and theme, and refreshes the JSON schemas that give editors completion. Run after editing content. */
import { FILES, THEME_FILE } from '@drownlight/content';
import { checkTheme, listPacks, listThemes, loadEditedPack, loadPack } from '@drownlight/content/node';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const contentDir = process.env.CONTENT_DIR ?? join(import.meta.dirname, '..', 'content');
let failed = false;

const report = (name: string, run: () => string[]) => {
  let problems: string[];
  try {
    problems = run();
  } catch (error) {
    problems = [(error as Error).message];
  }
  console.log(problems.length ? `✗ ${name}\n${problems.map((p) => `  ${p}`).join('\n')}` : `✓ ${name}`);
  failed ||= problems.length > 0;
};

for (const id of listPacks(contentDir)) {
  report(`pack ${id}`, () => (loadPack(contentDir, id), []));
  report(`pack ${id} with changes made in the app`, () => (loadEditedPack(contentDir, id), []));
  if (listThemes(contentDir).includes(id))
    report(`theme ${id}`, () => checkTheme(contentDir, id, loadPack(contentDir, id)));
}

const schemaDir = join(contentDir, 'schema');
mkdirSync(schemaDir, { recursive: true });
for (const [name, schema] of Object.entries({ ...FILES, theme: THEME_FILE })) {
  writeFileSync(
    join(schemaDir, `${name}.schema.json`),
    `${JSON.stringify(z.toJSONSchema(schema, { io: 'input' }), null, 2)}\n`,
  );
}
process.exitCode = failed ? 1 : 0;

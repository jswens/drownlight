import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';

/** Which of our packages each one may use. Keeps the rules free of screens and servers. */
const ALLOWED: Record<string, string[]> = {
  engine: [],
  bots: ['engine'],
  content: ['engine'],
  protocol: ['engine', 'content'],
  server: ['engine', 'content', 'bots', 'protocol'],
  web: ['engine', 'content', 'bots', 'protocol'],
};

it('packages only use the ones below them', () => {
  const root = join(import.meta.dirname, '../..');
  for (const [name, allowed] of Object.entries(ALLOWED)) {
    for (const file of globSync(`${name}/src/**/*.{ts,tsx}`, { cwd: root })) {
      const source = readFileSync(join(root, file), 'utf8');
      for (const [, used] of source.matchAll(/from '@drownlight\/([a-z]+)/g))
        assert.ok(allowed.includes(used!), `${file} uses ${used}`);
      if (name === 'engine') assert.doesNotMatch(source, /from '(?!\.)/, `${file} uses something outside the engine`);
    }
  }
});

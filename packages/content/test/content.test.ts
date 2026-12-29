import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ContentError, describeEvent, PACK_FILES, parsePack, Theme, type PackFile } from '../src/index.ts';
import { checkTheme, listPacks, loadPack, loadThemeItems } from '../src/node.ts';

const contentDir = join(import.meta.dirname, '../../../content');
const pack = loadPack(contentDir, 'drownlight');
const theme = new Theme(loadThemeItems(contentDir, 'drownlight'), {}, (file) => `/x/${file}`);
const rawFiles = () => Object.fromEntries(PACK_FILES.map((name) =>
  [name, JSON.parse(readFileSync(join(contentDir, 'packs/drownlight', `${name}.json`), 'utf8'))])) as Record<PackFile, any>;

describe('content that ships with the project', () => {
  it('is valid and complete', () => {
    for (const id of listPacks(contentDir)) assert.deepEqual(checkTheme(contentDir, id, loadPack(contentDir, id)), []);
  });
});

describe('pack validation', () => {
  const problemsWith = (change: (files: Record<PackFile, any>) => void): string => {
    const files = rawFiles();
    change(files);
    try {
      parsePack(files);
    } catch (error) {
      assert.ok(error instanceof ContentError);
      return error.message;
    }
    return '';
  };

  it('says where a typo is', () => {
    assert.match(problemsWith((f) => (f.cards['storm-pilot'].gain = { cruw: 1 })), /cards\.json storm-pilot\.gain: "cruw" is not a reward/);
    assert.match(problemsWith((f) => (f.cards['storm-pilot'].flag = ['sea'])), /cards\.json storm-pilot: .*flag/);
    assert.match(problemsWith((f) => (f.game.start.deck = { nobody: 1 })), /start\.deck: "nobody" is not a card/);
    assert.match(problemsWith((f) => (f.game.variants[0].default = 'maybe')), /beast-prize default: "maybe"/);
  });

  it('accepts a new card, resource and faction without code changes', () => {
    assert.equal(problemsWith((f) => {
      f.game.resources.push('amber');
      f.game.factions.push({ id: 'smugglers', standing: true });
      f.cards['amber-trader'] = { flags: ['smugglers'], gain: { amber: 2, smugglers: 1 }, cost: 3, copies: 2 };
      f.spaces.cove = { flag: 'smugglers', gain: { coin: 1 }, needs: { smugglers: 1 } };
    }), '');
  });
});

describe('Theme', () => {
  const renamed = theme.with({ 'resource.beast': { name: 'giant eel' }, 'word.captain': { name: 'envoy', plural: 'envoys' } });

  it('fills in names, plurals and quantities', () => {
    assert.equal(theme.text('{word.captain*2} and {word.captain*1}'), '2 captains and 1 captain');
    assert.equal(theme.text('{word.harbour+} are {word.harbour}s'), 'Harbours are harbours');
    assert.equal(renamed.text('A {resource.beast}, {resource.beast*2}, {word.captain*3}'), 'A giant eel, 2 giant eel, 3 envoys');
  });

  it('puts custom pictures in front of the originals', () => {
    const custom = theme.with({ 'card.bosun': { art: { file: 'uploads/a.jpg', x: 10, y: 20, zoom: 2 } } });
    assert.deepEqual(custom.picture('card.bosun'), { src: '/x/uploads/a.jpg', x: 10, y: 20, zoom: 2, custom: true });
    assert.equal(custom.originalSrc('card.bosun'), '/x/art/card-bosun.svg');
  });

  it('describes events with current names', () => {
    const event = { id: 1, round: 1, type: 'placed', seat: 0, space: 'bell-trench', card: 'bell-ringer', crew: 0, beast: 1 } as const;
    assert.equal(describeEvent(pack, renamed, ['A'], event), 'took Bell trench and brought 1 giant eel');
  });
});

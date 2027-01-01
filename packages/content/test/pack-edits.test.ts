import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  changePack, comparePacks, packToJson, parsePack, readImport, RULE_FIELDS, settingsToCsv, TABLE_FIELDS, TABLES, tableToCsv, Theme, withEdits,
  type PackEdits,
} from '../src/index.ts';
import { loadPack, loadPackFiles, loadThemeItems } from '../src/node.ts';

const contentDir = join(import.meta.dirname, '../../../content');
const files = loadPackFiles(contentDir, 'drownlight');
const pack = loadPack(contentDir, 'drownlight');
const theme = new Theme(loadThemeItems(contentDir, 'drownlight'), {}, (file) => file);
const smuggler = { flags: ['toll'], gain: { coin: 1 }, cost: 3, copies: 2 };
const after = (edits: PackEdits) => parsePack(withEdits(files, edits));

describe('changes to a pack', () => {
  it('adds, changes and removes without touching anything else', () => {
    const edits = changePack(files, {}, { cards: { smuggler, 'siren-song': null }, settings: { winAt: 12 } });
    const changed = after(edits);
    assert.equal(changed.cards.smuggler!.cost, 3);
    assert.equal(changed.cards['siren-song'], undefined);
    assert.deepEqual(changed.settings, { ...pack.settings, winAt: 12 });
    assert.deepEqual(Object.keys(edits).sort(), ['cards', 'settings']);
    assert.deepEqual(changed.spaces, pack.spaces);
  });

  it('keeps nothing once a change is undone', () => {
    const edits = changePack(files, {}, { cards: { smuggler, bosun: null }, game: { start: { ...pack.start, deck: { clerk: 5 } } } });
    const undo = comparePacks(after(edits), pack);
    assert.deepEqual(changePack(files, edits, undo), {});
  });

  it('notices a new order of rewards, which decides what a beast doubles', () => {
    const { renown, coin } = pack.prizes['gilded-barge']!.places[0]!;
    const places = [{ coin, renown }, ...pack.prizes['gilded-barge']!.places.slice(1)];
    assert.ok(changePack(files, {}, { prizes: { 'gilded-barge': { places } } } as PackEdits).prizes);
  });

  it('refuses a change that breaks the game', () => {
    const refuse = (change: PackEdits, why: RegExp) => assert.throws(() => changePack(files, {}, change), why);
    refuse({ cards: { deckhand: null } }, /start\.deck: "deckhand" is not a card/);
    refuse({ cards: { smuggler: { ...smuggler, copies: 20000 } } }, /smuggler\.copies/);
    refuse({ game: { players: { min: 4, max: 2 } } }, /min is more than max/);
    refuse({ settings: { winAt: null } }, /settings\.winAt/);
    assert.throws(() => parsePack({ ...files, cards: { ...(files.cards as object), 'Bad id': smuggler } }), /Bad id: use lower-case/);
  });
});

describe('the host’s fields', () => {
  it('cover every setting and every part of an item', () => {
    const leaves = (value: unknown, path: string, known: string[]): string[] =>
      known.includes(path) || typeof value !== 'object' || !value ? [path] : Object.entries(value).flatMap(([k, v]) => leaves(v, `${path}.${k}`, known));
    const rules = RULE_FIELDS.flatMap((g) => g.fields.map((f) => `.${f.path.join('.')}`));
    const { settings, players, start } = pack;
    assert.deepEqual([...new Set(leaves({ settings, players, start }, '', rules))].sort(), rules.toSorted());
    for (const table of TABLES) {
      const known = TABLE_FIELDS[table].map((f) => `.${f.path.join('.')}`);
      for (const item of Object.values(pack[table])) for (const leaf of leaves(item, '', known)) assert.ok(known.includes(leaf), `${table}${leaf}`);
    }
  });
});

describe('import', () => {
  const read = (text: string) => readImport(text, pack, theme);

  it('reads back everything that can be downloaded, with nothing changed', () => {
    for (const text of [packToJson(pack, theme), settingsToCsv(pack, theme), ...TABLES.map((t) => tableToCsv(pack, theme, t))]) {
      const { change, problems, warnings } = read(text);
      assert.deepEqual([problems, warnings], [[], []], text.slice(0, 80));
      assert.deepEqual(changePack(files, {}, change), {});
    }
  });

  it('adds cards pasted from a spreadsheet, by id or by name', () => {
    const { change, names, problems } = read([
      'Name\tFlags\tCost\tCopies\tGain\tSway\tText',
      'Night Smuggler\tOpen sea, toll\t3\t2\t2 coin; extra card\t1\t"Say ""boo"", then\nhide"',
      'Bosun\tsea lamp\t\t\tcrew: 2\t\t',
    ].join('\r\n'));
    assert.deepEqual(problems, []);
    const { cards } = after(changePack(files, {}, change));
    assert.deepEqual(cards['night-smuggler'], {
      flags: ['sea', 'toll'], gain: { coin: 2, draw: 1 }, reveal: { sway: 1, cannon: 0 }, cost: 3, copies: 2, manual: false, homebrew: false,
    });
    assert.deepEqual(names['card.night-smuggler'], { name: 'Night Smuggler', text: 'Say "boo", then\nhide' });
    // A column left out keeps its value; an empty cell clears it.
    assert.deepEqual(cards.bosun!.reveal, { sway: 0, cannon: 1 });
    assert.deepEqual(cards.bosun!.gain, { crew: 2 });
  });

  it('reads the other lists and the settings', () => {
    assert.deepEqual(read('id;strength\nfog-bank;5').change, { tricks: { 'fog-bank': { strength: 5 } } });
    assert.deepEqual(read('id,place1,place2,place3\nlast-ferry,renown 3,,coin 1').change.prizes, {
      'last-ferry': { places: [{ renown: 3 }, {}, { coin: 1 }] },
    });
    const { change } = read('setting,value\nwinAt,12\nstart.deck,Bosun 3; clerk 7');
    assert.deepEqual(change, { settings: { winAt: 12 }, game: { start: { ...pack.start, deck: { bosun: 3, clerk: 7 } } } });
  });

  it('reads the files in content/ as they are, and parts of them', () => {
    for (const [name, file] of Object.entries(files)) {
      const { change, problems } = read(JSON.stringify(file));
      assert.deepEqual(problems, [], name);
      assert.ok(change[name as keyof PackEdits], name);
      assert.deepEqual(changePack(files, {}, change), {});
    }
    assert.deepEqual(read('{"settings":{"strength":{"crew":2,"beast":4,"cannon":1}}}').change.settings, { strength: { crew: 2, beast: 4, cannon: 1 } });
    const withName = read('{"smuggler":{"flags":["sea"],"name":"Smuggler"}}');
    assert.deepEqual([withName.change, withName.names], [{ cards: { smuggler: { flags: ['sea'] } } }, { 'card.smuggler': { name: 'Smuggler' } }]);
  });

  it('says which row is wrong', () => {
    const { problems } = read('id,flags,cost\na,sea,lots\nb,moon,1\na,sea,1\n,sea,1');
    assert.match(problems.join('\n'), /Row 2 \(a\), cost: "lots" is not a whole number/);
    assert.match(problems.join('\n'), /Row 3 \(b\), flags: "moon" is not a faction \(lamp, toll, choir, sea\)/);
    assert.match(problems.join('\n'), /Row 4 \(a\): "a" is in the file twice/);
    assert.match(problems.join('\n'), /Row 5: it needs an id or a name/);
    for (const text of ['', 'hello', '{"a":', '[1]', '{"wat":1}']) assert.ok(read(text).problems.length, text);
  });

  it('warns about what is probably a slip', () => {
    const warnings = (text: string) => read(text).warnings.join('\n');
    assert.match(warnings('id,flags,cost,artist\na,sea,3,Ines'), /"artist" isn’t used[^]*no copies/);
    assert.match(warnings('setting,value\nclosedSpacesPerRound,2'), /no effect.*Closed harbour mode/);
  });
});

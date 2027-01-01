import type { GamePack } from '@drownlight/engine';
import { writeCsv } from './csv.ts';
import { getAt, RULE_FIELDS, TABLE_FIELDS, themeKind, type Field, type Table } from './pack-fields.ts';
import { requiredKeys, type ThemeNames } from './theme-schema.ts';
import type { Theme } from './theme.ts';

/** Writes rules out in the forms `pack-import.ts` reads, so a download can be changed and brought back. */

function cellOf(field: Field, value: unknown): string {
  if (value === undefined) return '';
  switch (field.kind) {
    case 'yesNo':
      return value ? 'yes' : '';
    case 'ids':
      return (value as string[]).join('; ');
    case 'amounts':
      return Object.entries(value as Record<string, number>).map(([id, n]) => `${id} ${n}`).join('; ');
    default:
      return String(value);
  }
}

/** One row per item. */
export function tableToCsv(pack: GamePack, theme: Theme, table: Table): string {
  const fields = TABLE_FIELDS[table];
  const withText = table === 'cards';
  return writeCsv([
    ['id', 'name', ...fields.map((f) => f.column), ...(withText ? ['text'] : [])],
    ...Object.entries(pack[table]).map(([id, item]) => {
      const { name, text = '' } = theme.item(`${themeKind(table)}.${id}`);
      return [id, name, ...fields.map((f) => cellOf(f, getAt(item, f.path))), ...(withText ? [text] : [])];
    }),
  ]);
}

/** One row per setting. */
export const settingsToCsv = (pack: GamePack, theme: Theme): string => writeCsv([
  ['setting', 'value', 'what it is'],
  ...RULE_FIELDS.flatMap(({ fields }) => fields.map((f) =>
    [f.column, f.kind === 'yesNo' ? (getAt(pack, f.path) ? 'yes' : 'no') : cellOf(f, getAt(pack, f.path)), theme.text(f.label)])),
]);

/** All the rules and names in one file, shaped like the files in `content/`. */
export function packToJson(pack: GamePack, theme: Theme): string {
  const { cards, spaces, prizes, tricks, ...game } = pack;
  const names: ThemeNames = Object.fromEntries(requiredKeys(pack).map((key) => {
    const { art: _, ...wording } = theme.item(key);
    return [key, wording];
  }));
  return `${JSON.stringify({ game, cards, spaces, prizes, tricks, names }, null, 2)}\n`;
}

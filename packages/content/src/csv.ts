/** Reads and writes spreadsheets saved as text, or copied out of one. */

/** Copied cells are separated by tabs; saved files by commas, or by semicolons in some countries. */
function separatorOf(text: string): string {
  const heading = text.slice(0, text.search(/[\r\n]|$/));
  const count = (s: string) => heading.split(s).length;
  return ['\t', ';', ','].reduce((best, s) => (count(s) > count(best) ? s : best), ',');
}

/** Rows of cells. Each row knows its line in the spreadsheet; empty rows are left out. */
export function readCsv(input: string): { line: number; cells: string[] }[] {
  const text = input.replace(/^\uFEFF/, '').replace(/^(\s*\n)+/, '');
  const separator = separatorOf(text);
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    rows.at(-1)!.push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      cell = '';
      quoted = true;
    } else if (c === separator) endCell();
    else if (c === '\n') {
      endCell();
      rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  endCell();
  return rows.map((cells, i) => ({ line: i + 1, cells })).filter(({ cells }) => cells.some(Boolean));
}

const quote = (cell: string) => (/[",;\t\r\n]|^\s|\s$/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);
export const writeCsv = (rows: readonly (readonly string[])[]): string =>
  rows.map((cells) => `${cells.map(quote).join(',')}\r\n`).join('');

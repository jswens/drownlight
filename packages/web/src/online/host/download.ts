/** Saves text as a file in the player's downloads. */
export function download(name: string, text: string): void {
  const csv = name.endsWith('.csv');
  // Excel needs the mark at the start to read accents right.
  const file = new Blob([csv ? `\uFEFF${text}` : text], { type: csv ? 'text/csv' : 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

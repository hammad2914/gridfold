/** Tab-separated text, the format spreadsheets put on the clipboard. */
export function toTsv(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => (/[\t\n\r"]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell))
        .join('\t')
    )
    .join('\n');
}

/** Reads tab-separated text, including quoted cells that hold tabs or line breaks. */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let i = 0;
  const n = text.length;
  let cellStart = true;

  while (i < n) {
    const ch = text[i]!;
    if (cellStart && ch === '"') {
      // Quoted cell: runs to the closing quote; "" is a literal quote.
      i++;
      while (i < n) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        cell += text[i];
        i++;
      }
      cellStart = false;
      continue;
    }
    if (ch === '\t') {
      row.push(cell);
      cell = '';
      cellStart = true;
      i++;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      cellStart = true;
      i++;
      continue;
    }
    cell += ch;
    cellStart = false;
    i++;
  }
  // A trailing line break does not start another row.
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function toCsv(rows: string[][], separator = ','): string {
  const escaped = separator.replace(/[-.*+?^$(){}|[\]\\]/g, '\\$&');
  const needsQuote = new RegExp('["\\n\\r' + escaped + ']|^\\s|\\s$');
  return rows
    .map((row) =>
      row.map((cell) => (needsQuote.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(separator)
    )
    .join('\r\n');
}

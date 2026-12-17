/**
 * Reads a pasted list or a spreadsheet saved as CSV as links to make. Pure. People
 * paste what they have, so it takes "name, url", "url, name", just addresses, or
 * columns with headings, split by commas, semicolons or tabs.
 */
export interface BulkRow {
  /** Where it was in the text, counting from 1. */
  line: number;
  name: string;
  /** As written: it may not be an address at all. */
  url: string;
  /** The short link they asked for; empty when they didn't. */
  slug: string;
}

const ADDRESS = /^(https?:\/\/\S+|[^\s/@:]+\.[a-z]{2,}(:\d+)?([/?#]\S*)?)$/i;

/** What a heading is for. "Short link" comes first: it's a kind of link too. */
const HEADINGS = {
  slug: /\b(short|slug|ending|code)\b/i,
  url: /\b(url|link|destination|address|website|page|goes to)\b/i,
  name: /\b(name|label|title|description)\b/i,
};

export function parseBulkRows(text: string): BulkRow[] {
  const rows = splitCells(text).filter((r) => r.cells.some(Boolean));
  const columns = rows[0] && headingsIn(rows[0].cells);
  return (columns ? rows.slice(1) : rows).map(({ line, cells }) => {
    const { name, url, slug } = columns
      ? { name: cells[columns.name] ?? '', url: cells[columns.url] ?? '', slug: cells[columns.slug] ?? '' }
      : guess(cells);
    return { line, name, url, slug: slug.toLowerCase() };
  });
}

/** Which column is which, when the first row is headings. */
function headingsIn(cells: string[]): { name: number; url: number; slug: number } | null {
  if (cells.some((c) => ADDRESS.test(c))) return null;
  const slug = cells.findIndex((c) => HEADINGS.slug.test(c));
  const url = cells.findIndex((c, i) => i !== slug && HEADINGS.url.test(c));
  const name = cells.findIndex((c, i) => i !== slug && i !== url && HEADINGS.name.test(c));
  // One word like "page" alone could be someone's unfinished row.
  return url >= 0 && (name >= 0 || slug >= 0 || /^(url|link)s?$/i.test(cells[url]!)) ? { name, url, slug } : null;
}

/** Around the address: the name before it, or after it when nothing is. */
function guess(cells: string[]): { name: string; url: string; slug: string } {
  const at = cells.findIndex((c) => ADDRESS.test(c));
  if (at < 0) return { name: cells[0] ?? '', url: cells[1] ?? '', slug: '' };
  const url = cells[at]!;
  const after = cells.slice(at + 1);
  return at > 0
    ? { name: cells.slice(0, at).filter(Boolean).join(', '), url, slug: after[0] ?? '' }
    : { name: after[0] ?? '', url, slug: after[1] ?? '' };
}

/** Cells in "quotes" may hold commas, line breaks and doubled quotes. */
function splitCells(raw: string): { line: number; cells: string[] }[] {
  const text = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const first = text.trimStart().split('\n', 1)[0]!;
  const comma = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';

  const rows: { line: number; cells: string[] }[] = [];
  let line = 1;
  let row = { line, cells: [] as string[] };
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.cells.push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '\n') line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (c === comma) endCell();
    else if (c === '\n') {
      endCell();
      rows.push(row);
      row = { line, cells: [] };
    } else cell += c;
  }
  endCell();
  rows.push(row);
  return rows;
}

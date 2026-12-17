/** Reading the people someone pasted or exported from somewhere else. */
import { SOCIAL_KEYS, type SocialKey } from '@server/modules/signatures/content';
import { csvFile } from '@shared/lib/files';

export interface Imported extends Partial<Record<SocialKey, string>> {
  email: string;
  fullName?: string;
  jobTitle?: string;
  department?: string;
  phone?: string;
  mobile?: string;
}

/** "Leo Marsh <leo@shop.com>, ava@shop.com" → two people. Each address once, in the order they came. */
export function readPasted(text: string): Imported[] {
  const found = new Map<string, Imported>();
  for (const part of text.split(/[,;\n\r\t]+/)) {
    const named = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(part);
    const pieces = named ? [named[2]!] : part.trim().split(/\s+/);
    for (const piece of pieces) {
      const email = piece.trim().toLowerCase();
      if (email && !found.has(email)) found.set(email, { email, ...(named?.[1] && { fullName: named[1].trim().slice(0, 80) }) });
    }
  }
  return [...found.values()];
}

const COLUMNS = ['fullName', 'jobTitle', 'department', 'email', 'mobile', 'phone', ...SOCIAL_KEYS] as const;
type Column = (typeof COLUMNS)[number];

/** Other names a column goes by in lists people already have, without spaces and capitals. */
const ALSO: Partial<Record<Column, string[]>> = {
  fullName: ['name', 'employee', 'employeename', 'person', 'contact'],
  jobTitle: ['title', 'role', 'position', 'job'],
  department: ['team', 'dept'],
  email: ['emailaddress', 'workemail', 'mail'],
  mobile: ['mobilenumber', 'cell', 'cellphone', 'mobilephone'],
  phone: ['phonenumber', 'telephone', 'tel', 'officephone', 'workphone'],
  twitter: ['x'],
};
const LONGEST: Partial<Record<Column, number>> = { fullName: 80, jobTitle: 80, department: 80, email: 254, mobile: 40, phone: 40 };
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/** An Excel file or a CSV with one person on each line. Null = there was no column of email addresses. */
export async function readFile(file: File): Promise<{ people: Imported[]; withoutEmail: number } | null> {
  // Only for those who import: it's a big one.
  const xlsx = await import('xlsx');
  const isText = /\.(csv|tsv|txt)$/i.test(file.name);
  // `raw` keeps "0400 000 001" from turning into a number.
  const book = isText ? xlsx.read((await file.text()).replace(/^﻿/, ''), { type: 'string', raw: true }) : xlsx.read(await file.arrayBuffer(), { type: 'array' });
  const rows = xlsx.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]!]!, { defval: '', raw: false });
  const headings = Object.keys(rows[0] ?? {});
  const headingOf = (column: Column) => headings.find((h) => [plain(column), ...(ALSO[column] ?? [])].includes(plain(h)));
  const where = new Map(COLUMNS.flatMap((c) => (headingOf(c) ? [[c, headingOf(c)!] as const] : [])));
  if (!where.has('email')) return null;
  // Lists often have the name in two columns.
  const [first, last] = [['firstname', 'givenname'], ['lastname', 'surname', 'familyname']].map((names) => headings.find((h) => names.includes(plain(h))));

  const found = new Map<string, Imported>();
  let withoutEmail = 0;
  for (const row of rows) {
    const cell = (heading: string | undefined) => (heading ? String(row[heading] ?? '').trim() : '');
    const person: Imported = { email: cell(where.get('email')).toLowerCase() };
    for (const [column, heading] of where) {
      const value = cell(heading).slice(0, LONGEST[column] ?? 2048);
      if (column !== 'email' && value) person[column] = value;
    }
    person.fullName ??= [cell(first), cell(last)].filter(Boolean).join(' ').slice(0, 80) || undefined;
    if (!person.email) withoutEmail += Object.keys(person).length > 1 && (person.fullName || person.phone) ? 1 : 0;
    else if (!found.has(person.email)) found.set(person.email, person);
  }
  return { people: [...found.values()], withoutEmail };
}

/** A file to fill in, with one made-up line to show how. */
export const exampleFile = () =>
  csvFile('signature people.csv', [
    [...COLUMNS],
    COLUMNS.map((c) => ({ fullName: 'Ava Lin', jobTitle: 'Head Chef', department: 'Kitchen', email: 'ava@example.com', mobile: '0400 000 001', linkedin: 'linkedin.com/in/ava-lin' })[c as string] ?? ''),
  ]);

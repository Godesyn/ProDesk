import { BLANK, SOCIAL_KEYS } from '@server/modules/signatures/content';
import type { SignatureData } from './types';

/*
 * A signature puts people's own words into HTML that goes out in real emails.
 * Everything is made harmless once, here, before a template sees it.
 */

const WORDS = [
  'fullName', 'jobTitle', 'department', 'company', 'email', 'brandTagline', 'poweredByLabel', 'signOff', 'customCta', 'disclaimer',
] as const satisfies readonly (keyof SignatureData)[];
const NUMBERS = ['phone', 'mobile'] as const;
const COLOURS = ['primaryColor', 'secondaryColor', 'barColor', 'barTextColor', 'textColor', 'backgroundColor'] as const;

const LINKS = new Set<string>(['website', ...SOCIAL_KEYS]);
const isAddress = (field: string) => LINKS.has(field) || /url$/i.test(field);

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Can't end the attribute it sits in, and still opens the same page. */
const escapeUrl = (url: string) => url.trim().replace(/["'<>`\s]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`);

export function safeSignature(data: SignatureData): SignatureData {
  const safe = Object.fromEntries(
    Object.entries(data).map(([field, value]) => [field, typeof value === 'string' && isAddress(field) ? escapeUrl(value) : value]),
  ) as SignatureData;
  for (const field of WORDS) safe[field] = escapeHtml(data[field] ?? '');
  for (const field of NUMBERS) safe[field] = (data[field] ?? '').replace(/[<>"'&]/g, '');
  for (const field of COLOURS) {
    if (!/^#?[\w\s(),.%-]+$/.test(data[field] ?? '')) Object.assign(safe, { [field]: BLANK[field] });
  }
  if (!/^[\w\s',-]+$/.test(data.fontFamily ?? '')) safe.fontFamily = BLANK.fontFamily;
  if (!/^\d+px$/.test(data.fontSize ?? '')) safe.fontSize = BLANK.fontSize;
  return safe;
}

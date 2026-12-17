/** What a short link may look like. Pure, so a form can say so while you type. */

/** Lowercase alphanumerics and hyphens, no leading/trailing hyphen. */
export const SLUG_REGEX = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
export const SLUG_MIN = 3;
/** For new slugs; longer ones from before this limit keep working. */
export const SLUG_MAX = 40;

/** The code on Addey's public page. It really works: it opens Addey's site. */
export const DEMO_SLUG = 'try-k7f2';

/** Slugs we keep for our own routes, so a link can never shadow one. */
export const RESERVED_SLUGS = new Set([
  DEMO_SLUG,
  'admin', 'api', 'health', 'static', 'assets', 'login', 'signup',
  'auth', 'dashboard', 'settings', 'profile', 'billing', 'support',
]);

/** Why this slug is unusable, or null when its FORMAT is fine (not uniqueness). */
export function slugFormatIssue(slug: string): string | null {
  if (slug.length < SLUG_MIN || slug.length > SLUG_MAX) {
    return `Must be ${SLUG_MIN}-${SLUG_MAX} characters`;
  }
  if (!SLUG_REGEX.test(slug)) return 'Use letters, numbers and dashes only';
  if (RESERVED_SLUGS.has(slug)) return 'Reserved';
  return null;
}

/** "Harbour Café" → "harbour-cafe". */
export const slugify = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** A 6-character slug without look-alike letters. */
const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const randomSlug = () =>
  Array.from({ length: 6 }, () => SLUG_ALPHABET[Math.floor(Math.random() * SLUG_ALPHABET.length)]).join('');

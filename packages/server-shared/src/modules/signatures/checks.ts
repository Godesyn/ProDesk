/** What has to be right before a signature is copied. Pure; shared with the screens. */
import { contrast, READABLE } from '../../lib/colour.js';
import { SOCIAL_KEYS, type SignatureContent } from './content.js';
import { linkName } from './link-names.js';

/** Email apps strip or block bigger ones. */
export const PICTURE_MAX = 200 * 1024;
export const JOB_TITLE_MAX = 40;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
export const isEmail = (value: string) => EMAIL.test(value.trim());

/** Why this address won't work, in the words the screen shows. Null = it's fine. */
export function emailProblem(address: string): string | null {
  if (isEmail(address)) return null;
  const [name, domain, ...rest] = address.trim().split('@');
  if (domain === undefined) return `“${address}” isn’t an email address.`;
  if (!name || rest.length) return `“${address}” isn’t an email address.`;
  return domain.includes('.') ? `“${address}” isn’t an email address.` : `“${address}” is missing the end of the address (e.g. .com.au).`;
}

/** Field by field, what stops someone installing. */
export function problemsIn(content: SignatureContent): Partial<Record<keyof SignatureContent, string>> {
  const { fullName = '', jobTitle = '', email = '', phone = '', mobile = '' } = content;
  return {
    ...(!fullName.trim() && { fullName: 'Add your name — it’s the first line.' }),
    ...(jobTitle.length > JOB_TITLE_MAX && { jobTitle: `Keep it under ${JOB_TITLE_MAX} characters.` }),
    ...(!isEmail(email) && { email: 'Add your email address.' }),
    ...([phone, mobile].some((n) => /[a-z]{3}/i.test(n)) && { phone: 'That isn’t a phone number.' }),
    ...(content.customCta && !content.customCtaUrl && { customCtaUrl: 'Add where the button goes.' }),
    ...(content.customCtaUrl && !content.customCta && { customCta: 'Add what the button says.' }),
  };
}

/** Every web address in a signature with the name people know it by. */
export function linksOf(content: SignatureContent): { field: keyof SignatureContent; name: string; url: string }[] {
  const named: [keyof SignatureContent, string][] = [
    ['website', 'Website'],
    ['customCtaUrl', 'Button'],
    ['bookingUrl', 'Booking link'],
    ['reviewUrl', 'Google review link'],
    ['calendarUrl', 'Calendar link'],
    ['verdiictUrl', 'Leave a Verdict review'],
    ['verdiictReviewsUrl', 'Verdict reviews'],
    ...SOCIAL_KEYS.map((key): [keyof SignatureContent, string] => [key, linkName('social_click', key)]),
    ...(content.showBanner ? [['bannerLinkUrl', 'Banner'] as [keyof SignatureContent, string]] : []),
    ...(content.showPhoto ? [['photoLinkUrl', 'Photo'] as [keyof SignatureContent, string]] : []),
    ...(content.showLogo ? [['logoLinkUrl', 'Logo'] as [keyof SignatureContent, string]] : []),
  ];
  return named.flatMap(([field, name]) => {
    const value = content[field];
    if (typeof value !== 'string' || !value.trim()) return [];
    return [{ field, name, url: /^[a-z]+:/i.test(value) ? value : `https://${value.trim()}` }];
  });
}

/** Colour pairs that are hard to read, worst first. */
export function contrastProblems(content: SignatureContent): { what: string; ink: string; paper: string; ratio: number }[] {
  const { template, barColor, barTextColor, primaryColor, textColor } = content;
  const paper = content.backgroundColor ?? (content.theme === 'dark' ? '#18181b' : '#ffffff');
  const card = template === 'imagecard' || template === 'brandedcard';
  const pairs = [
    ...(textColor ? [{ what: 'Text', ink: textColor, paper }] : []),
    ...(card && barColor && barTextColor ? [{ what: 'Text on the card', ink: barTextColor, paper: barColor }] : []),
    ...(!card && primaryColor && template !== 'bold' ? [{ what: 'Links', ink: primaryColor, paper }] : []),
    ...(template === 'bold' && primaryColor ? [{ what: 'White text', ink: '#ffffff', paper: primaryColor }] : []),
  ];
  return pairs
    .map((pair) => ({ ...pair, ratio: contrast(pair.ink, pair.paper) }))
    .filter((pair) => pair.ratio < READABLE)
    .sort((a, b) => a.ratio - b.ratio);
}

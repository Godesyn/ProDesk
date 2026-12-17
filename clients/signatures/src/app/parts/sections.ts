/** The ten parts a signature is made in, in the order they're listed. Pure. */
import { contrastProblems, problemsIn } from '@server/modules/signatures/checks';
import { SOCIAL_KEYS, type SignatureContent } from '@server/modules/signatures/content';
import { TEMPLATES } from '@shared/signatures';
import { plural } from '@shared/lib/desk-format';

export type SectionId = 'template' | 'colours' | 'appearance' | 'banner' | 'integrations' | 'action' | 'person' | 'contact' | 'social' | 'pictures';

type Field = keyof SignatureContent;

export interface Section {
  id: SectionId;
  name: string;
  /** Has to be right before the signature can be installed. */
  required?: boolean;
  /** Only in someone's own signature: a department's design has no person in it. */
  personal?: boolean;
  fields: readonly Field[];
  /** What's in it now, in a few words. */
  note: (c: SignatureContent) => string;
}

const anyOf = (...parts: [unknown, string][]) =>
  parts
    .filter(([on]) => on)
    .map(([, name]) => name)
    .join(', ');

export const socialCount = (c: SignatureContent) => SOCIAL_KEYS.filter((key) => c[key]).length + Number(!!c.verdiictUrl) + Number(!!c.verdiictReviewsUrl);

export const SECTIONS: readonly Section[] = [
  {
    id: 'template',
    name: 'Template',
    fields: ['template'],
    note: (c) => TEMPLATES.find((t) => t.id === (c.template ?? 'classic'))!.name,
  },
  {
    id: 'colours',
    name: 'Brand colours',
    fields: ['primaryColor', 'secondaryColor', 'textColor', 'backgroundColor', 'barColor', 'barTextColor'],
    note: (c) => (contrastProblems(c).length ? 'Some text is hard to read' : (c.primaryColor ?? '').toUpperCase()),
  },
  {
    id: 'appearance',
    name: 'Appearance',
    fields: ['fontFamily', 'fontSize', 'theme', 'imageCardWidth'],
    note: (c) => `${(c.fontFamily ?? 'Arial').split(',')[0]!.replace(/'/g, '')}, ${c.fontSize ?? '13px'}`,
  },
  {
    id: 'banner',
    name: 'Banner & campaign',
    fields: ['campaignBanner', 'showBanner', 'bannerUrl', 'bannerLinkUrl', 'bannerWidth'],
    note: (c) => anyOf([c.campaignBanner !== false, 'Campaign banner'], [c.showBanner && c.bannerUrl, 'your own banner']) || 'No banner',
  },
  {
    id: 'integrations',
    name: 'Integrations',
    fields: ['bookingUrl', 'reviewUrl', 'calendarUrl'],
    note: (c) => anyOf([c.bookingUrl, 'Booking'], [c.reviewUrl, 'Google review'], [c.calendarUrl, 'Calendar']) || 'Nothing added',
  },
  {
    id: 'action',
    name: 'Call to action',
    fields: ['signOff', 'customCta', 'customCtaUrl', 'disclaimer'],
    note: (c) => anyOf([c.signOff, `“${c.signOff}”`], [c.customCta, `“${c.customCta}” button`], [c.disclaimer, 'disclaimer']) || 'Nothing added',
  },
  {
    id: 'person',
    name: 'Personal info',
    required: true,
    personal: true,
    fields: ['fullName', 'jobTitle', 'department'],
    note: (c) => [c.fullName, c.jobTitle].filter(Boolean).join(', ') || 'Add your name',
  },
  {
    id: 'contact',
    name: 'Contact details',
    required: true,
    fields: ['email', 'phone', 'mobile', 'website', 'address', 'company'],
    note: (c) => {
      const filled = [c.email, c.phone, c.mobile, c.website, c.address].filter(Boolean).length;
      return filled ? plural(filled, 'field') : 'Nothing added';
    },
  },
  {
    id: 'social',
    name: 'Social links',
    fields: [...SOCIAL_KEYS, 'verdiictUrl', 'verdiictReviewsUrl'],
    note: (c) => (socialCount(c) ? plural(socialCount(c), 'link') : 'Nothing added'),
  },
  {
    id: 'pictures',
    name: 'Photo & logo',
    fields: [
      'photoUrl', 'photoLinkUrl', 'photoShape', 'showPhoto', 'logoUrl', 'logoLinkUrl', 'logoWidth', 'showLogo', 'barLogoUrl', 'barLogoLinkUrl',
      'brandTagline', 'poweredByLogoUrl', 'poweredByLinkUrl', 'poweredByLabel', 'cardRadius', 'photoOverlap',
    ],
    note: (c) => anyOf([c.showPhoto && c.photoUrl, 'Photo'], [c.showLogo && c.logoUrl, 'Logo']) || 'Nothing added',
  },
];

export const sectionOf = (field: Field): Section => SECTIONS.find((s) => s.fields.includes(field)) ?? SECTIONS[0]!;

/** Is this part ready? Only the required ones hold anyone up. */
export function isDone(section: Section, content: SignatureContent): boolean {
  const problems = problemsIn(content);
  if (section.fields.some((field) => problems[field])) return false;
  if (section.id === 'contact') return !!(content.phone || content.mobile || content.website);
  return true;
}

const NAMES: Partial<Record<Field, string>> = {
  template: 'the template', primaryColor: 'the main colour', secondaryColor: 'the accent colour', textColor: 'the text colour',
  backgroundColor: 'the background', barColor: 'the bar colour', barTextColor: 'the bar’s text colour', fontFamily: 'the font',
  fontSize: 'the text size', theme: 'light or dark', imageCardWidth: 'the width', campaignBanner: 'the campaign banner',
  showBanner: 'your banner', bannerUrl: 'your banner', bannerLinkUrl: 'your banner’s link', bannerWidth: 'your banner’s size',
  bookingUrl: 'the booking link', reviewUrl: 'the review link', calendarUrl: 'the calendar link', signOff: 'your sign-off',
  customCta: 'the button text', customCtaUrl: 'the button link', disclaimer: 'the disclaimer', fullName: 'your name', jobTitle: 'your job title',
  department: 'your team', company: 'the company', email: 'the email', phone: 'the phone number', mobile: 'the mobile number',
  website: 'the website', address: 'the address', photoUrl: 'your photo', showPhoto: 'your photo', photoShape: 'the photo’s shape',
  photoLinkUrl: 'the photo’s link', logoUrl: 'the logo', showLogo: 'the logo', logoWidth: 'the logo’s size', logoLinkUrl: 'the logo’s link',
  barLogoUrl: 'the bar’s logo', barLogoLinkUrl: 'the bar’s logo', brandTagline: 'the tagline', cardRadius: 'the corners', photoOverlap: 'the photo',
  poweredByLogoUrl: 'the second logo', poweredByLinkUrl: 'the second logo', poweredByLabel: 'the second logo',
  verdiictUrl: 'the Verdict links', verdiictReviewsUrl: 'the Verdict links',
};

/** What people call the fields they changed, each once. */
export const fieldNames = (fields: readonly Field[]) => [...new Set(fields.map((f) => NAMES[f] ?? 'a social link'))];

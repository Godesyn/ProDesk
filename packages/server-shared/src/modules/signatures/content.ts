/**
 * What one signature says and looks like, and how a person's is put together from
 * their department's design and their own details. Pure: the screens, the install
 * page and the server all use these same rules.
 */

export const TEMPLATE_IDS = ['classic', 'modern', 'brandedcard', 'minimal', 'bold', 'corporate', 'imagecard', 'hub'] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const SOCIAL_KEYS = [
  'linkedin', 'twitter', 'instagram', 'facebook', 'youtube', 'tiktok', 'github', 'spotify', 'pinterest', 'googleMaps',
  'googleReviews', 'trustpilot', 'tripadvisor', 'uberEats', 'deliveroo', 'expedia', 'rss', 'amazon', 'websiteLink',
] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];

export const FONT_SIZES = ['11px', '12px', '13px', '14px', '15px'] as const;

export const SIGN_OFFS = ['Best', 'Cheers', 'Thanks'] as const;

/** Every part of a signature. Field names match `SignatureData`, which the generator draws. */
export interface SignatureFields extends Record<SocialKey, string> {
  fullName: string;
  jobTitle: string;
  /** Printed under the name when filled in. Not which department they are in. */
  department: string;
  company: string;
  email: string;
  phone: string;
  mobile: string;
  website: string;
  address: string;

  template: TemplateId;
  primaryColor: string;
  secondaryColor: string;
  /** Colour of the name and details, and what they sit on. Null = the template's own. */
  textColor: string | null;
  backgroundColor: string | null;
  fontFamily: string;
  fontSize: (typeof FONT_SIZES)[number];
  theme: 'light' | 'dark' | 'auto';

  photoUrl: string;
  photoLinkUrl: string;
  photoShape: 'circle' | 'square' | 'rounded';
  showPhoto: boolean;
  logoUrl: string;
  logoLinkUrl: string;
  logoWidth: number;
  showLogo: boolean;

  barColor: string;
  barTextColor: string;
  barLogoUrl: string;
  barLogoLinkUrl: string;
  brandTagline: string;
  poweredByLogoUrl: string;
  poweredByLinkUrl: string;
  poweredByLabel: string;
  imageCardWidth: number;
  cardRadius: number;
  photoOverlap: boolean;

  signOff: string;
  customCta: string;
  customCtaUrl: string;
  disclaimer: string;
  bookingUrl: string;
  reviewUrl: string;
  calendarUrl: string;
  verdiictUrl: string;
  verdiictReviewsUrl: string;

  /** Show whichever campaign is live for their department. */
  campaignBanner: boolean;
  /** A banner of their own, shown when no campaign is. */
  showBanner: boolean;
  bannerUrl: string;
  bannerLinkUrl: string;
  bannerWidth: number;
}

/** A signature, or the part of one that differs from what it sits on. */
export type SignatureContent = Partial<SignatureFields>;

/** What an empty signature is made of, so every field has a value when it's drawn. */
export const BLANK: SignatureFields = {
  ...(Object.fromEntries(SOCIAL_KEYS.map((key) => [key, ''])) as Record<SocialKey, string>),
  fullName: '', jobTitle: '', department: '', company: '', email: '', phone: '', mobile: '', website: '', address: '',
  template: 'classic', primaryColor: '#111827', secondaryColor: '#4b5563', textColor: null, backgroundColor: null,
  fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '13px', theme: 'auto',
  photoUrl: '', photoLinkUrl: '', photoShape: 'circle', showPhoto: false,
  logoUrl: '', logoLinkUrl: '', logoWidth: 120, showLogo: false,
  barColor: '#111827', barTextColor: '#ffffff', barLogoUrl: '', barLogoLinkUrl: '', brandTagline: '',
  poweredByLogoUrl: '', poweredByLinkUrl: '', poweredByLabel: '', imageCardWidth: 600, cardRadius: 12, photoOverlap: false,
  signOff: '', customCta: '', customCtaUrl: '', disclaimer: '', bookingUrl: '', reviewUrl: '', calendarUrl: '',
  verdiictUrl: '', verdiictReviewsUrl: '',
  campaignBanner: true, showBanner: false, bannerUrl: '', bannerLinkUrl: '', bannerWidth: 600,
};

/** Put back by "Undo": the department's design, and the looks of those who had their own. */
export interface DesignUndo {
  design: SignatureContent | null;
  people: { id: string; design: SignatureContent }[];
  at: string;
  byUserId: string;
}

/** About a person rather than a look, so a design never carries them to someone else. */
const PERSON_FIELDS = ['fullName', 'jobTitle', 'department', 'email', 'phone', 'mobile', 'photoUrl', 'photoLinkUrl'] as const;

export function withoutPerson(content: SignatureContent): SignatureContent {
  const design = { ...content };
  for (const field of PERSON_FIELDS) delete design[field];
  return design;
}

/** The parts of `content` that aren't already so in `base`. Null when there are none. */
export function differences(content: SignatureContent, base: SignatureContent): SignatureContent | null {
  // Left out, empty and switched off all draw the same nothing.
  const entries = Object.entries(content).filter(
    ([field, value]) => value !== undefined && (value || null) !== (base[field as keyof SignatureContent] || null),
  );
  return entries.length ? (Object.fromEntries(entries) as SignatureContent) : null;
}

/** The columns of a brand kit, already combined with its brand. */
export interface DepartmentLook {
  name: string;
  brandDisplayName?: string | null;
  website?: string | null;
  address?: string | null;
  logoUrl?: string | null;
  logoLinkUrl?: string | null;
  logoWidth?: number | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  fontFamily?: string | null;
  barColor?: string | null;
  barTextColor?: string | null;
  barLogoUrl?: string | null;
  barLogoLinkUrl?: string | null;
  brandTagline?: string | null;
  poweredByLogoUrl?: string | null;
  poweredByLinkUrl?: string | null;
  poweredByLabel?: string | null;
  verdiictUrl?: string | null;
  verdiictReviewsUrl?: string | null;
  disclaimer?: string | null;
  defaultTemplate?: string | null;
  design?: SignatureContent | null;
}

/** What the brand kit alone gives a signature: "Use brand defaults". */
export function brandContent(kit: DepartmentLook): SignatureContent {
  return {
    company: kit.brandDisplayName || kit.name,
    website: kit.website ?? '',
    address: kit.address ?? '',
    template: TEMPLATE_IDS.includes(kit.defaultTemplate as TemplateId) ? (kit.defaultTemplate as TemplateId) : 'classic',
    logoUrl: kit.logoUrl ?? '',
    showLogo: !!kit.logoUrl,
    logoLinkUrl: kit.logoLinkUrl ?? '',
    logoWidth: kit.logoWidth ?? 120,
    ...(kit.primaryColor && { primaryColor: kit.primaryColor }),
    ...(kit.secondaryColor && { secondaryColor: kit.secondaryColor }),
    ...(kit.fontFamily && { fontFamily: kit.fontFamily }),
    ...(kit.barColor && { barColor: kit.barColor }),
    ...(kit.barTextColor && { barTextColor: kit.barTextColor }),
    barLogoUrl: kit.barLogoUrl ?? '',
    barLogoLinkUrl: kit.barLogoLinkUrl ?? '',
    brandTagline: kit.brandTagline ?? '',
    poweredByLogoUrl: kit.poweredByLogoUrl ?? '',
    poweredByLinkUrl: kit.poweredByLinkUrl ?? '',
    // The column's old default is a label with nothing under it.
    poweredByLabel: kit.poweredByLogoUrl ? (kit.poweredByLabel ?? '') : '',
    verdiictUrl: kit.verdiictUrl ?? '',
    verdiictReviewsUrl: kit.verdiictReviewsUrl ?? '',
    disclaimer: kit.disclaimer ?? '',
  };
}

export const departmentContent = (kit: DepartmentLook): SignatureContent => ({ ...brandContent(kit), ...kit.design });

/** Someone on the SigKitt list. Their own links win over their department's. */
export type PersonDetails = {
  fullName: string;
  design?: SignatureContent | null;
} & { [K in 'jobTitle' | 'department' | 'email' | 'phone' | 'mobile' | 'photoUrl' | 'photoLinkUrl' | 'verdiictUrl' | 'verdiictReviewsUrl' | SocialKey]?: string | null };

export function personContent(kit: DepartmentLook, person: PersonDetails): SignatureContent {
  const own: SignatureContent = {
    fullName: person.fullName,
    jobTitle: person.jobTitle ?? '',
    department: person.department ?? '',
    email: person.email ?? '',
    phone: person.phone ?? '',
    mobile: person.mobile ?? '',
    photoUrl: person.photoUrl ?? '',
    photoLinkUrl: person.photoLinkUrl ?? '',
    ...(person.photoUrl ? { showPhoto: true } : {}),
  };
  for (const key of [...SOCIAL_KEYS, 'verdiictUrl', 'verdiictReviewsUrl'] as const) if (person[key]) own[key] = person[key]!;
  return { ...departmentContent(kit), ...own, ...person.design };
}

type PersonColumns = { [K in keyof Omit<PersonDetails, 'design' | 'fullName'>]-?: string | null } & { fullName: string };

/** The other way round: a finished signature as the person's own details, and what they changed about their department's look. */
export function splitContent(kit: DepartmentLook, content: SignatureContent): { details: PersonColumns; design: SignatureContent | null } {
  const details = { fullName: content.fullName ?? '' } as PersonColumns;
  const columns = ['jobTitle', 'department', 'email', 'phone', 'mobile', 'photoUrl', 'photoLinkUrl', 'verdiictUrl', 'verdiictReviewsUrl', ...SOCIAL_KEYS] as const;
  const shared = departmentContent(kit);
  for (const field of columns) {
    const value = content[field] || null;
    // A link that is simply the department's stays the department's, so it can change there.
    details[field] = value === shared[field] ? null : value;
  }
  return { details, design: differences(withoutPerson(content), personContent(kit, details)) };
}

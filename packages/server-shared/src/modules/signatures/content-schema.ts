/** Checks what a screen sends before it is stored and drawn in someone's email. */
import { z } from 'zod';
import { isHttpUrl } from '../../lib/http-url.js';
import { FONT_SIZES, SOCIAL_KEYS, TEMPLATE_IDS, type SignatureContent, type SocialKey } from './content.js';

const line = (max: number) => z.string().trim().max(max);
const colour = z.string().regex(/^#[0-9a-f]{3,8}$/i, 'That isn’t a colour code');
/** Typed as people type them ("harbourcafe.com/menu"), so the https:// may be missing. */
const link = line(2048).refine((v) => !/^\s*(javascript|data|vbscript|file):/i.test(v), 'That isn’t a web address');
/** Pictures live on our storage: one pasted into the signature itself would be stripped by Gmail. */
const picture = z
  .string()
  .max(2048)
  .refine((v) => v === '' || isHttpUrl(v), 'Upload the picture first');

const socials = Object.fromEntries(SOCIAL_KEYS.map((key) => [key, link])) as Record<SocialKey, typeof link>;

export const signatureContent = z
  .object({
    ...socials,
    fullName: line(80),
    jobTitle: line(80),
    department: line(80),
    company: line(120),
    email: line(254),
    phone: line(40),
    mobile: line(40),
    website: link,
    address: line(200),

    template: z.enum(TEMPLATE_IDS),
    primaryColor: colour,
    secondaryColor: colour,
    textColor: colour.nullable(),
    backgroundColor: colour.nullable(),
    fontFamily: z.string().max(120).regex(/^[\w\s',-]+$/),
    fontSize: z.enum(FONT_SIZES),
    theme: z.enum(['light', 'dark', 'auto']),

    photoUrl: picture,
    photoLinkUrl: link,
    photoShape: z.enum(['circle', 'square', 'rounded']),
    showPhoto: z.boolean(),
    logoUrl: picture,
    logoLinkUrl: link,
    logoWidth: z.number().int().min(40).max(240),
    showLogo: z.boolean(),

    barColor: colour,
    barTextColor: colour,
    barLogoUrl: picture,
    barLogoLinkUrl: link,
    brandTagline: line(80),
    poweredByLogoUrl: picture,
    poweredByLinkUrl: link,
    poweredByLabel: line(40),
    imageCardWidth: z.number().int().min(320).max(700),
    cardRadius: z.number().int().min(0).max(32),
    photoOverlap: z.boolean(),

    signOff: line(40),
    customCta: line(24),
    customCtaUrl: link,
    disclaimer: line(300),
    bookingUrl: link,
    reviewUrl: link,
    calendarUrl: link,
    verdiictUrl: link,
    verdiictReviewsUrl: link,

    campaignBanner: z.boolean(),
    showBanner: z.boolean(),
    bannerUrl: picture,
    bannerLinkUrl: link,
    bannerWidth: z.number().int().min(200).max(700),
  })
  .partial() satisfies z.ZodType<SignatureContent>;

/** A stored version, or {} when it can't be read: one bad row must not take the list down. */
export function readContent(stored: string): SignatureContent {
  try {
    const value: unknown = JSON.parse(stored);
    // Field by field: versions saved by the earlier app hold values this one refuses.
    const fields = signatureContent.shape;
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).flatMap(([key, v]) => {
        const parsed = key in fields ? fields[key as keyof typeof fields].safeParse(v) : null;
        return parsed?.success && parsed.data !== undefined ? [[key, parsed.data]] : [];
      }),
    );
  } catch {
    return {};
  }
}

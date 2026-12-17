/** What to call a click on a signature. Pure; shared with the screens. */
import type { SocialKey } from './content.js';

export const SOCIAL_NAMES: Record<SocialKey, string> = {
  linkedin: 'LinkedIn',
  twitter: 'X',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  github: 'GitHub',
  spotify: 'Spotify',
  pinterest: 'Pinterest',
  googleMaps: 'Google Maps',
  googleReviews: 'Google Reviews',
  trustpilot: 'Trustpilot',
  tripadvisor: 'TripAdvisor',
  uberEats: 'Uber Eats',
  deliveroo: 'Deliveroo',
  expedia: 'Expedia',
  rss: 'RSS',
  amazon: 'Amazon',
  websiteLink: 'Second website',
};

/** The labels the generator gives the links that aren't simply "the website" or "the button". */
const LABELS: Record<string, string> = {
  booking: 'Booking link',
  review: 'Google review link',
  calendar: 'Calendar link',
  address: 'Address on the map',
  photo: 'Photo',
  logo: 'Logo',
  bar_logo: 'Logo',
  powered_by: 'Second logo',
};

const TYPES: Record<string, string> = {
  banner_click: 'Banner',
  cta_click: 'Button',
  verdiict_review_click: 'Leave a Verdict review',
  verdiict_reviews_click: 'Verdict reviews',
  social_click: 'Social link',
  email_click: 'Email',
  phone_click: 'Phone',
  website_click: 'Website',
};

export const linkName = (eventType: string, label: string | null): string =>
  (label && (SOCIAL_NAMES[label as SocialKey] ?? LABELS[label])) || (TYPES[eventType] ?? 'Other');

/** Adds up rows that end in the same name ("Logo" has two), busiest first. */
export function namedLinks(rows: readonly { eventType: string; label: string | null; clicks: number }[]): { label: string; clicks: number }[] {
  const byName = new Map<string, number>();
  for (const row of rows) {
    const name = linkName(row.eventType, row.label);
    byName.set(name, (byName.get(name) ?? 0) + row.clicks);
  }
  return [...byName].map(([label, clicks]) => ({ label, clicks })).sort((a, b) => b.clicks - a.clicks);
}

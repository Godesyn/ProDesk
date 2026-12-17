/** How Addey writes its short links. Dates, amounts and addresses are the same in every app. */
import type { RouterOutputs } from '@server/trpc/router';
import { redirectorHost } from '@shared/lib/origins';

export { ago, bareUrl, change, dayMonth, dayTime, plural, share, toAddress } from '@shared/lib/desk-format';

export type Code = RouterOutputs['shortLinks']['list']['items'][number];
export type CodeDetail = RouterOutputs['shortLinks']['byId'];
export type Campaign = RouterOutputs['linkCampaigns']['list']['items'][number];
export type CampaignDetail = RouterOutputs['linkCampaigns']['byId'];
export type LinkDraft = RouterOutputs['addey']['drafts']['unfinished'][number];

/** Always the public address, never the one this site happens to be on. */
const HOST = redirectorHost() ?? 'www.adeyy.com';

/** What comes before the short link in a form: "addey.com/". */
export const SHORT_PREFIX = `${HOST.replace(/^www\./, '')}/`;
export const shortDisplay = (slug: string) => SHORT_PREFIX + slug;
export const shortUrl = (slug: string) => `https://${HOST}/${slug}`;

/** "/menu/winter", or the site when it's the front page. */
export function pageOf(url: string): string {
  try {
    const { pathname, search, host } = new URL(url);
    return pathname === '/' && !search ? host.replace(/^www\./, '') : pathname + search;
  } catch {
    return url;
  }
}

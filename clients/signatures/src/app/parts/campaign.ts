/** What a campaign is called, says and needs, for its list and its form. */
import { campaignState, type CampaignState } from '@server/modules/signatures/campaign-state';
import { fromWallClock, wallClock } from '@server/modules/desk/time-zone';
import { bareUrl, dayMonth, toAddress } from '@shared/lib/desk-format';
import type { Campaign } from '../sigkitt';

export const stateOf = (c: Campaign, now = new Date()) => campaignState(c, c.banners.length, now);

type Tone = 'green' | 'blue' | 'amber' | 'grey';

export function stateChip(c: Campaign, timeZone: string): { name: string; tone: Tone } {
  const chips: Record<CampaignState, { name: string; tone: Tone }> = {
    live: { name: 'Live', tone: 'green' },
    scheduled: { name: `Starts ${c.startsAt ? dayMonth(c.startsAt, timeZone) : 'soon'}`, tone: 'blue' },
    'needs-banner': { name: 'Needs a banner', tone: 'amber' },
    off: { name: 'Off', tone: 'grey' },
    ended: { name: 'Ended', tone: 'grey' },
    draft: { name: 'Draft', tone: 'grey' },
  };
  return chips[stateOf(c)];
}

/** "1 Dec – 28 Feb", as much of it as is known. */
export function campaignDates({ startsAt, endsAt }: Pick<Campaign, 'startsAt' | 'endsAt'>, timeZone: string): string {
  const day = (at: Date) => dayMonth(at, timeZone);
  if (startsAt && endsAt) return `${day(startsAt)} – ${day(endsAt)}`;
  if (startsAt) return `From ${day(startsAt)}, no end`;
  return endsAt ? `Until ${day(endsAt)}` : 'No dates yet';
}

/* ── The form ───────────────────────────────────────────────────────────── */

export interface BannerDraft {
  /** Only for this screen: new banners have no id yet. */
  key: string;
  id?: string;
  imageUrl: string;
  imageKey: string;
  link: string;
  clicks?: number;
}

/** A campaign while it's being typed. Times are what the clock on the brand's wall reads. */
export interface CampaignDraft {
  name: string;
  link: string;
  starts: string;
  ends: string;
  /** Null = every department, also ones made later. */
  departmentIds: string[] | null;
  rotationMode: 'sequential' | 'random';
  banners: BannerDraft[];
}

export const EMPTY_CAMPAIGN: CampaignDraft = { name: '', link: '', starts: '', ends: '', departmentIds: null, rotationMode: 'sequential', banners: [] };

export const draftOf = (c: Campaign, timeZone: string): CampaignDraft => ({
  name: c.name,
  link: c.linkUrl ? bareUrl(c.linkUrl) : '',
  starts: c.startsAt ? wallClock(timeZone, c.startsAt) : '',
  ends: c.endsAt ? wallClock(timeZone, c.endsAt) : '',
  departmentIds: c.departmentIds,
  rotationMode: c.rotationMode,
  banners: c.banners.map((b) => ({ key: b.id, id: b.id, imageUrl: b.imageUrl, imageKey: b.imageKey, link: b.linkUrl ? bareUrl(b.linkUrl) : '', clicks: b.clicks })),
});

/** The moment a typed time means. The saved one comes back exactly if it wasn't touched. */
const moment = (timeZone: string, wall: string, was?: Date | null) =>
  !wall ? null : was && wallClock(timeZone, was) === wall ? was : fromWallClock(timeZone, wall);

export interface Wrong {
  name?: string;
  link?: string;
  ends?: string;
  departments?: string;
  banners?: string;
  /** The key of each banner whose own link isn't one. */
  links: string[];
}

export function readDraft(d: CampaignDraft, timeZone: string, was: Campaign | null, now = new Date()) {
  const startsAt = moment(timeZone, d.starts, was?.startsAt);
  const endsAt = moment(timeZone, d.ends, was?.endsAt);
  const link = d.link.trim();
  // What has to be right whatever happens, and what only matters once people see it.
  const typos: Wrong = {
    name: d.name.trim() ? undefined : 'Give it a name.',
    link: link && !toAddress(link) ? 'That isn’t a full web address.' : undefined,
    ends: endsAt && startsAt && endsAt <= startsAt ? 'The end date is before the start date.' : undefined,
    links: d.banners.filter((b) => b.link.trim() && !toAddress(b.link)).map((b) => b.key),
  };
  const toGoLive: Wrong = {
    ...typos,
    ends: typos.ends ?? (endsAt && endsAt <= now ? 'The end date has already passed.' : undefined),
    departments: d.departmentIds?.length === 0 ? 'Choose at least one department.' : undefined,
    banners: d.banners.length ? undefined : 'A campaign needs at least one banner to go live.',
  };
  return {
    startsAt,
    endsAt,
    typos,
    toGoLive,
    input: {
      name: d.name.trim(),
      linkUrl: toAddress(link),
      startsAt,
      endsAt,
      departmentIds: d.departmentIds?.length ? d.departmentIds : null,
      rotationMode: d.rotationMode,
      banners: d.banners.map((b) => ({ id: b.id, imageUrl: b.imageUrl, imageKey: b.imageKey, linkUrl: toAddress(b.link) })),
    },
  };
}

export const wrongCount = ({ links, ...rest }: Wrong) => links.length + Object.values(rest).filter(Boolean).length;

/** Others that are on at the same time in one of the same departments. The newest start wins. */
export function clashesWith(
  me: { id?: string; startsAt: Date | null; endsAt: Date | null; departmentIds: string[] | null },
  all: readonly Campaign[],
  now = new Date(),
): { campaign: Campaign; wins: boolean }[] {
  const from = me.startsAt ?? now;
  const overlaps = (c: Campaign) => (!c.endsAt || c.endsAt > from) && (!me.endsAt || (c.startsAt ?? c.createdAt) < me.endsAt);
  const shares = (c: Campaign) => !c.departmentIds || !me.departmentIds || c.departmentIds.some((id) => me.departmentIds!.includes(id));
  return all
    .filter((c) => c.id !== me.id && ['live', 'scheduled'].includes(campaignState(c, c.banners.length, now)) && overlaps(c) && shares(c))
    .map((campaign) => ({ campaign, wins: (campaign.startsAt ?? campaign.createdAt) > from }));
}

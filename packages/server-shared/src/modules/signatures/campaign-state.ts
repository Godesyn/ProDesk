/** When a campaign shows and which of its banners. Pure; shared with the screens. */

export interface CampaignTimes {
  isDraft: boolean;
  isActive: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
}

export type CampaignState =
  | 'draft'
  | 'off'
  | 'ended'
  | 'scheduled'
  /** It's time and it's on, but there is nothing to show. */
  | 'needs-banner'
  | 'live';

export function campaignState(campaign: CampaignTimes, banners: number, now: Date): CampaignState {
  if (campaign.isDraft) return 'draft';
  if (campaign.endsAt && campaign.endsAt <= now) return 'ended';
  if (!campaign.isActive) return 'off';
  if (!banners) return 'needs-banner';
  return campaign.startsAt && campaign.startsAt > now ? 'scheduled' : 'live';
}

interface Reach {
  departmentIds: string[] | null;
  memberId?: string | null;
}

/** Does it cover this person? */
export const reaches = (campaign: Reach, departmentId: string, memberId?: string | null) =>
  (!campaign.memberId || campaign.memberId === memberId) && (!campaign.departmentIds || campaign.departmentIds.includes(departmentId));

const started = (c: { startsAt: Date | null; createdAt: Date }) => (c.startsAt ?? c.createdAt).getTime();

/** The one to show out of everything live for someone: the newest start wins. */
export function campaignToShow<T extends CampaignTimes & Reach & { createdAt: Date; banners: readonly unknown[] }>(
  campaigns: readonly T[],
  departmentId: string,
  memberId: string | null,
  now: Date,
): T | null {
  return (
    campaigns
      .filter((c) => campaignState(c, c.banners.length, now) === 'live' && reaches(c, departmentId, memberId))
      .sort((a, b) => started(b) - started(a))[0] ?? null
  );
}

const DAY_MS = 86_400_000;

/**
 * Banners take turns by the day, never by the email: whoever clicks has to land on
 * the page of the banner they were looking at. `seed` is the person, so a random
 * campaign doesn't show everybody the same one.
 */
export function bannerOfTheDay<T>(
  campaign: { rotationMode: 'sequential' | 'random'; startsAt: Date | null; createdAt: Date; banners: readonly T[] },
  seed: string,
  now: Date,
): T | null {
  const { banners } = campaign;
  if (!banners.length) return null;
  const day = Math.max(0, Math.floor((now.getTime() - started(campaign)) / DAY_MS));
  if (campaign.rotationMode === 'sequential') return banners[day % banners.length]!;
  let hash = day + 1;
  for (const char of seed) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return banners[hash % banners.length]!;
}

/** Clicks on a brand's signatures. The caller has checked access. */
import { and, count, countDistinct, desc, eq, gte, isNotNull, lt, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { signatureAnalyticsEvents as clicks, signatureCampaignBanners, signatureCampaigns, signatureMembers } from '../../db/schema.js';
import { lastDays, startOfDay } from '../desk/time-zone.js';
import { namedLinks } from './link-names.js';

export interface SignatureStatsOpts {
  days: number;
  includeBots: boolean;
  timeZone: string;
}

const linksIn = async (db: DB, where: SQL | undefined) =>
  namedLinks(
    await db
      .select({ eventType: clicks.eventType, label: clicks.label, clicks: count() })
      .from(clicks)
      .where(where)
      .groupBy(clicks.eventType, clicks.label),
  );

/** The last `days` days, today included, against the same stretch before them. */
export async function signatureStats(db: DB, brandId: string, { days, includeBots, timeZone }: SignatureStatsOpts) {
  const dates = lastDays(timeZone, days * 2, new Date());
  const before = startOfDay(timeZone, dates[0]!);
  const since = startOfDay(timeZone, dates[days]!);
  const ofBrand = eq(clicks.brandId, brandId);
  const people = includeBots ? undefined : eq(clicks.isBot, false);
  const inWindow = and(ofBrand, people, gte(clicks.createdAt, since));
  const totals = { clicks: count(), unique: countDistinct(clicks.ipHash) };
  const day = sql<string>`to_char(${clicks.createdAt} at time zone ${timeZone}, 'YYYY-MM-DD')`;

  /** How the clicks split up by what's in one column, biggest first. */
  const split = (column: AnyColumn | SQL, none: string) =>
    db
      .select({ key: sql<string>`coalesce(nullif(${column}, ''), ${none})`, n: count() })
      .from(clicks)
      .where(inWindow)
      .groupBy(sql`1`)
      .orderBy(desc(count()))
      .limit(12);

  const [[now], [earlier], [bots], perDay, byLink, byPerson, byBanner, byDevice, byBrowser, byOs, byReferrer] = await Promise.all([
    db.select(totals).from(clicks).where(inWindow),
    db.select(totals).from(clicks).where(and(ofBrand, people, gte(clicks.createdAt, before), lt(clicks.createdAt, since))),
    db.select({ n: count() }).from(clicks).where(and(ofBrand, gte(clicks.createdAt, since), eq(clicks.isBot, true))),
    // By position: `timeZone` is a bind parameter, and repeating it would make a different expression (42803).
    db.select({ day, ...totals }).from(clicks).where(inWindow).groupBy(sql`1`),
    linksIn(db, inWindow),
    db
      .select({ id: clicks.memberId, name: signatureMembers.fullName, clicks: count() })
      .from(clicks)
      .leftJoin(signatureMembers, eq(clicks.memberId, signatureMembers.id))
      .where(inWindow)
      .groupBy(clicks.memberId, signatureMembers.fullName)
      .orderBy(desc(count()))
      .limit(50),
    db
      .select({
        campaignId: signatureCampaigns.id,
        campaign: signatureCampaigns.name,
        bannerId: clicks.bannerId,
        imageUrl: signatureCampaignBanners.imageUrl,
        clicks: count(),
      })
      .from(clicks)
      .innerJoin(signatureCampaigns, eq(clicks.campaignId, signatureCampaigns.id))
      .leftJoin(signatureCampaignBanners, eq(clicks.bannerId, signatureCampaignBanners.id))
      .where(and(inWindow, isNotNull(clicks.campaignId)))
      .groupBy(signatureCampaigns.id, clicks.bannerId, signatureCampaignBanners.imageUrl)
      .orderBy(desc(count()))
      .limit(50),
    split(clicks.device, 'other'),
    split(clicks.browser, 'Unknown'),
    split(clicks.os, 'Unknown'),
    split(sql`substring(${clicks.referer} from '^https?://(?:www\\.)?([^/?#]+)')`, 'Straight from an email'),
  ]);

  const byDay = new Map(perDay.map((r) => [r.day, r]));
  return {
    days,
    clicks: now!.clicks,
    uniqueVisitors: now!.unique,
    previous: earlier!,
    botCount: bots!.n,
    series: dates.slice(days).map((d) => byDay.get(d) ?? { day: d, clicks: 0, unique: 0 }),
    byLink,
    /** `id` null = someone who has since been removed. */
    byPerson,
    byBanner,
    byDevice,
    byBrowser,
    byOs,
    /** Webmail names itself; an email app doesn't. */
    byReferrer,
  };
}

/** For the monthly email: clicks by people between two moments. */
export async function clicksBetween(db: DB, brandId: string, from: Date, to: Date) {
  const within = and(eq(clicks.brandId, brandId), eq(clicks.isBot, false), gte(clicks.createdAt, from), lt(clicks.createdAt, to));
  const [[row], links] = await Promise.all([
    db
      .select({ clicks: count(), bannerClicks: sql<number>`count(*) filter (where ${clicks.eventType} = 'banner_click')`.mapWith(Number) })
      .from(clicks)
      .where(within),
    linksIn(db, within),
  ]);
  return { ...row!, links };
}

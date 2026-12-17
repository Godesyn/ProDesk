/** The numbers on the ProDesk home. Callers check access; nothing here does. */
import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import {
  featureSubscriptionPrices,
  linkEvents,
  shortLinks,
  signatureAnalyticsEvents,
  signatureMembers,
} from '../../db/schema.js';
import { isBetaUser } from '../feature-subscriptions/entitlements.js';
import { getOwnerUrlSubscription, getUrlShortenerOffer } from '../feature-subscriptions/per-unit.js';
import { getSignaturesOffer } from '../signatures/billing.js';
import { getOwnerSignaturesSubscription } from '../signatures/per-unit.js';
import { likeContains } from '../short-links/queries.js';
import { lastDays } from './time-zone.js';

const DAY_MS = 86_400_000;

export interface Money {
  amount: number;
  currency: string;
}

export interface TopCode {
  id: string;
  kind: 'link' | 'campaign';
  slug: string;
  nickname: string | null;
  isActive: boolean;
  qrConfig: unknown;
  clicks30d: number;
}

/** What this brand's live codes cost a month, each at the price it was locked at. */
export async function addeyMonthly(db: DB, brandId: string, ownerId: string): Promise<Money> {
  const [beta, sub, offer, rows] = await Promise.all([
    isBetaUser(db, ownerId),
    getOwnerUrlSubscription(db, ownerId),
    getUrlShortenerOffer(db),
    db
      .select({ amount: featureSubscriptionPrices.amount, n: count() })
      .from(shortLinks)
      .leftJoin(featureSubscriptionPrices, eq(shortLinks.billedPriceId, featureSubscriptionPrices.id))
      .where(and(eq(shortLinks.brandId, brandId), eq(shortLinks.isActive, true)))
      .groupBy(featureSubscriptionPrices.amount),
  ]);
  const unlocked = Number(sub?.amount ?? offer?.unitAmount ?? 0);
  return {
    amount: beta ? 0 : rows.reduce((sum, r) => sum + Number(r.amount ?? unlocked) * r.n, 0),
    currency: sub?.currency ?? offer?.currency ?? 'AUD',
  };
}

async function sigkittMonthly(db: DB, ownerId: string, people: number): Promise<Money> {
  const [beta, sub, offer] = await Promise.all([
    isBetaUser(db, ownerId),
    getOwnerSignaturesSubscription(db, ownerId),
    getSignaturesOffer(db),
  ]);
  const each = Number(sub?.amount ?? offer?.unitAmount ?? 0);
  return { amount: beta ? 0 : each * people, currency: sub?.currency ?? offer?.currency ?? 'AUD' };
}

/** `ownerId` null leaves the cost out, for people who may not see billing. */
export async function addeyHome(db: DB, brandId: string, ownerId: string | null, timeZone: string, now = new Date()) {
  const days = lastDays(timeZone, 60, now);
  const day = sql<string>`to_char(${linkEvents.occurredAt} at time zone ${timeZone}, 'YYYY-MM-DD')`;
  // A day early: the first calendar day can start before 60 × 24 hours ago.
  const since = new Date(now.getTime() - 61 * DAY_MS);
  const people = and(eq(linkEvents.isBot, false), gte(linkEvents.occurredAt, since));
  const clicks30d = sql<number>`count(${linkEvents.id}) filter (where ${linkEvents.occurredAt} >= ${new Date(now.getTime() - 30 * DAY_MS).toISOString()})`;

  const [[codes], perDay, [top], monthly] = await Promise.all([
    db
      .select({
        total: count(),
        live: sql<number>`count(*) filter (where ${shortLinks.isActive})`,
        everLive: sql<number>`count(*) filter (where ${shortLinks.firstLiveAt} is not null)`,
      })
      .from(shortLinks)
      .where(eq(shortLinks.brandId, brandId)),
    db
      .select({ day, clicks: count() })
      .from(linkEvents)
      .where(and(eq(linkEvents.brandId, brandId), people))
      .groupBy(sql`1`),
    // The code people used most this month; with no clicks yet, a live one, then
    // the newest.
    db
      .select({
        id: shortLinks.id,
        kind: shortLinks.kind,
        slug: shortLinks.slug,
        nickname: shortLinks.nickname,
        isActive: shortLinks.isActive,
        qrConfig: shortLinks.qrConfig,
        clicks30d,
      })
      .from(shortLinks)
      .leftJoin(linkEvents, and(eq(linkEvents.linkId, shortLinks.id), people))
      .where(eq(shortLinks.brandId, brandId))
      .groupBy(shortLinks.id)
      .orderBy(desc(clicks30d), desc(shortLinks.isActive), desc(shortLinks.createdAt))
      .limit(1),
    ownerId ? addeyMonthly(db, brandId, ownerId) : null,
  ]);

  const clicksOn = new Map(perDay.map((r) => [r.day, r.clicks]));
  const daily = days.map((d) => ({ day: d, clicks: clicksOn.get(d) ?? 0 }));
  const sum = (from: number, to?: number) => daily.slice(from, to).reduce((n, d) => n + d.clicks, 0);
  return {
    totalCodes: codes!.total,
    liveCodes: Number(codes!.live),
    everLive: Number(codes!.everLive) > 0,
    daily: daily.slice(-30),
    clicks7d: sum(-7),
    clicks30d: sum(-30),
    clicksPrevious30d: sum(0, -30),
    topCode: top ? ({ ...top, clicks30d: Number(top.clicks30d) } satisfies TopCode) : null,
    monthly,
  };
}

export async function sigkittHome(db: DB, brandId: string, ownerId: string | null, now = new Date()) {
  const [[members], [clicks]] = await Promise.all([
    db
      .select({ people: count() })
      .from(signatureMembers)
      .where(and(eq(signatureMembers.brandId, brandId), eq(signatureMembers.isActive, true))),
    db
      .select({ n: count() })
      .from(signatureAnalyticsEvents)
      .where(
        and(
          eq(signatureAnalyticsEvents.brandId, brandId),
          eq(signatureAnalyticsEvents.isBot, false),
          gte(signatureAnalyticsEvents.createdAt, new Date(now.getTime() - 30 * DAY_MS)),
        ),
      ),
  ]);
  const people = members!.people;
  return {
    people,
    clicks30d: clicks!.n,
    monthly: ownerId ? await sigkittMonthly(db, ownerId, people) : null,
  };
}

export async function searchCodes(db: DB, brandId: string, q: string, limit: number) {
  const like = likeContains(q);
  return db
    .select({
      id: shortLinks.id,
      kind: shortLinks.kind,
      slug: shortLinks.slug,
      nickname: shortLinks.nickname,
      isActive: shortLinks.isActive,
      firstLiveAt: shortLinks.firstLiveAt,
    })
    .from(shortLinks)
    .where(
      and(
        eq(shortLinks.brandId, brandId),
        sql`(${shortLinks.nickname} ilike ${like} or ${shortLinks.slug} ilike ${like} or ${shortLinks.destinationUrl} ilike ${like})`,
      ),
    )
    .orderBy(desc(shortLinks.isActive), desc(shortLinks.createdAt))
    .limit(limit);
}

export async function searchPeople(db: DB, brandId: string, q: string, limit: number) {
  const like = likeContains(q);
  return db
    .select({ id: signatureMembers.id, fullName: signatureMembers.fullName, jobTitle: signatureMembers.jobTitle })
    .from(signatureMembers)
    .where(
      and(
        eq(signatureMembers.brandId, brandId),
        sql`(${signatureMembers.fullName} ilike ${like} or ${signatureMembers.email} ilike ${like})`,
      ),
    )
    .orderBy(signatureMembers.fullName)
    .limit(limit);
}

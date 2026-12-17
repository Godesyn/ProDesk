/**
 * Switching a code on or off, and deleting it, from every way in: the app, a first
 * payment going through (feature-subscriptions/webhook.ts) and the nightly
 * clean-up. One place, so a code is billed and recorded the same however it's done.
 *
 * Nothing here checks entitlement or re-bills: the caller does both.
 */
import { eq, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { linkDestinationChanges, shortLinks } from '../../db/schema.js';
import { addRecord } from '../desk/records.js';
import { getUrlShortenerOffer } from '../feature-subscriptions/per-unit.js';
import { retireSlug } from './slug.js';

export type Link = typeof shortLinks.$inferSelect;

/** What people call a code: its name, or its address when it has none. */
export const linkLabel = (link: Pick<Link, 'nickname' | 'slug'>) => link.nickname?.trim() || `/${link.slug}`;

/** Where a code's own page is inside Addey. */
export const linkPath = (link: Pick<Link, 'id' | 'kind'>) =>
  link.kind === 'campaign' ? `/campaigns/${link.id}` : `/links/${link.id}`;

/** A web address the way people say it: no https://, no www, no query. */
export function shortDestination(url: string): string {
  const { hostname, pathname } = new URL(url);
  const short = hostname.replace(/^www\./, '') + pathname.replace(/\/$/, '');
  return short.length > 60 ? `${short.slice(0, 59)}…` : short;
}

const record = (link: Link, kind: string, what: string, actorUserId: string | null) => ({
  brandId: link.brandId,
  app: 'addey' as const,
  kind,
  title: `${linkLabel(link)} ${what}`,
  path: linkPath(link),
  actorUserId,
});

async function setLive(db: DB, link: Link): Promise<Link> {
  // The price is locked the FIRST time a code goes live and kept after that, so a
  // later price change only affects codes switched on after it. A campaign locks
  // the campaign rate.
  const billedPriceId = link.billedPriceId ?? (await getUrlShortenerOffer(db, link.kind))?.priceId ?? null;
  const [row] = await db
    .update(shortLinks)
    .set({
      isActive: true,
      disabledAt: null,
      billedPriceId,
      firstLiveAt: sql`coalesce(${shortLinks.firstLiveAt}, now())`,
      // A verdict from before it was switched off says nothing about today.
      failedChecks: 0,
      failingSince: null,
      failure: null,
    })
    .where(eq(shortLinks.id, link.id))
    .returning();
  return row!;
}

export async function switchLinkOn(db: DB, link: Link, actorUserId: string | null): Promise<Link> {
  const row = await setLive(db, link);
  if (!link.isActive) await addRecord(db, record(link, 'code_live', 'is live', actorUserId));
  return row;
}

/** Several at once, as one line in Records. Already-live ones are left alone. */
export async function switchLinksOn(db: DB, links: readonly Link[], actorUserId: string | null): Promise<number> {
  const off = links.filter((l) => !l.isActive);
  if (off.length < 2) {
    for (const link of off) await switchLinkOn(db, link, actorUserId);
    return off.length;
  }
  for (const link of off) await setLive(db, link);
  await addRecord(db, {
    brandId: off[0]!.brandId,
    app: 'addey',
    kind: 'code_live',
    title: `${off.length} codes are live`,
    path: '/',
    actorUserId,
  });
  return off.length;
}

async function setOff(db: DB, link: Link): Promise<Link> {
  const [row] = await db
    .update(shortLinks)
    // Already off: keep the day it went off, or its 30 days would start again.
    .set({ isActive: false, disabledAt: link.isActive ? new Date() : (link.disabledAt ?? new Date()) })
    .where(eq(shortLinks.id, link.id))
    .returning();
  return row!;
}

export async function switchLinkOff(db: DB, link: Link, actorUserId: string | null): Promise<Link> {
  const row = await setOff(db, link);
  if (link.isActive) await addRecord(db, record(link, 'code_off', 'was switched off', actorUserId));
  return row;
}

/** Every live code of a brand, as part of something bigger that is recorded once. */
export async function switchLinksOffQuietly(db: DB, links: readonly Link[]): Promise<void> {
  for (const link of links) await setOff(db, link);
}

/** `why` finishes the line in Records: "Winter menu was deleted". Drafts go without one. */
export async function deleteLink(db: DB, link: Link, actorUserId: string | null, why = 'was deleted'): Promise<void> {
  await db.delete(shortLinks).where(eq(shortLinks.id, link.id));
  if (!link.firstLiveAt) return;
  await retireSlug(db, link.slug, link.brandId);
  await addRecord(db, { ...record(link, 'code_deleted', why, actorUserId), path: null, dedupeKey: `deleted:${link.id}` });
}

/** Note the page a plain link now opens, for its history. */
export async function logDestination(db: DB, linkId: string, destinationUrl: string, actorUserId: string | null): Promise<void> {
  await db.insert(linkDestinationChanges).values({ linkId, destinationUrl, actorUserId });
}

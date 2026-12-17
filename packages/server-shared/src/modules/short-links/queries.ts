/**
 * Short-links — shared read/query helpers used by BOTH the tRPC router
 * (shortLinks.ts) and the AI chatbot tools (ai/tools/links.ts).
 *
 * Each function takes an already-authorized `brandId` and performs NO permission
 * check — the caller gates access first (tRPC via assertBrandAccess*, the AI
 * tools via the brand-bound ToolModuleCtx). They return raw rows / a computed
 * superset; each caller keeps its own projection on top (UI shape + cursor vs.
 * the token-lean model shape). This is the single source of truth for the query
 * logic so the chatbot and the dashboard can never silently drift apart.
 */
import { and, count, countDistinct, desc, eq, gte, inArray, isNotNull, isNull, lt, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import {
  brands,
  linkDestinationWindows,
  linkEvents,
  shortLinks,
  type ShortLinkKind,
} from '../../db/schema.js';
import {
  activeWindow,
  nextScheduleChange,
  resolveCampaignDestination,
} from './campaign-schedule.js';
import { DEFAULT_TIME_ZONE, lastDays, startOfDay } from '../desk/time-zone.js';
import type { CodeState } from './code-state.js';

/** Encode a keyset cursor from the last row's (createdAt, id). */
export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, 'utf8').toString('base64url');
}
/** Decode a keyset cursor; returns null if absent or malformed. */
export function decodeCursor(cursor: string | undefined): { createdAt: string; id: string } | null {
  if (!cursor) return null;
  try {
    const [createdAt, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
    if (!createdAt || !id) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}

export interface ListShortLinksOpts {
  search?: string;
  /** 'link' = plain short links, 'campaign' = scheduled links. Omit for both. */
  kind?: ShortLinkKind;
  /** Filter by active state: true=active, false=inactive, omit=all. */
  isActive?: boolean;
  /** Filter by where the code is in its life. See code-state.ts. */
  state?: CodeState;
  /** Page size. The caller adds its own cap (tool=30, tRPC=1–100). */
  limit: number;
  /** Keyset cursor from a previous page (base64 of `<createdAt ISO>|<id>`). */
  cursor?: string;
}

/** SQL for code-state.ts. */
export const inState = (state: CodeState): SQL =>
  state === 'live'
    ? eq(shortLinks.isActive, true)
    : and(eq(shortLinks.isActive, false), (state === 'parked' ? isNotNull : isNull)(shortLinks.firstLiveAt))!;

/** Escape what LIKE treats as a pattern, so "50%" finds "50%". */
export const likeContains = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

/**
 * Brand-scoped short links, newest first, keyset-paginated on (createdAt, id).
 * Returns the full rows plus a nextCursor; callers project as they need.
 */
export async function listShortLinks(db: DB, brandId: string, opts: ListShortLinksOpts) {
  const filters = [eq(shortLinks.brandId, brandId)];
  if (opts.kind) filters.push(eq(shortLinks.kind, opts.kind));
  if (opts.isActive !== undefined) filters.push(eq(shortLinks.isActive, opts.isActive));
  if (opts.state) filters.push(inState(opts.state));
  if (opts.search) {
    const like = likeContains(opts.search);
    filters.push(
      sql`(${shortLinks.nickname} ILIKE ${like} OR ${shortLinks.slug} ILIKE ${like} OR ${shortLinks.destinationUrl} ILIKE ${like} OR array_to_string(${shortLinks.tags}, ' ') ILIKE ${like})`,
    );
  }
  const cur = decodeCursor(opts.cursor);
  if (cur) {
    filters.push(sql`(${shortLinks.createdAt}, ${shortLinks.id}) < (${cur.createdAt}, ${cur.id})`);
  }
  const rows = await db
    .select()
    .from(shortLinks)
    .where(and(...filters))
    .orderBy(desc(shortLinks.createdAt), desc(shortLinks.id))
    .limit(opts.limit + 1); // fetch one extra to detect a next page

  const hasMore = rows.length > opts.limit;
  const items = hasMore ? rows.slice(0, opts.limit) : rows;
  const last = items[items.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null;
  return { items, nextCursor };
}

/**
 * Every destination window for a set of campaign links, grouped by link id and
 * ordered newest-start-first. One query for a page of campaigns (no N+1), so the
 * list can show each campaign's schedule and what it currently resolves to.
 */
export async function windowsByLink(
  db: DB,
  linkIds: string[],
): Promise<Map<string, (typeof linkDestinationWindows.$inferSelect)[]>> {
  const out = new Map<string, (typeof linkDestinationWindows.$inferSelect)[]>();
  if (linkIds.length === 0) return out;
  const rows = await db
    .select()
    .from(linkDestinationWindows)
    .where(inArray(linkDestinationWindows.linkId, linkIds))
    .orderBy(desc(linkDestinationWindows.startsAt));
  for (const r of rows) {
    const list = out.get(r.linkId) ?? [];
    list.push(r);
    out.set(r.linkId, list);
  }
  return out;
}

/**
 * Brand-scoped campaigns (kind='campaign') with their windows attached and the
 * destination each one serves RIGHT NOW, resolved through the shared schedule
 * rule so the list can never disagree with the redirector.
 *
 * Backs both the tRPC campaigns.list and the AI chatbot's list_link_campaigns.
 */
export async function listCampaignsWithSchedule(
  db: DB,
  brandId: string,
  opts: { search?: string; isActive?: boolean; limit: number; cursor?: string },
  now: Date = new Date(),
) {
  const { items, nextCursor } = await listShortLinks(db, brandId, {
    ...opts,
    kind: 'campaign',
  });
  const windows = await windowsByLink(db, items.map((l) => l.id));
  return {
    nextCursor,
    items: items.map((l) => {
      const ws = windows.get(l.id) ?? [];
      return {
        ...l,
        windows: ws,
        // What a visitor hitting this slug gets at `now`, and when that changes.
        current: resolveCampaignDestination(l, ws, now),
        activeWindowId: activeWindow(ws, now)?.id ?? null,
        nextChangeAt: nextScheduleChange(ws, now),
      };
    }),
  };
}

export interface ClickStatsOpts {
  /** Window in days, today included (1–365). Caller validates the range. */
  days?: number;
  /** Include bot/prefetch hits. */
  includeBots?: boolean;
  /** Whose midnight the days start at. */
  timeZone?: string;
}

/**
 * Clicks on a brand's codes, or on one of them, over the last `days` days: totals
 * against the same stretch before it, one bucket per day, and who clicked.
 */
export async function getClickStats(db: DB, scope: { brandId: string; linkId?: string }, opts: ClickStatsOpts = {}) {
  const { days = 30, includeBots = false, timeZone = DEFAULT_TIME_ZONE } = opts;
  const dates = lastDays(timeZone, days * 2, new Date());
  const before = startOfDay(timeZone, dates[0]!);
  const since = startOfDay(timeZone, dates[days]!);
  const codes = [eq(linkEvents.brandId, scope.brandId), ...(scope.linkId ? [eq(linkEvents.linkId, scope.linkId)] : [])];
  const people = includeBots ? [] : [eq(linkEvents.isBot, false)];
  const inWindow = and(...codes, ...people, gte(linkEvents.occurredAt, since));

  const totals = {
    clicks: count(),
    scans: sql<number>`count(*) filter (where ${linkEvents.source} = 'qr')`.mapWith(Number),
    unique: countDistinct(linkEvents.ipHash),
  };
  const day = sql<string>`to_char(${linkEvents.occurredAt} at time zone ${timeZone}, 'YYYY-MM-DD')`;
  const breakdown = (col: AnyColumn | SQL, fallback: string) =>
    db
      .select({ key: sql<string>`coalesce(nullif(${col}, ''), ${fallback})`, n: count() })
      .from(linkEvents)
      .where(inWindow)
      // By position: `fallback` is a bind parameter, and repeating the expression
      // would bind it again, which Postgres takes for a different one (42803).
      .groupBy(sql`1`)
      .orderBy(desc(count()))
      .limit(8);

  const [[now], [earlier], [bots], perDay, byDevice, byOs, byBrowser, byCountry, byReferrer, bySource] = await Promise.all([
    db.select(totals).from(linkEvents).where(inWindow),
    db
      .select(totals)
      .from(linkEvents)
      .where(and(...codes, ...people, gte(linkEvents.occurredAt, before), lt(linkEvents.occurredAt, since))),
    // Whatever the filter says, so the screen can offer "+N bots".
    db
      .select({ n: count() })
      .from(linkEvents)
      .where(and(...codes, gte(linkEvents.occurredAt, since), eq(linkEvents.isBot, true))),
    db.select({ day, ...totals }).from(linkEvents).where(inWindow).groupBy(sql`1`),
    breakdown(linkEvents.device, 'other'),
    breakdown(linkEvents.os, 'Unknown'),
    breakdown(linkEvents.browser, 'Unknown'),
    breakdown(linkEvents.country, 'Unknown'),
    breakdown(linkEvents.referrerHost, 'Direct / none'),
    breakdown(linkEvents.source, 'link'),
  ]);

  const byDay = new Map(perDay.map((r) => [r.day, r]));
  return {
    days,
    includeBots,
    windowClicks: now!.clicks,
    scans: now!.scans,
    uniqueVisitors: now!.unique,
    previous: earlier!,
    botCount: bots!.n,
    series: dates.slice(days).map((d) => byDay.get(d) ?? { day: d, clicks: 0, scans: 0, unique: 0 }),
    byDevice,
    byOs,
    byBrowser,
    byCountry,
    byReferrer,
    bySource,
  };
}

/**
 * A brand's click analytics: all-time totals and top links, plus the window from
 * getClickStats. Both the dashboard (`shortLinks.analytics`) and the chatbot read
 * this; the chatbot returns a subset.
 */
export async function getLinkAnalytics(db: DB, brandId: string, opts: ClickStatsOpts & { topLimit?: number } = {}) {
  const ofBrand = eq(shortLinks.brandId, brandId);
  const [[totals], topLinks, stats] = await Promise.all([
    db
      .select({
        totalLinks: count(),
        activeLinks: sql<number>`count(*) filter (where ${shortLinks.isActive})`.mapWith(Number),
        totalClicks: sql<number>`coalesce(sum(${shortLinks.clickCount}), 0)`.mapWith(Number),
      })
      .from(shortLinks)
      .where(ofBrand),
    db
      .select({
        id: shortLinks.id,
        slug: shortLinks.slug,
        nickname: shortLinks.nickname,
        clickCount: shortLinks.clickCount,
        isActive: shortLinks.isActive,
      })
      .from(shortLinks)
      .where(ofBrand)
      .orderBy(desc(shortLinks.clickCount))
      .limit(opts.topLimit ?? 10),
    getClickStats(db, { brandId }, opts),
  ]);
  return { ...totals!, topLinks, ...stats };
}

/** The brand's most-used codes in the window, each against the stretch before it. */
export async function topCodes(db: DB, brandId: string, opts: Required<ClickStatsOpts>, limit: number) {
  const dates = lastDays(opts.timeZone, opts.days * 2, new Date());
  const before = startOfDay(opts.timeZone, dates[0]!);
  const since = startOfDay(opts.timeZone, dates[opts.days]!).toISOString();
  const clicks = sql<number>`count(*) filter (where ${linkEvents.occurredAt} >= ${since})`.mapWith(Number);
  const rows = await db
    .select({
      id: shortLinks.id,
      kind: shortLinks.kind,
      slug: shortLinks.slug,
      nickname: shortLinks.nickname,
      clicks,
      scans: sql<number>`count(*) filter (where ${linkEvents.occurredAt} >= ${since} and ${linkEvents.source} = 'qr')`.mapWith(Number),
      previous: sql<number>`count(*) filter (where ${linkEvents.occurredAt} < ${since})`.mapWith(Number),
    })
    .from(linkEvents)
    .innerJoin(shortLinks, eq(linkEvents.linkId, shortLinks.id))
    .where(
      and(
        eq(linkEvents.brandId, brandId),
        gte(linkEvents.occurredAt, before),
        ...(opts.includeBots ? [] : [eq(linkEvents.isBot, false)]),
      ),
    )
    .groupBy(shortLinks.id)
    .orderBy(desc(clicks), desc(shortLinks.createdAt))
    .limit(limit);
  return rows.filter((r) => r.clicks > 0);
}

/** Clicks by people on each of these codes for each of the last `days` days. */
export async function dailyClicks(db: DB, linkIds: string[], days: number, timeZone: string): Promise<Map<string, number[]>> {
  const dates = lastDays(timeZone, days, new Date());
  const out = new Map(linkIds.map((id) => [id, dates.map(() => 0)]));
  if (!linkIds.length) return out;
  const rows = await db
    .select({
      linkId: linkEvents.linkId,
      day: sql<string>`to_char(${linkEvents.occurredAt} at time zone ${timeZone}, 'YYYY-MM-DD')`,
      n: count(),
    })
    .from(linkEvents)
    .where(
      and(
        inArray(linkEvents.linkId, linkIds),
        eq(linkEvents.isBot, false),
        gte(linkEvents.occurredAt, startOfDay(timeZone, dates[0]!)),
      ),
    )
    .groupBy(sql`1, 2`);
  for (const r of rows) {
    const at = dates.indexOf(r.day);
    if (at >= 0) out.get(r.linkId)![at] = r.n;
  }
  return out;
}

/**
 * Clicks by people inside each window of a campaign. By the clock rather than
 * stored per click: a window that has begun can only have its end moved, so a
 * click never changes window afterwards.
 */
export async function clicksByWindow(db: DB, linkId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ id: linkDestinationWindows.id, n: count(linkEvents.id) })
    .from(linkDestinationWindows)
    .leftJoin(
      linkEvents,
      and(
        eq(linkEvents.linkId, linkDestinationWindows.linkId),
        eq(linkEvents.isBot, false),
        gte(linkEvents.occurredAt, linkDestinationWindows.startsAt),
        lt(linkEvents.occurredAt, linkDestinationWindows.endsAt),
      ),
    )
    .where(eq(linkDestinationWindows.linkId, linkId))
    .groupBy(linkDestinationWindows.id);
  return new Map(rows.map((r) => [r.id, r.n]));
}

/** The brand's default QR design (seeds new links). Null when unset. */
export async function getBrandDefaultQrConfig(db: DB, brandId: string) {
  const [b] = await db
    .select({ cfg: brands.defaultLinkQrConfig })
    .from(brands)
    .where(eq(brands.id, brandId))
    .limit(1);
  return b?.cfg ?? null;
}

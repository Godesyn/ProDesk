/**
 * Telling a brand what its codes did while nobody was looking: a campaign changed
 * page, a code passed a round number of clicks, how the week went. Each runs often
 * and says each thing once: the line in Records is the "already told them".
 */
import { and, count, desc, eq, gt, gte, inArray, lt, lte, or, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands, linkDestinationWindows, linkEvents, shortLinks } from '../../db/schema.js';
import { addRecord } from '../desk/records.js';
import { DEFAULT_TIME_ZONE, dayIn, startOfDay } from '../desk/time-zone.js';
import { campaignSwitchedEmail, milestoneEmail, weeklySummaryEmail } from '../email/addey-emails.js';
import { linkLabel, linkPath, shortDestination } from './activation.js';
import { sendAddeyEmail } from './alerts.js';
import { activeWindow, nextScheduleChange, resolveCampaignDestination } from './campaign-schedule.js';
import { windowsByLink } from './queries.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Live campaigns whose page changed in the last hour. */
export async function announceCampaignSwitches(db: DB, now = new Date()): Promise<number> {
  const recent = (column: typeof linkDestinationWindows.startsAt | typeof linkDestinationWindows.endsAt) =>
    and(gt(column, new Date(now.getTime() - HOUR_MS)), lte(column, now));
  const changed = await db
    .selectDistinct({ id: shortLinks.id })
    .from(shortLinks)
    .innerJoin(linkDestinationWindows, eq(linkDestinationWindows.linkId, shortLinks.id))
    .where(
      and(
        eq(shortLinks.isActive, true),
        or(recent(linkDestinationWindows.startsAt), recent(linkDestinationWindows.endsAt)),
      ),
    );
  if (!changed.length) return 0;

  const ids = changed.map((c) => c.id);
  const [links, windows] = await Promise.all([
    db.select().from(shortLinks).where(inArray(shortLinks.id, ids)),
    windowsByLink(db, ids),
  ]);
  let told = 0;
  for (const link of links) {
    const schedule = windows.get(link.id)!;
    const current = activeWindow(schedule, now);
    // Back on the fallback: the change is when the last window ended.
    const changedAt = current?.startsAt ?? new Date(Math.max(...schedule.filter((w) => w.endsAt <= now).map((w) => w.endsAt.getTime())));
    // Switched on after that: "it's live" already said so.
    if (link.firstLiveAt && link.firstLiveAt > changedAt) continue;
    const name = current ? (current.label ?? linkLabel(link)) : 'Your fallback page';
    const added = await addRecord(db, {
      brandId: link.brandId,
      app: 'addey',
      kind: 'campaign_switched',
      title: `${linkLabel(link)} now shows ${current ? (current.label ?? shortDestination(current.destinationUrl)) : 'its fallback page'}`,
      path: linkPath(link),
      dedupeKey: `switched:${link.id}:${changedAt.toISOString()}`,
    });
    if (!added) continue;
    told++;
    const until = nextScheduleChange(schedule, now);
    const page = resolveCampaignDestination(link, schedule, now);
    const nextWindow = until && activeWindow(schedule, until);
    await sendAddeyEmail(db, link.brandId, 'emailCampaignSwitch', (brand) =>
      campaignSwitchedEmail(brand, link, {
        name,
        url: page?.type === 'redirect' ? page.url : null,
        until,
        then: !until ? null : nextWindow ? (nextWindow.label ?? shortDestination(nextWindow.destinationUrl)) : 'Your fallback page',
      }),
    );
  }
  return told;
}

const MILESTONES = [10_000, 1_000, 100];

export async function announceMilestones(db: DB): Promise<number> {
  let told = 0;
  // Biggest first, so a code that jumped past two is told about once.
  for (const clicks of MILESTONES) {
    const passed = await db
      .update(shortLinks)
      .set({ clicksMilestone: clicks })
      .where(and(gte(shortLinks.clickCount, clicks), lt(shortLinks.clicksMilestone, clicks)))
      .returning();
    for (const link of passed) {
      told++;
      await addRecord(db, {
        brandId: link.brandId,
        app: 'addey',
        kind: 'milestone',
        title: `${linkLabel(link)} passed ${clicks.toLocaleString('en-AU')} clicks`,
        path: linkPath(link),
        dedupeKey: `milestone:${link.id}:${clicks}`,
      });
      await sendAddeyEmail(db, link.brandId, 'emailMilestones', (brand) => milestoneEmail(brand, link, clicks));
    }
  }
  return told;
}

/** Monday from 9:00, on the brand's own clock. */
const isSummaryTime = (timeZone: string, now: Date) => {
  const parts = new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return part('weekday') === 'Mon' && Number(part('hour')) >= 9;
};

/** Last Monday to Sunday. A brand nobody clicked for two weeks isn't bothered. */
export async function sendWeeklySummaries(db: DB, now = new Date()): Promise<number> {
  const users = await db
    .select({ id: brands.id, timeZone: brands.timeZone })
    .from(brands)
    .where(sql`exists (select 1 from ${shortLinks} where ${shortLinks.brandId} = ${brands.id} and ${shortLinks.firstLiveAt} is not null)`);
  let sent = 0;
  for (const brand of users) {
    const timeZone = brand.timeZone ?? DEFAULT_TIME_ZONE;
    if (!isSummaryTime(timeZone, now)) continue;
    const today = dayIn(timeZone, now);
    const monday = startOfDay(timeZone, today);
    const daysBack = (n: number) => startOfDay(timeZone, new Date(Date.parse(`${today}T00:00:00Z`) - n * DAY_MS).toISOString().slice(0, 10));
    const clicksBetween = (from: Date, to: Date) =>
      and(eq(linkEvents.brandId, brand.id), eq(linkEvents.isBot, false), gte(linkEvents.occurredAt, from), lt(linkEvents.occurredAt, to));

    const n = count(linkEvents.id);
    const [[week], [before], [live], top] = await Promise.all([
      db.select({ n }).from(linkEvents).where(clicksBetween(daysBack(7), monday)),
      db.select({ n }).from(linkEvents).where(clicksBetween(daysBack(14), daysBack(7))),
      db.select({ n: count() }).from(shortLinks).where(and(eq(shortLinks.brandId, brand.id), eq(shortLinks.isActive, true))),
      db
        .select({ id: shortLinks.id, kind: shortLinks.kind, slug: shortLinks.slug, nickname: shortLinks.nickname, clicks: n })
        .from(linkEvents)
        .innerJoin(shortLinks, eq(linkEvents.linkId, shortLinks.id))
        .where(clicksBetween(daysBack(7), monday))
        .groupBy(shortLinks.id)
        .orderBy(desc(n))
        .limit(3),
    ]);
    if (week!.n + before!.n === 0) continue;
    const added = await addRecord(db, {
      brandId: brand.id,
      app: 'addey',
      kind: 'weekly_summary',
      title: `Your codes had ${week!.n.toLocaleString('en-AU')} ${week!.n === 1 ? 'click' : 'clicks'} last week`,
      path: '/analytics',
      dedupeKey: `week:${today}`,
    });
    if (!added) continue;
    sent++;
    await sendAddeyEmail(db, brand.id, 'emailWeeklySummary', (b) =>
      weeklySummaryEmail(b, { clicks: week!.n, previous: before!.n, liveCodes: live!.n, top }),
    );
  }
  return sent;
}

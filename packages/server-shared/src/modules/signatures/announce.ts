/**
 * What SigKitt does while nobody is looking: says a campaign has gone live, nudges
 * people who haven't installed, and sums up each month. Each runs often and says
 * each thing once: the line in Records is the "already told them".
 */
import { and, asc, eq, gt, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brandKits, brands, signatureMembers, signatureSettings, signatureCampaigns } from '../../db/schema.js';
import { addRecord } from '../desk/records.js';
import { DEFAULT_TIME_ZONE, dayIn, startOfDay, wallClock } from '../desk/time-zone.js';
import type { AppEmail, EmailBrand } from '../email/app-email.js';
import { sendEmail } from '../email/mailer.js';
import { campaignLiveEmail, monthlySummaryEmail } from '../email/sigkitt-emails.js';
import { campaignsWithBanners } from './banners.js';
import { campaignState, reaches } from './campaign-state.js';
import { adminEmails, getSigkittSettings } from './settings.js';
import { clicksBetween } from './stats.js';
import { sendSteps } from './steps.js';

const DAY_MS = 86_400_000;
const REMIND_AFTER_MS = 7 * DAY_MS;
/** Then we stop: three weeks of silence is an answer. */
const MAX_REMINDERS = 3;

/** Never throws: whatever it is about has already happened. */
async function emailAdmins(
  db: DB,
  brandId: string,
  setting: 'emailCampaignLive' | 'emailMonthlySummary',
  build: (brand: EmailBrand) => AppEmail,
): Promise<void> {
  try {
    const settings = await getSigkittSettings(db, brandId);
    if (!settings[setting] || settings.removedAt) return;
    const [[brand], to] = await Promise.all([
      db.select({ name: brands.businessName, timeZone: brands.timeZone }).from(brands).where(eq(brands.id, brandId)).limit(1),
      adminEmails(db, brandId),
    ]);
    if (!brand) return;
    const email = build({ name: brand.name, timeZone: brand.timeZone ?? DEFAULT_TIME_ZONE });
    await Promise.all(to.map((address) => sendEmail({ to: address, ...email })));
  } catch (err) {
    console.error('[sigkitt] email not sent', brandId, err);
  }
}

/** Campaigns that started in the last day. One without a banner gets a nudge instead. */
export async function announceLiveCampaigns(db: DB, now = new Date()): Promise<number> {
  const started = await db
    .select({ id: signatureCampaigns.id, brandId: signatureCampaigns.brandId })
    .from(signatureCampaigns)
    .leftJoin(signatureSettings, eq(signatureSettings.brandId, signatureCampaigns.brandId))
    .where(
      and(
        eq(signatureCampaigns.isActive, true),
        eq(signatureCampaigns.isDraft, false),
        gt(signatureCampaigns.startsAt, new Date(now.getTime() - DAY_MS)),
        lte(signatureCampaigns.startsAt, now),
        isNull(signatureSettings.removedAt),
      ),
    );
  let told = 0;
  for (const { id, brandId } of started) {
    const campaign = (await campaignsWithBanners(db, brandId, { endedToo: false, now })).find((c) => c.id === id);
    if (!campaign) continue;
    const startsAt = campaign.startsAt!;
    const record = { brandId, app: 'sigkitt' as const, path: `/campaigns/${id}` };
    const state = campaignState(campaign, campaign.banners.length, now);
    if (state === 'needs-banner') {
      await addRecord(db, {
        ...record,
        kind: 'campaign_needs_banner',
        title: `${campaign.name} should be live but has no banner`,
        needsAttention: true,
        dedupeKey: `needs-banner:${id}:${startsAt.toISOString()}`,
      });
      continue;
    }
    if (state !== 'live') continue;
    const added = await addRecord(db, {
      ...record,
      kind: 'campaign_live',
      title: `${campaign.name} is now under your emails`,
      dedupeKey: `live:${id}:${startsAt.toISOString()}`,
    });
    if (!added) continue;
    told++;
    const [departments, people] = await Promise.all([
      db
        .select({ id: brandKits.id, name: brandKits.departmentName, isDefault: brandKits.isDefault })
        .from(brandKits)
        .where(eq(brandKits.brandId, brandId))
        .orderBy(asc(brandKits.sortOrder), asc(brandKits.createdAt)),
      db
        .select({ id: signatureMembers.id, departmentId: signatureMembers.departmentId })
        .from(signatureMembers)
        .where(and(eq(signatureMembers.brandId, brandId), eq(signatureMembers.isActive, true))),
    ]);
    const main = departments.find((d) => d.isDefault);
    const covered = people.filter((p) => reaches(campaign, p.departmentId ?? main?.id ?? '', p.id)).length;
    // Nobody wears it yet, so there's nothing to write home about.
    if (!covered) continue;
    await emailAdmins(db, brandId, 'emailCampaignLive', (brand) =>
      campaignLiveEmail(brand, {
        id,
        name: campaign.name,
        startsAt,
        endsAt: campaign.endsAt,
        departments: campaign.departmentIds && departments.filter((d) => campaign.departmentIds!.includes(d.id)).map((d) => d.name ?? 'Main'),
        people: covered,
        bannerUrl: campaign.banners[0]!.imageUrl,
        linkUrl: campaign.banners[0]!.linkUrl ?? campaign.linkUrl,
      }),
    );
  }
  return told;
}

/** People who got their steps a week ago and still haven't installed. In office hours only. */
export async function remindToInstall(db: DB, now = new Date()): Promise<number> {
  const due = await db
    .select({ person: signatureMembers, timeZone: brands.timeZone })
    .from(signatureMembers)
    .innerJoin(brands, eq(signatureMembers.brandId, brands.id))
    .leftJoin(signatureSettings, eq(signatureSettings.brandId, brands.id))
    .where(
      and(
        eq(signatureMembers.isActive, true),
        isNotNull(signatureMembers.email),
        isNull(signatureMembers.installedAt),
        lt(signatureMembers.stepsSentAt, new Date(now.getTime() - REMIND_AFTER_MS)),
        lt(signatureMembers.reminders, MAX_REMINDERS),
        // No settings saved yet = the defaults, which have reminders on.
        or(isNull(signatureSettings.brandId), eq(signatureSettings.installReminders, true)),
        isNull(signatureSettings.removedAt),
      ),
    )
    .limit(500);
  const awake = due.filter(({ timeZone }) => {
    const hour = Number(wallClock(timeZone ?? DEFAULT_TIME_ZONE, now).slice(11, 13));
    return hour >= 9 && hour < 17;
  });
  return sendSteps(db, awake.map((d) => d.person), 'reminder', null);
}

/** On the 1st from 9:00, on the brand's own clock: how last month went. */
export async function sendMonthlySummaries(db: DB, now = new Date()): Promise<number> {
  const users = await db
    .selectDistinct({ id: brands.id, timeZone: brands.timeZone })
    .from(brands)
    .innerJoin(signatureMembers, eq(signatureMembers.brandId, brands.id))
    .leftJoin(signatureSettings, eq(signatureSettings.brandId, brands.id))
    .where(and(eq(signatureMembers.isActive, true), isNull(signatureSettings.removedAt)));
  let sent = 0;
  for (const brand of users) {
    const timeZone = brand.timeZone ?? DEFAULT_TIME_ZONE;
    const wall = wallClock(timeZone, now);
    if (wall.slice(8, 10) !== '01' || Number(wall.slice(11, 13)) < 9) continue;
    const today = dayIn(timeZone, now);
    const firstOf = (monthsBack: number) => {
      const day = new Date(`${today}T00:00:00Z`);
      day.setUTCMonth(day.getUTCMonth() - monthsBack);
      return day.toISOString().slice(0, 10);
    };
    const [month, before] = [firstOf(1), firstOf(2)].map((d) => startOfDay(timeZone, d)) as [Date, Date];
    const [last, earlier] = await Promise.all([
      clicksBetween(db, brand.id, month, startOfDay(timeZone, today)),
      clicksBetween(db, brand.id, before, month),
    ]);
    // Nobody clicked for two months: there's nothing to say.
    if (last.clicks + earlier.clicks === 0) continue;
    const name = new Intl.DateTimeFormat('en-AU', { month: 'long', timeZone: 'UTC' }).format(new Date(`${firstOf(1)}T00:00:00Z`));
    const added = await addRecord(db, {
      brandId: brand.id,
      app: 'sigkitt',
      kind: 'monthly_summary',
      title: `Your signatures had ${last.clicks.toLocaleString('en-AU')} ${last.clicks === 1 ? 'click' : 'clicks'} in ${name}`,
      path: '/analytics',
      dedupeKey: `month:${firstOf(1)}`,
    });
    if (!added) continue;
    sent++;
    const people = await db
      .select({ fullName: signatureMembers.fullName, installedAt: signatureMembers.installedAt })
      .from(signatureMembers)
      .where(and(eq(signatureMembers.brandId, brand.id), eq(signatureMembers.isActive, true)))
      .orderBy(asc(signatureMembers.fullName));
    const waiting = people.filter((p) => !p.installedAt);
    await emailAdmins(db, brand.id, 'emailMonthlySummary', (b) =>
      monthlySummaryEmail(b, {
        name,
        clicks: last.clicks,
        bannerClicks: last.bannerClicks,
        installed: people.length - waiting.length,
        people: people.length,
        notInstalled: waiting.map((p) => p.fullName.trim().split(/\s+/)[0]!),
        topLinks: last.links.slice(0, 3),
      }),
    );
  }
  return sent;
}

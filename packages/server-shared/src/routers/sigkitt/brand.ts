/** A brand's SigKitt as a whole: the numbers in the side menu, what signatures are drawn from, settings. */
import { TRPCError } from '@trpc/server';
import { and, asc, count, eq, gte, isNotNull, notLike, sql } from 'drizzle-orm';
import { z } from 'zod';
import { brands, savedSignatures, signatureMembers, signatureSeatCounts, users } from '../../db/schema.js';
import { MINUTE, assertRateLimit } from '../../lib/rate-limit.js';
import { addDeskApp } from '../../modules/desk/apps.js';
import { addRecord } from '../../modules/desk/records.js';
import { DEFAULT_TIME_ZONE, lastDays } from '../../modules/desk/time-zone.js';
import { checkDestination } from '../../modules/short-links/destination-check.js';
import { campaignsWithBanners } from '../../modules/signatures/banners.js';
import { bannerOfTheDay, campaignState, campaignToShow } from '../../modules/signatures/campaign-state.js';
import { installStatus } from '../../modules/signatures/install-status.js';
import { pictureInput, pictureSize, savePicture } from '../../modules/signatures/pictures.js';
import { seatsChanged, seatTerms, waitingSeats } from '../../modules/signatures/seats.js';
import { getSigkittSettings, saveSigkittSettings } from '../../modules/signatures/settings.js';
import { signatureStats } from '../../modules/signatures/stats.js';
import { protectedProcedure } from '../../trpc/trpc.js';
import { brandInput, departmentFor, departmentsOf, openSigkitt } from './access.js';

/** The side menu and the numbers above the lists. Answers even after SigKitt was removed, to offer it back. */
const overview = protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
  const { brand, userId, role, settings, me, isOwner, seesMoney } = await openSigkitt(ctx, input.brandId, 'Own', true);
  const [departments, campaigns, people, [versions], terms, [owner]] = await Promise.all([
    departmentsOf(ctx.db, brand),
    campaignsWithBanners(ctx.db, brand.id, { endedToo: false }),
    ctx.db
      .select({
        departmentId: signatureMembers.departmentId,
        isActive: signatureMembers.isActive,
        stepsSentAt: signatureMembers.stepsSentAt,
        openedAt: signatureMembers.openedAt,
        installedAt: signatureMembers.installedAt,
        design: signatureMembers.design,
      })
      .from(signatureMembers)
      .where(eq(signatureMembers.brandId, brand.id)),
    ctx.db
      .select({ n: count() })
      .from(savedSignatures)
      .where(and(eq(savedSignatures.brandId, brand.id), eq(savedSignatures.createdByUserId, userId), notLike(savedSignatures.name, '\\_\\_%'))),
    seesMoney ? seatTerms(ctx.db, brand.ownerId) : null,
    ctx.db.select({ firstName: users.firstName }).from(users).where(eq(users.id, brand.ownerId)).limit(1),
  ]);
  const now = new Date();
  const statuses = people.map((p) => installStatus(p, departmentFor(departments, p.departmentId).designChangedAt));
  const are = (...wanted: typeof statuses) => statuses.filter((s) => wanted.includes(s)).length;
  const seats = people.filter((p) => p.isActive).length;
  return {
    role,
    isOwner,
    timeZone: brand.timeZone ?? DEFAULT_TIME_ZONE,
    ownerFirstName: owner?.firstName ?? null,
    removedAt: settings.removedAt,
    settings,
    onTheList: !!me,
    versions: versions!.n,
    /** Null = they only have their own signature here. */
    counts:
      role === 'Own'
        ? null
        : {
            seats,
            waiting: are('waiting'),
            installed: are('installed', 'old-design'),
            oldDesign: are('old-design'),
            departments: departments.length,
            liveCampaigns: campaigns.filter((c) => campaignState(c, c.banners.length, now) === 'live').length,
          },
    /** Null = this person may not see billing. */
    money: terms && { ...terms, monthly: (terms.each ?? 0) * seats },
  };
});

/** Everything a signature on this brand is drawn from: each department's look and the banner it shows now. */
const looks = protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
  const { brand, user, role, settings, me } = await openSigkitt(ctx, input.brandId, 'Own');
  const [all, campaigns, people] = await Promise.all([
    departmentsOf(ctx.db, brand),
    campaignsWithBanners(ctx.db, brand.id, { endedToo: false }),
    ctx.db.select().from(signatureMembers).where(eq(signatureMembers.brandId, brand.id)).orderBy(asc(signatureMembers.createdAt)),
  ]);
  const now = new Date();
  const mine = departmentFor(all, me?.departmentId);
  return {
    departments: (role === 'Own' ? [mine] : all).map((department) => {
      const members = people.filter((p) => departmentFor(all, p.departmentId).id === department.id);
      const statuses = members.map((p) => installStatus(p, department.designChangedAt));
      const campaign = campaignToShow(campaigns, department.id, null, now);
      const banner = campaign && bannerOfTheDay(campaign, me?.id ?? department.id, now);
      // Whose details the department's picture shows: someone with a face, if there is one.
      const sample = role === 'Own' ? me : (members.find((p) => p.photoUrl) ?? members[0]);
      return {
        id: department.id,
        name: department.name,
        isDefault: department.isDefault,
        designChangedAt: department.designChangedAt,
        look: department.look,
        canUndo: !!department.undo,
        people: members.length,
        /** Saved, but their seat waits for a card: not counted as still to install. */
        waiting: statuses.filter((s) => s === 'waiting').length,
        installed: statuses.filter((s) => s === 'installed' || s === 'old-design').length,
        oldDesign: statuses.filter((s) => s === 'old-design').length,
        sample: sample
          ? { fullName: sample.fullName, jobTitle: sample.jobTitle, email: sample.email, phone: sample.phone, photoUrl: sample.photoUrl }
          : null,
        campaign:
          campaign && banner
            ? { id: campaign.id, name: campaign.name, endsAt: campaign.endsAt, imageUrl: banner.imageUrl, linkUrl: banner.linkUrl ?? campaign.linkUrl }
            : null,
      };
    }),
    disclaimerOn: settings.disclaimerOn,
    brand: { name: brand.businessName, logoUrl: brand.logoUrl, website: brand.website },
    myDepartmentId: mine.id,
    me,
    user: { fullName: [user.firstName, user.lastName].filter(Boolean).join(' '), email: user.email },
  };
});

const analytics = protectedProcedure
  .input(brandInput.extend({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]), includeBots: z.boolean().default(false) }))
  .query(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const [stats, [people]] = await Promise.all([
      signatureStats(ctx.db, brand.id, { days: input.days, includeBots: input.includeBots, timeZone: brand.timeZone ?? DEFAULT_TIME_ZONE }),
      ctx.db
        .select({ total: count(), installed: count(signatureMembers.installedAt) })
        .from(signatureMembers)
        .where(and(eq(signatureMembers.brandId, brand.id), eq(signatureMembers.isActive, true))),
    ]);
    return { ...stats, people: people! };
  });

/** One row for each day the number of seats changed, up to a year back. */
const seats = protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
  const { brand, seesMoney } = await openSigkitt(ctx, input.brandId);
  if (!seesMoney) throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner and admins can see billing.' });
  const from = lastDays(brand.timeZone ?? DEFAULT_TIME_ZONE, 365, new Date())[0]!;
  const [changes, waiting] = await Promise.all([
    ctx.db
      .select({ day: signatureSeatCounts.day, seats: signatureSeatCounts.seats })
      .from(signatureSeatCounts)
      .where(and(eq(signatureSeatCounts.brandId, brand.id), gte(signatureSeatCounts.day, from)))
      .orderBy(asc(signatureSeatCounts.day)),
    waitingSeats(ctx.db, brand.id),
  ]);
  return { changes, waiting };
});

/* ── Before a signature is copied ──────────────────────────────────────────── */

const addresses = (max: number) => z.array(z.string().trim().min(1).max(2048)).max(max).transform((list) => [...new Set(list)]);

const checkLinks = protectedProcedure.input(brandInput.extend({ urls: addresses(40) })).mutation(async ({ ctx, input }) => {
  const { userId } = await openSigkitt(ctx, input.brandId, 'Own');
  // Our server makes the requests, so it can't be used to hammer someone.
  await assertRateLimit(`sigkitt:links:${userId}`, 12, MINUTE, 'Too many checks at once. Wait a minute and try again.');
  return Promise.all(input.urls.map(async (url) => ({ url, ...(await checkDestination(url)) })));
});

const checkPictures = protectedProcedure.input(brandInput.extend({ urls: addresses(12) })).mutation(async ({ ctx, input }) => {
  const { userId } = await openSigkitt(ctx, input.brandId, 'Own');
  await assertRateLimit(`sigkitt:pictures:${userId}`, 12, MINUTE, 'Too many checks at once. Wait a minute and try again.');
  /** `bytes` null = it doesn't open. */
  return Promise.all(input.urls.map(async (url) => ({ url, bytes: await pictureSize(url) })));
});

const uploadPicture = protectedProcedure.input(brandInput.extend({ picture: pictureInput })).mutation(async ({ ctx, input }) => {
  const { brand, userId } = await openSigkitt(ctx, input.brandId, 'Own');
  await assertRateLimit(`sigkitt:upload:${userId}`, 30, MINUTE, 'That’s a lot of pictures at once. Wait a minute and try again.');
  return savePicture(ctx.db, brand.id, input.picture, userId);
});

/* ── Settings ──────────────────────────────────────────────────────────────── */

const saveSettings = protectedProcedure
  .input(
    brandInput.extend({
      disclaimerOn: z.boolean().optional(),
      installReminders: z.boolean().optional(),
      strategistCanChange: z.boolean().optional(),
      emailCampaignLive: z.boolean().optional(),
      emailMonthlySummary: z.boolean().optional(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const { brandId, ...settings } = input;
    await openSigkitt(ctx, brandId, 'Admin');
    await saveSigkittSettings(ctx.db, brandId, settings);
  });

/**
 * Take SigKitt off the brand. Nothing is deleted: signatures already in people's
 * emails stay as they are, banners stop and the seats end. `restore` undoes it.
 */
const remove = protectedProcedure.input(brandInput).mutation(async ({ ctx, input }) => {
  const { brand, userId, isOwner } = await openSigkitt(ctx, input.brandId);
  if (!isOwner) throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner can remove SigKitt.' });
  const stopped = await ctx.db
    .update(signatureMembers)
    .set({ isActive: false, pausedAt: new Date() })
    .where(and(eq(signatureMembers.brandId, brand.id), eq(signatureMembers.isActive, true)))
    .returning({ id: signatureMembers.id });
  await saveSigkittSettings(ctx.db, brand.id, { removedAt: new Date() });
  await ctx.db
    .update(brands)
    .set({ deskApps: sql`array_remove(${brands.deskApps}, 'sigkitt')` })
    .where(eq(brands.id, brand.id));
  await seatsChanged(ctx.db, brand.id);
  await addRecord(ctx.db, {
    brandId: brand.id,
    // Under Team, not SigKitt: the app is gone, the news isn't.
    app: 'team',
    kind: 'app_removed',
    title: stopped.length ? `SigKitt was removed and ${stopped.length} ${stopped.length === 1 ? 'seat' : 'seats'} ended` : 'SigKitt was removed',
    actorUserId: userId,
  });
});

/** Back as it was. The seats only start again by themselves if a card is still on file. */
const restore = protectedProcedure.input(brandInput).mutation(async ({ ctx, input }) => {
  const { brand, isOwner } = await openSigkitt(ctx, input.brandId, 'Own', true);
  if (!isOwner) throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner can add SigKitt back.' });
  if (!(await getSigkittSettings(ctx.db, brand.id)).removedAt) return { waiting: 0 };
  const { needsCard } = await seatTerms(ctx.db, brand.ownerId);
  await saveSigkittSettings(ctx.db, brand.id, { removedAt: null });
  const people = await ctx.db
    .update(signatureMembers)
    .set({ isActive: !needsCard, pausedAt: null })
    .where(and(eq(signatureMembers.brandId, brand.id), isNotNull(signatureMembers.pausedAt)))
    .returning({ id: signatureMembers.id });
  await addDeskApp(ctx.db, brand.id, 'sigkitt');
  await seatsChanged(ctx.db, brand.id);
  return { waiting: needsCard ? people.length : 0 };
});

export const brandProcedures = { overview, looks, analytics, seats, checkLinks, checkPictures, uploadPicture, saveSettings, remove, restore };

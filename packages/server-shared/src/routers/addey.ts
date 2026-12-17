/** What the Addey screens need beyond the codes themselves. */
import { z } from 'zod';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc/trpc.js';
import type { Context } from '../trpc/context.js';
import { brands, featureSubscriptions, linkDrafts, shortLinks, users } from '../db/schema.js';
import { httpUrl } from '../lib/http-url.js';
import { MINUTE, assertRateLimit } from '../lib/rate-limit.js';
import { addDeskApp } from '../modules/desk/apps.js';
import { addeyMonthly } from '../modules/desk/home.js';
import { openDesk } from '../modules/desk/open-desk.js';
import { addRecord } from '../modules/desk/records.js';
import { appRole, isBrandAdmin } from '../modules/desk/roles.js';
import { DEFAULT_TIME_ZONE } from '../modules/desk/time-zone.js';
import { getOwnerUrlSubscription, syncUrlShortenerQuantity } from '../modules/feature-subscriptions/per-unit.js';
import { linkLabel, linkPath, switchLinksOffQuietly } from '../modules/short-links/activation.js';
import { checkDestination, didYouMean } from '../modules/short-links/destination-check.js';
import { getClickStats, inState, topCodes } from '../modules/short-links/queries.js';
import { editorEmails, getLinkSettings, saveLinkSettings } from '../modules/short-links/settings.js';

const brandInput = z.object({ brandId: z.string().uuid() });

/** The brand, and the person's role in its Addey. `edit` refuses people who may only look. */
async function openAddey(ctx: Context, brandId: string, edit = false) {
  const desk = await openDesk(ctx, brandId);
  const role = ctx.user!.isSuperAdmin ? 'Admin' : appRole('addey', desk.access);
  if (!role || (edit && role === 'Viewer')) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'You don’t have access to do that in Addey.' });
  }
  return { ...desk, role, isOwner: desk.access.isOwner || ctx.user!.isSuperAdmin, seesMoney: isBrandAdmin(desk.access) };
}

const draftContent = z
  .record(z.string(), z.unknown())
  .refine((v) => JSON.stringify(v).length <= 200_000, 'That’s too much to save as one draft.');

export const addeyRouter = router({
  /** The numbers above the Links list and in the side menu. */
  overview: protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
    const { brand, role, isOwner, seesMoney } = await openAddey(ctx, input.brandId);
    const timeZone = brand.timeZone ?? DEFAULT_TIME_ZONE;
    const ofKind = (kind: 'link' | 'campaign', state?: 'live' | 'draft' | 'parked') =>
      sql<number>`count(*) filter (where ${and(eq(shortLinks.kind, kind), ...(state ? [inState(state)] : []))})`.mapWith(Number);
    const [[counts], week, [top], monthly, sub, [owner]] = await Promise.all([
      ctx.db
        .select({
          links: ofKind('link'),
          live: ofKind('link', 'live'),
          drafts: ofKind('link', 'draft'),
          parked: ofKind('link', 'parked'),
          campaigns: ofKind('campaign'),
          liveCampaigns: ofKind('campaign', 'live'),
        })
        .from(shortLinks)
        .where(eq(shortLinks.brandId, brand.id)),
      getClickStats(ctx.db, { brandId: brand.id }, { days: 7, timeZone }),
      topCodes(ctx.db, brand.id, { days: 30, includeBots: false, timeZone }, 1),
      seesMoney ? addeyMonthly(ctx.db, brand.id, brand.ownerId) : null,
      seesMoney ? getOwnerUrlSubscription(ctx.db, brand.ownerId) : null,
      ctx.db.select({ firstName: users.firstName }).from(users).where(eq(users.id, brand.ownerId)).limit(1),
    ]);
    const [period] = sub
      ? await ctx.db
          .select({ end: featureSubscriptions.currentPeriodEnd })
          .from(featureSubscriptions)
          .where(eq(featureSubscriptions.id, sub.id))
      : [];
    return {
      role,
      isOwner,
      timeZone,
      ownerFirstName: owner?.firstName ?? null,
      counts: counts!,
      clicks7d: week.windowClicks,
      clicksPrevious7d: week.previous.clicks,
      top: top ?? null,
      /** Null = this person may not see billing. */
      monthly,
      nextInvoiceOn: period?.end ?? null,
    };
  }),

  /** Does this page load? Asked while someone is typing where a code should go. */
  checkDestination: protectedProcedure
    .input(brandInput.extend({ url: httpUrl() }))
    .query(async ({ ctx, input }) => {
      const { brand, userId } = await openAddey(ctx, input.brandId, true);
      // Our server makes the request, so it can't be used to hammer someone.
      await assertRateLimit(`addey:check:${userId}`, 60, MINUTE, 'Too many checks at once. Wait a minute and try again.');
      const result = await checkDestination(input.url);
      if (result.state !== 'broken') return { ...result, suggestion: null };
      const known = await ctx.db
        .selectDistinct({ url: shortLinks.destinationUrl })
        .from(shortLinks)
        .where(and(eq(shortLinks.brandId, brand.id), isNotNull(shortLinks.destinationUrl), eq(shortLinks.failedChecks, 0)))
        .limit(500);
      return { ...result, suggestion: didYouMean(input.url, known.map((k) => k.url!)) };
    }),

  /** Someone who can't pay asks the people who can. */
  askToGoLive: protectedProcedure.input(z.object({ linkId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const [link] = await ctx.db.select().from(shortLinks).where(eq(shortLinks.id, input.linkId)).limit(1);
    if (!link) throw new TRPCError({ code: 'NOT_FOUND', message: 'Code not found' });
    const { userId } = await openAddey(ctx, link.brandId, true);
    const [me] = await ctx.db.select({ first: users.firstName, email: users.email }).from(users).where(eq(users.id, userId));
    await addRecord(ctx.db, {
      brandId: link.brandId,
      app: 'addey',
      kind: 'go_live_asked',
      title: `${me?.first ?? me?.email ?? 'A teammate'} asked to switch on ${linkLabel(link)}`,
      path: linkPath(link),
      needsAttention: true,
      actorUserId: userId,
      // Once a day is a reminder; more is nagging.
      dedupeKey: `ask:${link.id}:${new Date().toISOString().slice(0, 10)}`,
    });
  }),

  /* ── Drafts ─────────────────────────────────────────────────────────────── */

  /** Unfinished work, and finished codes that were never switched on. */
  drafts: protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
    const { brand } = await openAddey(ctx, input.brandId);
    const [unfinished, ready] = await Promise.all([
      ctx.db.select().from(linkDrafts).where(eq(linkDrafts.brandId, brand.id)).orderBy(desc(linkDrafts.updatedAt)).limit(200),
      ctx.db
        .select({
          id: shortLinks.id,
          kind: shortLinks.kind,
          nickname: shortLinks.nickname,
          slug: shortLinks.slug,
          destinationUrl: shortLinks.destinationUrl,
          isActive: shortLinks.isActive,
          clickCount: shortLinks.clickCount,
          qrConfig: shortLinks.qrConfig,
          updatedAt: shortLinks.updatedAt,
        })
        .from(shortLinks)
        .where(and(eq(shortLinks.brandId, brand.id), inState('draft')))
        .orderBy(desc(shortLinks.updatedAt))
        .limit(200),
    ]);
    return { unfinished, ready };
  }),

  /** Creates the draft, or updates it when `id` is given. */
  saveDraft: protectedProcedure
    .input(
      brandInput.extend({
        id: z.string().uuid().optional(),
        kind: z.enum(['link', 'campaign', 'bulk']),
        name: z.string().trim().min(1).max(120),
        content: draftContent,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { brand, userId } = await openAddey(ctx, input.brandId, true);
      const { id, brandId: _brand, ...fields } = input;
      if (id) {
        const [row] = await ctx.db
          .update(linkDrafts)
          .set({ ...fields, updatedAt: new Date() })
          .where(and(eq(linkDrafts.id, id), eq(linkDrafts.brandId, brand.id)))
          .returning({ id: linkDrafts.id });
        // Finished or deleted in another tab: keep the work as a new draft.
        if (row) return row;
      }
      const [row] = await ctx.db
        .insert(linkDrafts)
        .values({ ...fields, brandId: brand.id, createdByUserId: userId })
        .returning({ id: linkDrafts.id });
      await addDeskApp(ctx.db, brand.id, 'addey');
      return row!;
    }),

  removeDraft: protectedProcedure.input(brandInput.extend({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const { brand } = await openAddey(ctx, input.brandId, true);
    await ctx.db.delete(linkDrafts).where(and(eq(linkDrafts.id, input.id), eq(linkDrafts.brandId, brand.id)));
  }),

  /* ── Settings ───────────────────────────────────────────────────────────── */

  settings: protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
    const { brand } = await openAddey(ctx, input.brandId);
    const [settings, editors, [owner]] = await Promise.all([
      getLinkSettings(ctx.db, brand.id),
      editorEmails(ctx.db, brand.id),
      ctx.db.select({ email: users.email }).from(users).where(eq(users.id, brand.ownerId)).limit(1),
    ]);
    return {
      ...settings,
      qrConfig: brand.defaultLinkQrConfig ?? {},
      ownerEmail: owner?.email ?? null,
      editors: editors.length,
      brandWebsite: brand.website,
      brandPhone: brand.phone,
    };
  }),

  saveSettings: protectedProcedure
    .input(
      brandInput.extend({
        brandedPausedPage: z.boolean().optional(),
        pausedWebsite: httpUrl().nullable().optional(),
        pausedPhone: z.string().trim().min(3).max(30).nullable().optional(),
        emailCampaignSwitch: z.boolean().optional(),
        emailDestinationDown: z.boolean().optional(),
        emailMilestones: z.boolean().optional(),
        emailWeeklySummary: z.boolean().optional(),
        emailEditors: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { brandId, ...settings } = input;
      await openAddey(ctx, brandId, true);
      await saveLinkSettings(ctx.db, brandId, settings);
    }),

  /**
   * Take Addey off the brand. Live codes are switched off, which parks them for 30
   * days like any other; adding the app back finds everything where it was.
   */
  removeFromBrand: protectedProcedure.input(brandInput).mutation(async ({ ctx, input }) => {
    const { brand, userId, isOwner } = await openAddey(ctx, input.brandId);
    if (!isOwner) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner can remove Addey.' });
    }
    const live = await ctx.db
      .select()
      .from(shortLinks)
      .where(and(eq(shortLinks.brandId, brand.id), eq(shortLinks.isActive, true)));
    await switchLinksOffQuietly(ctx.db, live);
    await ctx.db
      .update(brands)
      .set({ deskApps: sql`array_remove(${brands.deskApps}, 'addey')` })
      .where(eq(brands.id, brand.id));
    await syncUrlShortenerQuantity(ctx.db, brand.ownerId);
    await addRecord(ctx.db, {
      brandId: brand.id,
      // Under Team, not Addey: the app is gone, the news isn't.
      app: 'team',
      kind: 'app_removed',
      title: live.length ? `Addey was removed and ${live.length} ${live.length === 1 ? 'code' : 'codes'} switched off` : 'Addey was removed',
      actorUserId: userId,
    });
    return { switchedOff: live.length };
  }),
});

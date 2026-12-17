/** Campaigns: a banner under everyone's emails, on and off at the right time. */
import { TRPCError } from '@trpc/server';
import { and, count, eq, isNotNull, notInArray } from 'drizzle-orm';
import { z } from 'zod';
import { signatureAnalyticsEvents as clicks, signatureCampaignBanners, signatureCampaigns } from '../../db/schema.js';
import { httpUrl } from '../../lib/http-url.js';
import { addDeskApp } from '../../modules/desk/apps.js';
import { campaignsWithBanners } from '../../modules/signatures/banners.js';
import { ensureBrandKit } from '../../modules/signatures/billing.js';
import { protectedProcedure, router } from '../../trpc/trpc.js';
import { brandInput, departmentsOf, findDepartment, openSigkitt } from './access.js';

const campaignInput = brandInput.extend({ id: z.string().uuid() });
const MAX_BANNERS = 10;

export const campaignsRouter = router({
  list: protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const [campaigns, byBanner] = await Promise.all([
      campaignsWithBanners(ctx.db, brand.id, { endedToo: true }),
      ctx.db
        .select({ campaignId: clicks.campaignId, bannerId: clicks.bannerId, n: count() })
        .from(clicks)
        .where(and(eq(clicks.brandId, brand.id), eq(clicks.isBot, false), isNotNull(clicks.campaignId)))
        .groupBy(clicks.campaignId, clicks.bannerId),
    ]);
    return campaigns.map(({ rotationCounter: _counter, signatureBrandId: _anchor, ...campaign }) => {
      const own = byBanner.filter((r) => r.campaignId === campaign.id);
      return {
        ...campaign,
        clicks: own.reduce((sum, r) => sum + r.n, 0),
        banners: campaign.banners.map((b) => ({ ...b, clicks: own.find((r) => r.bannerId === b.id)?.n ?? 0 })),
      };
    });
  }),

  /** Creates a campaign, or updates it when `id` is given. A draft may be half done. */
  save: protectedProcedure
    .input(
      brandInput.extend({
        id: z.string().uuid().optional(),
        draft: z.boolean(),
        name: z.string().trim().min(1).max(80),
        linkUrl: httpUrl().nullable(),
        startsAt: z.date().nullable(),
        endsAt: z.date().nullable(),
        departmentIds: z.array(z.string().uuid()).min(1).max(100).nullable(),
        rotationMode: z.enum(['sequential', 'random']),
        banners: z
          .array(z.object({ id: z.string().uuid().optional(), imageUrl: httpUrl(), imageKey: z.string().max(500).default(''), linkUrl: httpUrl().nullable() }))
          .max(MAX_BANNERS, `A campaign can have ${MAX_BANNERS} banners.`),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { brand, userId } = await openSigkitt(ctx, input.brandId);
      const { id, brandId: _brand, draft, banners, ...fields } = input;
      if (fields.departmentIds) {
        const departments = await departmentsOf(ctx.db, brand);
        for (const departmentId of fields.departmentIds) findDepartment(departments, departmentId);
      }
      const startsAt = fields.startsAt ?? (draft ? null : new Date());
      const refuse = (message: string) => {
        throw new TRPCError({ code: 'BAD_REQUEST', message });
      };
      if (fields.endsAt && startsAt && fields.endsAt <= startsAt) refuse('The end date is before the start date.');
      if (!draft && fields.endsAt && fields.endsAt <= new Date()) refuse('The end date has already passed.');
      if (!draft && !banners.length) refuse('A campaign needs at least one banner to go live.');

      const anchor = await ensureBrandKit(ctx.db, brand.id, userId);
      const campaignId = await ctx.db.transaction(async (tx) => {
        const values = { ...fields, startsAt, isDraft: draft };
        const [row] = id
          ? await tx
              .update(signatureCampaigns)
              .set(values)
              .where(and(eq(signatureCampaigns.id, id), eq(signatureCampaigns.brandId, brand.id)))
              .returning({ id: signatureCampaigns.id })
          : await tx
              .insert(signatureCampaigns)
              .values({ ...values, brandId: brand.id, signatureBrandId: anchor })
              .returning({ id: signatureCampaigns.id });
        if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'That campaign no longer exists.' });

        // A banner that keeps its id keeps its clicks.
        const ofCampaign = eq(signatureCampaignBanners.campaignId, row.id);
        const kept = banners.flatMap((b) => (b.id ? [b.id] : []));
        await tx.delete(signatureCampaignBanners).where(and(ofCampaign, ...(kept.length ? [notInArray(signatureCampaignBanners.id, kept)] : [])));
        for (const [sortOrder, { id: bannerId, ...banner }] of banners.entries()) {
          if (bannerId) {
            await tx
              .update(signatureCampaignBanners)
              .set({ ...banner, sortOrder })
              .where(and(ofCampaign, eq(signatureCampaignBanners.id, bannerId)));
          } else {
            await tx.insert(signatureCampaignBanners).values({ ...banner, sortOrder, campaignId: row.id });
          }
        }
        return row.id;
      });
      await addDeskApp(ctx.db, brand.id, 'sigkitt');
      return { id: campaignId };
    }),

  setActive: protectedProcedure.input(campaignInput.extend({ on: z.boolean() })).mutation(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const campaign = (await campaignsWithBanners(ctx.db, brand.id, { endedToo: true })).find((c) => c.id === input.id);
    if (!campaign) throw new TRPCError({ code: 'NOT_FOUND', message: 'That campaign no longer exists.' });
    if (input.on && !campaign.banners.length) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Add at least one banner to start showing it.' });
    }
    if (input.on && campaign.endsAt && campaign.endsAt <= new Date()) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'This campaign has ended. Give it a new end date first.' });
    }
    await ctx.db
      .update(signatureCampaigns)
      .set({ isActive: input.on, ...(input.on && { isDraft: false, startsAt: campaign.startsAt ?? new Date() }) })
      .where(eq(signatureCampaigns.id, campaign.id));
  }),

  remove: protectedProcedure.input(campaignInput).mutation(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    await ctx.db.delete(signatureCampaigns).where(and(eq(signatureCampaigns.id, input.id), eq(signatureCampaigns.brandId, brand.id)));
  }),
});

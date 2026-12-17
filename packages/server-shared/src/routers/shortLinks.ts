import { z } from 'zod';
import { httpUrl } from '../lib/http-url.js';
import { and, arrayContains, count, desc, eq, inArray, or } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc/trpc.js';
import {
  shortLinks,
  SHORT_LINK_KINDS,
  linkDestinationChanges,
  brands,
  users,
  featureSubscriptions,
  featureSubscriptionProducts,
  featureSubscriptionPrices,
} from '../db/schema.js';
import { env } from '../lib/env.js';
import { assertBrandAccess, assertBrandAccessAny } from '../trpc/permissions.js';
import {
  brandOwnerId,
  isBetaUser,
  userHasFeature,
} from '../modules/feature-subscriptions/entitlements.js';
import {
  countOwnerActiveLinks,
  getOwnerUrlSubscription,
  getUrlShortenerOffer,
  syncUrlShortenerQuantity,
} from '../modules/feature-subscriptions/per-unit.js';
import { FEATURE_KEYS } from '../modules/feature-subscriptions/feature-keys.js';
import { stripe } from '../modules/stripe/client.js';
import { retrieveCustomerOrNull } from '../modules/stripe/customer.js';
import { ensureStripeCustomerForUser } from '../modules/feature-subscriptions/stripe.js';
import {
  dailyClicks,
  getBrandDefaultQrConfig,
  getClickStats,
  getLinkAnalytics,
  listShortLinks,
  topCodes,
} from '../modules/short-links/queries.js';

// Keyset cursor helpers live in the shared query module now; re-exported here so
// the pagination unit test (and any existing importer) keeps its import path.
export { encodeCursor, decodeCursor } from '../modules/short-links/queries.js';
import { addDeskApp } from '../modules/desk/apps.js';
import { addRecord } from '../modules/desk/records.js';
import { DEFAULT_TIME_ZONE } from '../modules/desk/time-zone.js';
import { codeLiveEmail } from '../modules/email/addey-emails.js';
import { sendAddeyEmail } from '../modules/short-links/alerts.js';
import {
  deleteLink,
  linkLabel,
  linkPath,
  logDestination,
  shortDestination,
  switchLinkOff,
  switchLinkOn,
  switchLinksOn,
} from '../modules/short-links/activation.js';
import { qrConfigSchema } from '../modules/short-links/qr-config.js';
import { generateUniqueSlugs, slugFormatIssue, slugTaken, suggestSlugs, takenSlugs } from '../modules/short-links/slug.js';

/** Read access: either the editor (`links`) or read-only (`linksViewer`) staff. */
const LINKS_READ = ['links', 'linksViewer'] as const;
/** The card and the invoices: a brand's admins, like the rest of its billing. */
const BILLING = ['payments', 'staffManagement'] as const;

export const BULK_MAX = 500;

const slugInput = z.string().trim().toLowerCase();
export const tagsInput = z.array(z.string().trim().min(1).max(30)).max(10);

type Ctx = Parameters<typeof assertBrandAccess>[0];

async function loadLink(ctx: Ctx, id: string) {
  const [row] = await ctx.db.select().from(shortLinks).where(eq(shortLinks.id, id)).limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Short link not found' });
  return row;
}

/** Throws unless `brandId` may use this slug for a new code. */
async function claimSlug(ctx: Ctx, slug: string, brandId: string) {
  const issue = slugFormatIssue(slug);
  if (issue) throw new TRPCError({ code: 'BAD_REQUEST', message: `Short link: ${issue}` });
  if (await slugTaken(ctx.db, slug, brandId)) throw new TRPCError({ code: 'CONFLICT', message: 'Slug already in use' });
}

const brandTimeZone = async (ctx: Ctx, brandId: string) =>
  (await ctx.db.select({ zone: brands.timeZone }).from(brands).where(eq(brands.id, brandId)).limit(1))[0]?.zone ?? DEFAULT_TIME_ZONE;

/** Throws unless the brand's owner may have live codes. Switching off is always allowed. */
async function assertMayGoLive(ctx: Ctx, ownerId: string | null) {
  if (ownerId && !(await userHasFeature(ctx.db, ownerId, FEATURE_KEYS.URL_SHORTENER))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'A short-link subscription is required to activate links. Please subscribe to continue.',
    });
  }
}

/**
 * The brand owner's URL-shortener feature subscription's Stripe ids (most recent
 * match, regardless of status — past invoices of a cancelled sub still count).
 * Filtering invoices by this subscription id is what keeps the Billing invoices
 * list to ONLY short-link charges. Null when none / no Stripe ids.
 */
async function ownerUrlStripeSub(
  db: Parameters<typeof assertBrandAccess>[0]['db'],
  ownerId: string,
): Promise<{ stripeSubscriptionId: string | null; stripeCustomerId: string | null } | null> {
  const [row] = await db
    .select({
      stripeSubscriptionId: featureSubscriptions.stripeSubscriptionId,
      stripeCustomerId: featureSubscriptions.stripeCustomerId,
    })
    .from(featureSubscriptions)
    .innerJoin(
      featureSubscriptionProducts,
      eq(featureSubscriptions.productId, featureSubscriptionProducts.id),
    )
    .where(
      and(
        eq(featureSubscriptions.userId, ownerId),
        // The URL-shortener product specifically (primary or additional key) —
        // NOT any per-unit product, so a signatures sub never leaks into the
        // links invoice list (and vice-versa).
        or(
          eq(featureSubscriptionProducts.featureKey, FEATURE_KEYS.URL_SHORTENER),
          arrayContains(featureSubscriptionProducts.featureKeys, [
            FEATURE_KEYS.URL_SHORTENER,
          ]),
        ),
      ),
    )
    .orderBy(desc(featureSubscriptions.createdAt))
    .limit(1);
  return row ?? null;
}

export const shortLinksRouter = router({
  list: protectedProcedure
    .input(
      z.object({
        brandId: z.string().uuid(),
        search: z.string().trim().optional(),
        // The Links screen lists plain links only; campaigns have their own screen
        // (campaigns.list). Omit to list both kinds.
        kind: z.enum(SHORT_LINK_KINDS).optional(),
        // Filter by active state: true=active, false=inactive, omit=all.
        isActive: z.boolean().optional(),
        state: z.enum(['live', 'draft', 'parked']).optional(),
        limit: z.number().min(1).max(100).default(50),
        // Keyset cursor: base64 of `<createdAt ISO>|<id>` of the last seen row.
        cursor: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, LINKS_READ);
      // Shared query core (keyset pagination on (createdAt, id)) — also used by
      // the AI chatbot's list_short_links tool so the two never drift.
      const { brandId, ...opts } = input;
      const { items, nextCursor } = await listShortLinks(ctx.db, brandId, opts);
      const week = await dailyClicks(ctx.db, items.map((l) => l.id), 7, await brandTimeZone(ctx, brandId));
      return { items: items.map((l) => ({ ...l, week: week.get(l.id)! })), nextCursor };
    }),

  byId: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const row = await loadLink(ctx, input.id);
      await assertBrandAccessAny(ctx, row.brandId, LINKS_READ);
      const person = { firstName: users.firstName, lastName: users.lastName };
      const name = (p?: { firstName: string | null; lastName: string | null } | null) =>
        [p?.firstName, p?.lastName].filter(Boolean).join(' ') || null;
      const [[creator], history] = await Promise.all([
        row.createdByUserId ? ctx.db.select(person).from(users).where(eq(users.id, row.createdByUserId)).limit(1) : [],
        ctx.db
          .select({
            id: linkDestinationChanges.id,
            url: linkDestinationChanges.destinationUrl,
            at: linkDestinationChanges.createdAt,
            by: person,
          })
          .from(linkDestinationChanges)
          .leftJoin(users, eq(linkDestinationChanges.actorUserId, users.id))
          .where(eq(linkDestinationChanges.linkId, row.id))
          .orderBy(desc(linkDestinationChanges.createdAt))
          .limit(20),
      ]);
      return { ...row, createdBy: name(creator), history: history.map((h) => ({ ...h, by: name(h.by) })) };
    }),

  /** Can this brand have this short link? With ideas for similar ones if not. */
  checkSlug: protectedProcedure
    .input(z.object({ slug: slugInput, brandId: z.string().uuid().optional() }))
    .query(async ({ ctx, input }): Promise<{ available: boolean; reason?: string; suggestions: string[] }> => {
      const { slug, brandId } = input;
      if (brandId) await assertBrandAccessAny(ctx, brandId, LINKS_READ);
      const reason = slugFormatIssue(slug);
      if (reason) return { available: false, reason, suggestions: [] };
      if (!(await slugTaken(ctx.db, slug, brandId))) return { available: true, suggestions: [] };
      const [brand] = brandId
        ? await ctx.db.select({ name: brands.businessName }).from(brands).where(eq(brands.id, brandId)).limit(1)
        : [];
      return {
        available: false,
        reason: 'Already taken',
        suggestions: brand ? await suggestSlugs(ctx.db, slug, { id: brandId!, name: brand.name }) : [],
      };
    }),

  /**
   * Billing/entitlement status for the Links page. Short links are billed $1 per
   * active link / month (owner-scoped); beta users get them free. The UI uses
   * this to render the cost banner and to start checkout BEFORE the first create.
   */
  entitlement: protectedProcedure
    .input(z.object({ brandId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, LINKS_READ);
      const ownerId = await brandOwnerId(ctx.db, input.brandId);
      const empty = {
        entitled: false,
        betaExempt: false,
        activeCount: 0,
        unitAmount: null as number | null,
        // Actual monthly bill = Σ each active link's locked price (grandfathered).
        monthlyTotal: 0,
        // What a NEW link would cost going forward (the current offer price).
        newLinkAmount: null as number | null,
        // Same, for a new CAMPAIGN (a scheduled link — its own, higher rate).
        newCampaignAmount: null as number | null,
        // Active counts split by kind, so each screen can show its own subtotal.
        activeLinkCount: 0,
        activeCampaignCount: 0,
        // Per-price grouping of active links, for a "3 × $10 · 1 × $1" breakdown.
        breakdown: [] as { amount: number; count: number }[],
        currency: 'AUD',
        priceId: null as string | null,
        // The campaign tier's price — what checkout must use when the first thing
        // a brand switches on is a campaign rather than a plain link.
        campaignPriceId: null as string | null,
        product: null as null | {
          id: string;
          slug: string;
          name: string;
          cardTitle: string | null;
          cardSubtitle: string | null;
          cardDescription: string | null;
          cardButtonLabel: string | null;
        },
      };
      if (!ownerId) return empty;

      const [
        betaExempt,
        entitled,
        activeCount,
        activeLinkCount,
        activeCampaignCount,
        offer,
        campaignOffer,
        sub,
      ] = await Promise.all([
        isBetaUser(ctx.db, ownerId),
        userHasFeature(ctx.db, ownerId, FEATURE_KEYS.URL_SHORTENER),
        countOwnerActiveLinks(ctx.db, ownerId),
        countOwnerActiveLinks(ctx.db, ownerId, 'link'),
        countOwnerActiveLinks(ctx.db, ownerId, 'campaign'),
        getUrlShortenerOffer(ctx.db, 'link'),
        getUrlShortenerOffer(ctx.db, 'campaign'),
        getOwnerUrlSubscription(ctx.db, ownerId),
      ]);

      // Existing subscribers are GRANDFATHERED: show (and bill) the rate they
      // subscribed at — the snapshot on their subscription — not the current
      // offer. Prospects (no active sub) see the live offer price.
      const unitAmount = sub ? Number(sub.amount) : (offer?.unitAmount ?? null);
      const currency = sub?.currency ?? offer?.currency ?? 'AUD';

      // Per-link grandfathering: active links can sit at DIFFERENT prices (each
      // locked at activation — see short_links.billedPriceId). Group them by their
      // locked price to compute the true monthly bill and a per-price breakdown.
      // A null lock falls back to the owner's subscription/offer rate.
      const fallbackUnit = sub ? Number(sub.amount) : (offer?.unitAmount ?? 0);
      const lockedRows = await ctx.db
        .select({ amount: featureSubscriptionPrices.amount, n: count() })
        .from(shortLinks)
        .innerJoin(brands, eq(shortLinks.brandId, brands.id))
        .leftJoin(
          featureSubscriptionPrices,
          eq(shortLinks.billedPriceId, featureSubscriptionPrices.id),
        )
        .where(and(eq(brands.ownerId, ownerId), eq(shortLinks.isActive, true)))
        .groupBy(featureSubscriptionPrices.amount);
      const breakdown = lockedRows.map((r) => ({
        amount: r.amount != null ? Number(r.amount) : fallbackUnit,
        count: Number(r.n),
      }));
      // Beta users are entitled for free — never surface a charge for them.
      const monthlyTotal = betaExempt
        ? 0
        : breakdown.reduce((sum, b) => sum + b.amount * b.count, 0);

      return {
        entitled, // true when beta OR an active subscription is held
        betaExempt,
        activeCount,
        unitAmount,
        monthlyTotal,
        // What a NEW link / campaign costs going forward — the current offers.
        newLinkAmount: offer?.unitAmount ?? null,
        newCampaignAmount: campaignOffer?.unitAmount ?? null,
        activeLinkCount,
        activeCampaignCount,
        breakdown,
        currency,
        priceId: offer?.priceId ?? null,
        campaignPriceId: campaignOffer?.priceId ?? null,
        product: offer?.product
          ? {
              id: offer.product.id,
              slug: offer.product.slug,
              name: offer.product.name,
              cardTitle: offer.product.cardTitle,
              cardSubtitle: offer.product.cardSubtitle,
              cardDescription: offer.product.cardDescription,
              cardButtonLabel: offer.product.cardButtonLabel,
            }
          : null,
      };
    }),

  /** Always created switched off, and free. Billing starts when it is switched on. */
  create: protectedProcedure
    .input(
      z.object({
        brandId: z.string().uuid(),
        slug: slugInput,
        destinationUrl: httpUrl(),
        nickname: z.string().trim().min(1),
        tags: tagsInput.default([]),
        qrConfig: qrConfigSchema.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccess(ctx, input.brandId, 'links');
      await claimSlug(ctx, input.slug, input.brandId);
      const [row] = await ctx.db
        .insert(shortLinks)
        .values({
          ...input,
          qrConfig: input.qrConfig ?? {},
          isActive: false,
          disabledAt: new Date(),
          createdByUserId: ctx.user.id,
        })
        .returning();
      await logDestination(ctx.db, row!.id, input.destinationUrl, ctx.user.id);
      await addDeskApp(ctx.db, input.brandId, 'addey');
      return row!;
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        slug: slugInput.optional(),
        destinationUrl: httpUrl().optional(),
        nickname: z.string().trim().min(1).optional(),
        tags: tagsInput.optional(),
        qrConfig: qrConfigSchema.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await loadLink(ctx, input.id);
      await assertBrandAccess(ctx, existing.brandId, 'links');

      if (input.slug && input.slug !== existing.slug) {
        if (existing.firstLiveAt) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'This code has been live, so its short link can’t change: printed copies would stop working.',
          });
        }
        await claimSlug(ctx, input.slug, existing.brandId);
      }

      const { id, ...changes } = input;
      const moved = !!changes.destinationUrl && changes.destinationUrl !== existing.destinationUrl;
      const [row] = await ctx.db
        .update(shortLinks)
        // What we knew about the old page says nothing about the new one.
        .set({ ...changes, ...(moved ? { failedChecks: 0, failingSince: null, failure: null } : {}) })
        .where(eq(shortLinks.id, id))
        .returning();

      if (moved) {
        await logDestination(ctx.db, id, changes.destinationUrl!, ctx.user.id);
        await addRecord(ctx.db, {
          brandId: existing.brandId,
          app: 'addey',
          kind: 'destination_changed',
          title: `${linkLabel(row!)} now opens ${shortDestination(changes.destinationUrl!)}`,
          path: linkPath(row!),
          actorUserId: ctx.user.id,
        });
      }
      return row!;
    }),

  toggleActive: protectedProcedure
    .input(z.object({ id: z.string().uuid(), isActive: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const existing = await loadLink(ctx, input.id);
      await assertBrandAccess(ctx, existing.brandId, 'links');
      const ownerId = await brandOwnerId(ctx.db, existing.brandId);
      // The UI starts checkout before reaching here; this is the server-side backstop.
      if (input.isActive) await assertMayGoLive(ctx, ownerId);

      const row = await (input.isActive ? switchLinkOn : switchLinkOff)(ctx.db, existing, ctx.user.id);

      // Active-link set changed → re-bill the owner (per-price Stripe items).
      if (ownerId) await syncUrlShortenerQuantity(ctx.db, ownerId);

      if (input.isActive && !existing.isActive) {
        // Not awaited: the code is live whether or not a mail server is quick today.
        void (async () => {
          const [price] = row.billedPriceId
            ? await ctx.db
                .select({ amount: featureSubscriptionPrices.amount, currency: featureSubscriptionPrices.currency })
                .from(featureSubscriptionPrices)
                .where(eq(featureSubscriptionPrices.id, row.billedPriceId))
            : [];
          const free = !ownerId || (await isBetaUser(ctx.db, ownerId));
          const amount =
            price && !free
              ? new Intl.NumberFormat('en-AU', { style: 'currency', currency: price.currency }).format(Number(price.amount))
              : null;
          await sendAddeyEmail(ctx.db, row.brandId, null, (brand) => codeLiveEmail(brand, row, amount));
        })().catch((err: unknown) => console.error('[addey] live email failed', err));
      }
      return row;
    }),

  /** "Switch all on" after a bulk create. */
  switchOnMany: protectedProcedure
    .input(z.object({ brandId: z.string().uuid(), ids: z.array(z.string().uuid()).min(1).max(BULK_MAX) }))
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccess(ctx, input.brandId, 'links');
      const ownerId = await brandOwnerId(ctx.db, input.brandId);
      await assertMayGoLive(ctx, ownerId);
      const rows = await ctx.db
        .select()
        .from(shortLinks)
        .where(and(eq(shortLinks.brandId, input.brandId), inArray(shortLinks.id, input.ids)));
      const switchedOn = await switchLinksOn(ctx.db, rows, ctx.user.id);
      if (ownerId) await syncUrlShortenerQuantity(ctx.db, ownerId);
      return { switchedOn };
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const existing = await loadLink(ctx, input.id);
      await assertBrandAccess(ctx, existing.brandId, 'links');
      await deleteLink(ctx.db, existing, ctx.user.id);

      // One fewer active link → prorate the owner's subscription quantity down.
      const ownerId = await brandOwnerId(ctx.db, existing.brandId);
      if (ownerId) await syncUrlShortenerQuantity(ctx.db, ownerId);

      return { id: input.id };
    }),

  /**
   * Create many links at once. Rows that can't be used are reported and the rest
   * are created, switched off and free.
   */
  bulkCreate: protectedProcedure
    .input(
      z.object({
        brandId: z.string().uuid(),
        qrConfig: qrConfigSchema.optional(),
        items: z
          .array(
            z.object({
              destinationUrl: z.string().trim(),
              nickname: z.string().trim().optional(),
              slug: slugInput.optional(),
            }),
          )
          .min(1)
          .max(BULK_MAX),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccess(ctx, input.brandId, 'links');

      const asked = input.items.flatMap((i) => (i.slug ? [i.slug] : []));
      const taken = await takenSlugs(ctx.db, asked, input.brandId);
      const claimed = new Set<string>();
      const seen = new Set<string>();
      const errors: { row: number; destinationUrl: string; error: string }[] = [];
      const good: { destinationUrl: string; nickname: string; slug: string | null }[] = [];

      input.items.forEach((item, row) => {
        const nickname = item.nickname || item.destinationUrl.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
        const key = `${nickname.toLowerCase()}|${item.destinationUrl}`;
        const error = !httpUrl().safeParse(item.destinationUrl).success || !/\..+/.test(item.destinationUrl)
          ? 'Invalid URL'
          : item.slug && slugFormatIssue(item.slug)
            ? `Short link: ${slugFormatIssue(item.slug)}`
            : item.slug && (taken.has(item.slug) || claimed.has(item.slug))
              ? 'Short link taken'
              : !item.slug && seen.has(key)
                ? 'Duplicate'
                : null;
        if (error) {
          errors.push({ row, destinationUrl: item.destinationUrl, error });
          return;
        }
        seen.add(key);
        if (item.slug) claimed.add(item.slug);
        good.push({ destinationUrl: item.destinationUrl, nickname, slug: item.slug ?? null });
      });

      if (!good.length) return { created: [], errors, createdCount: 0 };

      const spare = await generateUniqueSlugs(ctx.db, good.filter((g) => !g.slug).length, claimed);
      // One timestamp for the batch would leave the list in no particular order;
      // a millisecond apart keeps it in the order it was pasted.
      const now = Date.now();
      const created = await ctx.db.transaction(async (tx) => {
        const rows = await tx
          .insert(shortLinks)
          .values(
            good.map((g, i) => ({
              ...g,
              slug: g.slug ?? spare.pop()!,
              brandId: input.brandId,
              qrConfig: input.qrConfig ?? {},
              isActive: false,
              disabledAt: new Date(now),
              createdAt: new Date(now - i),
              createdByUserId: ctx.user.id,
            })),
          )
          .returning();
        await tx
          .insert(linkDestinationChanges)
          .values(rows.map((r) => ({ linkId: r.id, destinationUrl: r.destinationUrl!, actorUserId: ctx.user.id })));
        return rows;
      });
      await addDeskApp(ctx.db, input.brandId, 'addey');
      return { created, errors, createdCount: created.length };
    }),

  /** Click analytics across every code of a brand. */
  analytics: protectedProcedure
    .input(
      z.object({
        brandId: z.string().uuid(),
        // Window for the event-based series/breakdowns (clickCount totals are
        // all-time and ignore this).
        days: z.number().min(1).max(365).default(30),
        // Prefetch / crawler hits are excluded by default; toggle to reveal them.
        includeBots: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, LINKS_READ);
      const opts = { days: input.days, includeBots: input.includeBots, timeZone: await brandTimeZone(ctx, input.brandId) };
      // Shared analytics core — the AI chatbot's get_link_analytics tool returns
      // a subset of this same computation, so the numbers can't diverge.
      const [stats, top] = await Promise.all([
        getLinkAnalytics(ctx.db, input.brandId, opts),
        topCodes(ctx.db, input.brandId, opts, 10),
      ]);
      return { ...stats, top };
    }),

  /** The same for one code, plus its all-time total. */
  linkAnalytics: protectedProcedure
    .input(
      z.object({
        linkId: z.string().uuid(),
        days: z.number().min(1).max(365).default(30),
        includeBots: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const link = await loadLink(ctx, input.linkId);
      await assertBrandAccessAny(ctx, link.brandId, LINKS_READ);
      const stats = await getClickStats(
        ctx.db,
        { brandId: link.brandId, linkId: link.id },
        { days: input.days, includeBots: input.includeBots, timeZone: await brandTimeZone(ctx, link.brandId) },
      );
      return { totalClicks: link.clickCount, ...stats };
    }),

  /* ── Settings: per-brand default QR design ─────────────────────────────── */

  /** The brand's default QR design (seeds new links). Null when unset. */
  defaultQrConfig: protectedProcedure
    .input(z.object({ brandId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, LINKS_READ);
      return getBrandDefaultQrConfig(ctx.db, input.brandId);
    }),

  /** Save the brand's default QR design (editor only). */
  setDefaultQrConfig: protectedProcedure
    .input(z.object({ brandId: z.string().uuid(), qrConfig: qrConfigSchema }))
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccess(ctx, input.brandId, 'links');
      await ctx.db
        .update(brands)
        .set({ defaultLinkQrConfig: input.qrConfig })
        .where(eq(brands.id, input.brandId));
      return { ok: true as const };
    }),

  /* ── Billing: Stripe card on file + links-only invoices ────────────────── */

  /** Stripe publishable key for the in-app card form (null when Stripe is off). */
  billingConfig: protectedProcedure.query(() => ({
    publishableKey: env.STRIPE_PUBLISHABLE_KEY ?? null,
  })),

  /** The brand owner's saved card (default payment method on the customer), or null. */
  paymentMethod: protectedProcedure
    .input(z.object({ brandId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, BILLING);
      if (!stripe) return null;
      const ownerId = await brandOwnerId(ctx.db, input.brandId);
      if (!ownerId) return null;
      const [owner] = await ctx.db
        .select({ cust: users.stripeCustomerId })
        .from(users)
        .where(eq(users.id, ownerId))
        .limit(1);
      if (!owner?.cust) return null;

      // Tolerant read: a stale/foreign stored id (cloned prod DB, deleted
      // customer) means "no card on file", not a 500 on the billing screen.
      const customer = await retrieveCustomerOrNull(owner.cust);
      if (!customer) return null;
      const defaultPm = customer.invoice_settings?.default_payment_method;
      const defaultPmId =
        typeof defaultPm === 'string' ? defaultPm : (defaultPm?.id ?? null);

      const pms = await stripe.paymentMethods.list({
        customer: owner.cust,
        type: 'card',
        limit: 5,
      });
      const chosen =
        pms.data.find((p) => p.id === defaultPmId) ?? pms.data[0] ?? null;
      const card = chosen?.card;
      if (!card) return null;
      return {
        brand: card.brand,
        last4: card.last4,
        expMonth: card.exp_month,
        expYear: card.exp_year,
      };
    }),

  /** Past Stripe invoices for the brand owner's URL-shortener subscription ONLY. */
  invoices: protectedProcedure
    .input(z.object({ brandId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, BILLING);
      if (!stripe) return [];
      const ownerId = await brandOwnerId(ctx.db, input.brandId);
      if (!ownerId) return [];
      const sub = await ownerUrlStripeSub(ctx.db, ownerId);
      if (!sub?.stripeSubscriptionId || !sub.stripeCustomerId) return [];

      const res = await stripe.invoices.list({
        customer: sub.stripeCustomerId,
        subscription: sub.stripeSubscriptionId,
        limit: 24,
      });
      return res.data.map((inv) => ({
        id: inv.id,
        number: inv.number ?? inv.id,
        created: inv.created ? new Date(inv.created * 1000) : null,
        periodStart: inv.period_start ? new Date(inv.period_start * 1000) : null,
        periodEnd: inv.period_end ? new Date(inv.period_end * 1000) : null,
        amount: (inv.amount_paid || inv.amount_due || inv.total || 0) / 100,
        currency: (inv.currency ?? 'aud').toUpperCase(),
        status: inv.status ?? 'open',
        pdfUrl: inv.invoice_pdf ?? null,
        hostedUrl: inv.hosted_invoice_url ?? null,
      }));
    }),

  /** Begin adding/updating the owner's card — returns a SetupIntent client secret. */
  createSetupIntent: protectedProcedure
    .input(z.object({ brandId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, BILLING);
      if (!stripe)
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Stripe not configured' });
      const ownerId = await brandOwnerId(ctx.db, input.brandId);
      if (!ownerId)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Brand owner not found' });
      const customer = await ensureStripeCustomerForUser(ctx.db, ownerId);
      const intent = await stripe.setupIntents.create({
        customer,
        payment_method_types: ['card'],
        usage: 'off_session',
      });
      return { clientSecret: intent.client_secret };
    }),

  /** After the SetupIntent succeeds, make the new card the customer's default. */
  setDefaultPaymentMethod: protectedProcedure
    .input(z.object({ brandId: z.string().uuid(), paymentMethodId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, BILLING);
      if (!stripe)
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Stripe not configured' });
      const ownerId = await brandOwnerId(ctx.db, input.brandId);
      if (!ownerId)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Brand owner not found' });
      const customer = await ensureStripeCustomerForUser(ctx.db, ownerId);
      // The SetupIntent already attached the PM to this customer; attach is a
      // best-effort no-op guard in case it wasn't. Then set it as the default so
      // future invoices (and the next quantity proration) charge the new card.
      try {
        await stripe.paymentMethods.attach(input.paymentMethodId, { customer });
      } catch {
        /* already attached */
      }
      await stripe.customers.update(customer, {
        invoice_settings: { default_payment_method: input.paymentMethodId },
      });
      return { ok: true as const };
    }),
});

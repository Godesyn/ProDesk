/**
 * Link campaigns — a short link whose destination CHANGES ON A SCHEDULE.
 *
 * A campaign is a `short_links` row with kind='campaign', so it shares the whole
 * short-link pipeline: one globally-unique slug, the same QR styling, the same
 * click analytics, the same activate-to-bill gate. What it adds is a set of
 * `link_destination_windows` — dated overrides of the campaign's DEFAULT
 * destination. Outside every window a visitor gets the default: either a fallback
 * URL, or a plain-text message shown instead of redirecting ("No promotions right
 * now"). Exactly one of those two must be set.
 *
 * Campaigns bill at their own higher per-unit rate ($3 vs $1), which is simply a
 * second tier of the same URL-shortener product — activation stamps that tier's
 * price onto `billedPriceId` and the existing per-unit sync meters it as its own
 * Stripe item. Creating a campaign is FREE; the gate is on ENABLING it, exactly
 * like plain links (see shortLinks.toggleActive).
 *
 * Slug creation, toggling, deletion, QR styling and analytics all stay on the
 * `shortLinks` router — this router owns only the campaign-shaped extras: the
 * scheduled-destination default and the windows themselves.
 */
import { z } from 'zod';
import { httpUrl } from '../lib/http-url.js';
import { and, asc, eq, notInArray } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc/trpc.js';
import { linkDestinationWindows, shortLinks } from '../db/schema.js';
import { assertBrandAccess, assertBrandAccessAny } from '../trpc/permissions.js';
import { brandOwnerId } from '../modules/feature-subscriptions/entitlements.js';
import {
  countOwnerActiveLinks,
  getUrlShortenerOffer,
  syncUrlShortenerQuantity,
} from '../modules/feature-subscriptions/per-unit.js';
import { addDeskApp } from '../modules/desk/apps.js';
import { addRecord } from '../modules/desk/records.js';
import { deleteLink, linkLabel, linkPath } from '../modules/short-links/activation.js';
import { qrConfigSchema } from '../modules/short-links/qr-config.js';
import { tagsInput } from './shortLinks.js';
import {
  clicksByWindow,
  listCampaignsWithSchedule,
  windowsByLink,
} from '../modules/short-links/queries.js';
import {
  generateUniqueSlug,
  slugFormatIssue,
  slugTaken,
} from '../modules/short-links/slug.js';
import {
  activeWindow,
  findOverlap,
  nextScheduleChange,
  resolveCampaignDestination,
} from '../modules/short-links/campaign-schedule.js';

/** Read access: either the editor (`links`) or read-only (`linksViewer`) staff. */
const LINKS_READ = ['links', 'linksViewer'] as const;

/**
 * The campaign DEFAULT: a fallback URL, or text to display instead of
 * redirecting. Exactly one — both would be ambiguous, neither leaves nothing to
 * serve outside the windows (and violates short_links_destination_ck).
 */
const fallbackSchema = z
  .object({
    fallbackUrl: httpUrl().nullable().optional(),
    fallbackText: z.string().trim().min(1).max(500).nullable().optional(),
  })
  .refine(
    (v) => !(v.fallbackUrl && v.fallbackText),
    'Give either a fallback URL or fallback text, not both.',
  );

const windowFields = z.object({
  label: z.string().trim().max(120).nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  destinationUrl: httpUrl(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
});
const endsAfterStart = (v: { startsAt: Date; endsAt: Date }) => v.endsAt > v.startsAt;
const ENDS_AFTER_START = 'The window must end after it starts.';
const windowInputSchema = windowFields.refine(endsAfterStart, ENDS_AFTER_START);

type Schedule = Pick<typeof linkDestinationWindows.$inferSelect, 'startsAt' | 'endsAt'> & { label?: string | null };

/** A code can only point to one page at a time. */
function assertNoOverlap(windows: readonly Schedule[]) {
  const clash = findOverlap(windows);
  if (!clash) return;
  const name = (w: Schedule) => (w.label ? `“${w.label}”` : 'another window');
  throw new TRPCError({
    code: 'CONFLICT',
    message: `${name(clash.later)} starts before ${name(clash.earlier)} ends. A code can only point to one page at a time.`,
  });
}

/**
 * Load a campaign and gate access on its brand. `write` picks the editor
 * permission; reads accept the viewer role too. Throws NOT_FOUND for a missing
 * row, another brand's row, or a plain link (so campaign procedures can never be
 * aimed at a non-campaign).
 */
async function loadCampaign(
  ctx: Parameters<typeof assertBrandAccess>[0],
  id: string,
  write: boolean,
) {
  const [row] = await ctx.db
    .select()
    .from(shortLinks)
    .where(eq(shortLinks.id, id))
    .limit(1);
  if (!row || row.kind !== 'campaign') {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Campaign not found' });
  }
  if (write) await assertBrandAccess(ctx, row.brandId, 'links');
  else await assertBrandAccessAny(ctx, row.brandId, LINKS_READ);
  return row;
}

/** Resolve a window id to its campaign, gating on the campaign's brand. */
async function loadWindow(
  ctx: Parameters<typeof assertBrandAccess>[0],
  windowId: string,
) {
  const [win] = await ctx.db
    .select()
    .from(linkDestinationWindows)
    .where(eq(linkDestinationWindows.id, windowId))
    .limit(1);
  if (!win) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Window not found' });
  }
  const campaign = await loadCampaign(ctx, win.linkId, true);
  return { win, campaign };
}

export const linkCampaignsRouter = router({
  /**
   * The brand's campaigns, each with its windows and the destination it serves
   * RIGHT NOW — resolved through the shared schedule rule the redirector uses, so
   * the dashboard can't disagree with what visitors actually get.
   */
  list: protectedProcedure
    .input(
      z.object({
        brandId: z.string().uuid(),
        search: z.string().trim().optional(),
        isActive: z.boolean().optional(),
        limit: z.number().min(1).max(100).default(50),
        cursor: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, LINKS_READ);
      const { brandId, ...opts } = input;
      return listCampaignsWithSchedule(ctx.db, brandId, opts);
    }),

  /** One campaign with its full schedule, for the detail screen. */
  byId: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const campaign = await loadCampaign(ctx, input.id, false);
      const [windows, clicks] = await Promise.all([
        ctx.db
          .select()
          .from(linkDestinationWindows)
          .where(eq(linkDestinationWindows.linkId, campaign.id))
          .orderBy(asc(linkDestinationWindows.startsAt)),
        clicksByWindow(ctx.db, campaign.id),
      ]);
      const now = new Date();
      return {
        ...campaign,
        windows: windows.map((w) => ({ ...w, clicks: clicks.get(w.id) ?? 0 })),
        current: resolveCampaignDestination(campaign, windows, now),
        activeWindowId: activeWindow(windows, now)?.id ?? null,
        nextChangeAt: nextScheduleChange(windows, now),
      };
    }),

  /**
   * Create a campaign. Like a plain link it is created INACTIVE and FREE — the
   * $3/month charge starts only when the user switches it on
   * (shortLinks.toggleActive), which is where the entitlement gate lives.
   *
   * Windows can be supplied up front or added later; a campaign with none simply
   * always serves its default.
   */
  create: protectedProcedure
    .input(
      z.object({
        brandId: z.string().uuid(),
        // Omit to have one generated — the AI tool and the UI's "automatic
        // ending" mode both rely on that.
        slug: z.string().trim().toLowerCase().optional(),
        nickname: z.string().trim().min(1),
        windows: z.array(windowInputSchema).max(50).default([]),
        tags: tagsInput.default([]),
        qrConfig: qrConfigSchema.optional(),
      }).and(fallbackSchema),
    )
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccess(ctx, input.brandId, 'links');
      if (!input.fallbackUrl && !input.fallbackText) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'A campaign needs a fallback: either a URL to send visitors to, or text to show them, outside its scheduled windows.',
        });
      }

      assertNoOverlap(input.windows);

      // Slug format + global uniqueness are the short-link rules — campaigns
      // share ONE slug namespace with plain links (the redirector resolves a bare
      // /:slug without knowing the kind).
      let slug = input.slug;
      if (slug) {
        const issue = slugFormatIssue(slug);
        if (issue) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: `Slug: ${issue}` });
        }
        if (await slugTaken(ctx.db, slug, input.brandId)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Slug already in use' });
        }
      } else {
        slug = await generateUniqueSlug(ctx.db);
      }

      // Insert the campaign and its windows together: a half-created campaign
      // (rows but no schedule, or vice versa) would serve the wrong destination.
      const campaign = await ctx.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(shortLinks)
          .values({
            brandId: input.brandId,
            kind: 'campaign',
            slug,
            destinationUrl: input.fallbackUrl ?? null,
            fallbackText: input.fallbackText ?? null,
            nickname: input.nickname,
            tags: input.tags,
            qrConfig: input.qrConfig ?? {},
            isActive: false,
            disabledAt: new Date(),
            createdByUserId: ctx.user.id,
          })
          .returning();

        if (input.windows.length) {
          await tx.insert(linkDestinationWindows).values(
            input.windows.map((w) => ({
              linkId: row.id,
              ...w,
              createdByUserId: ctx.user.id,
            })),
          );
        }
        return row;
      });
      await addDeskApp(ctx.db, input.brandId, 'addey');
      return campaign;
    }),

  /**
   * Edit a campaign's default destination (and/or its label). Passing
   * `fallbackUrl` switches it to redirect mode and clears the text; passing
   * `fallbackText` does the reverse — a campaign is always exactly one of the two.
   * Slug and QR edits stay on shortLinks.update.
   */
  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        nickname: z.string().trim().min(1).optional(),
      }).and(fallbackSchema),
    )
    .mutation(async ({ ctx, input }) => {
      const campaign = await loadCampaign(ctx, input.id, true);

      const patch: Partial<typeof shortLinks.$inferInsert> = {};
      if (input.nickname !== undefined) patch.nickname = input.nickname;
      // The two fallback modes are mutually exclusive, so setting one always
      // clears the other — otherwise a stale value would resurface if the user
      // later cleared the new one.
      if (input.fallbackUrl !== undefined && input.fallbackUrl !== null) {
        patch.destinationUrl = input.fallbackUrl;
        patch.fallbackText = null;
      } else if (input.fallbackText !== undefined && input.fallbackText !== null) {
        patch.fallbackText = input.fallbackText;
        patch.destinationUrl = null;
      }
      if (Object.keys(patch).length === 0) return campaign;

      // Never leave a campaign with nothing to serve outside its windows (the
      // check constraint would reject it anyway — this is the friendly error).
      const nextUrl = patch.destinationUrl ?? (patch.fallbackText ? null : campaign.destinationUrl);
      const nextText = patch.fallbackText ?? (patch.destinationUrl ? null : campaign.fallbackText);
      if (!nextUrl && !nextText) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'A campaign must keep either a fallback URL or fallback text.',
        });
      }

      const [row] = await ctx.db
        .update(shortLinks)
        .set(patch)
        .where(eq(shortLinks.id, campaign.id))
        .returning();
      return row;
    }),

  /* ── Destination windows ────────────────────────────────────────────────── */

  /**
   * Replace the whole schedule and what shows between windows, in one go, so a
   * live code never serves a half-saved one. On a live campaign, what has already
   * happened stays as it was: a window that has ended can't change, and the one
   * showing now can only end at a different time (or be removed).
   */
  saveSchedule: protectedProcedure
    .input(
      z
        .object({
          id: z.string().uuid(),
          windows: z
            .array(windowFields.extend({ id: z.string().uuid().optional() }).refine(endsAfterStart, ENDS_AFTER_START))
            .max(50),
        })
        .and(fallbackSchema),
    )
    .mutation(async ({ ctx, input }) => {
      const campaign = await loadCampaign(ctx, input.id, true);
      if (!input.fallbackUrl && !input.fallbackText) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Say what to show when nothing is scheduled.' });
      }
      const now = new Date();
      const refuse = (message: string) => {
        throw new TRPCError({ code: 'BAD_REQUEST', message });
      };

      await ctx.db.transaction(async (tx) => {
        const saved = await tx
          .select()
          .from(linkDestinationWindows)
          .where(eq(linkDestinationWindows.linkId, campaign.id));
        const before = new Map(saved.map((w) => [w.id, w]));

        for (const w of input.windows) {
          const was = w.id ? before.get(w.id) : undefined;
          if (w.id && !was) refuse('One of these windows was removed by someone else. Reload and try again.');
          const name = w.label || 'This window';
          const same = (key: 'startsAt' | 'endsAt') => was?.[key].getTime() === w[key].getTime();
          if (w.endsAt <= now && !same('endsAt')) refuse(`${name} would already be over. Pick an end date in the future.`);
          if (!campaign.isActive || !was || was.startsAt > now) continue;
          if (!same('startsAt') || w.destinationUrl !== was.destinationUrl) {
            refuse(`${name} has already started, so only its end date can change.`);
          }
        }
        assertNoOverlap(input.windows);

        const keep = input.windows.flatMap((w) => (w.id ? [w.id] : []));
        await tx
          .delete(linkDestinationWindows)
          .where(and(eq(linkDestinationWindows.linkId, campaign.id), ...(keep.length ? [notInArray(linkDestinationWindows.id, keep)] : [])));
        for (const { id, ...fields } of input.windows) {
          if (id) await tx.update(linkDestinationWindows).set(fields).where(eq(linkDestinationWindows.id, id));
          else await tx.insert(linkDestinationWindows).values({ ...fields, linkId: campaign.id, createdByUserId: ctx.user.id });
        }
        await tx
          .update(shortLinks)
          .set({
            destinationUrl: input.fallbackUrl ?? null,
            fallbackText: input.fallbackUrl ? null : input.fallbackText,
            failedChecks: 0,
            failingSince: null,
            failure: null,
          })
          .where(eq(shortLinks.id, campaign.id));
      });
      if (campaign.isActive) {
        await addRecord(ctx.db, {
          brandId: campaign.brandId,
          app: 'addey',
          kind: 'schedule_changed',
          title: `${linkLabel(campaign)} has a new schedule`,
          path: linkPath(campaign),
          actorUserId: ctx.user.id,
        });
      }
      return { id: campaign.id };
    }),

  /** Add a dated destination override to a campaign. */
  addWindow: protectedProcedure
    .input(z.object({ campaignId: z.string().uuid() }).and(windowInputSchema))
    .mutation(async ({ ctx, input }) => {
      const { campaignId, ...fields } = input;
      const campaign = await loadCampaign(ctx, campaignId, true);
      const windows = (await windowsByLink(ctx.db, [campaign.id])).get(campaign.id) ?? [];
      assertNoOverlap([...windows, fields]);
      const [row] = await ctx.db
        .insert(linkDestinationWindows)
        .values({ ...fields, linkId: campaign.id, createdByUserId: ctx.user.id })
        .returning();
      return row;
    }),

  /** Edit one window. Only the fields provided change. */
  updateWindow: protectedProcedure
    .input(
      z.object({
        windowId: z.string().uuid(),
        label: z.string().trim().max(120).nullable().optional(),
        destinationUrl: httpUrl().optional(),
        startsAt: z.coerce.date().optional(),
        endsAt: z.coerce.date().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { win, campaign } = await loadWindow(ctx, input.windowId);

      // Validate the resulting range, not just the supplied half — moving only
      // `startsAt` past a fixed `endsAt` is the easy way to invert a window.
      const startsAt = input.startsAt ?? win.startsAt;
      const endsAt = input.endsAt ?? win.endsAt;
      if (endsAt <= startsAt) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ENDS_AFTER_START,
        });
      }
      const others = ((await windowsByLink(ctx.db, [campaign.id])).get(campaign.id) ?? []).filter((w) => w.id !== win.id);
      assertNoOverlap([...others, { label: input.label ?? win.label, startsAt, endsAt }]);

      const [row] = await ctx.db
        .update(linkDestinationWindows)
        .set({
          label: input.label,
          destinationUrl: input.destinationUrl,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
        })
        .where(eq(linkDestinationWindows.id, win.id))
        .returning();
      return row;
    }),

  /** Remove a window. The campaign falls back to its default for those dates. */
  removeWindow: protectedProcedure
    .input(z.object({ windowId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { win } = await loadWindow(ctx, input.windowId);
      await ctx.db
        .delete(linkDestinationWindows)
        .where(eq(linkDestinationWindows.id, win.id));
      return { id: win.id };
    }),

  /**
   * What this campaign resolves to at an arbitrary instant — the "preview the
   * schedule" control on the detail screen. Runs the same pure resolver the
   * redirector uses, so the preview is the real answer rather than a guess.
   */
  preview: protectedProcedure
    .input(z.object({ id: z.string().uuid(), at: z.coerce.date() }))
    .query(async ({ ctx, input }) => {
      const campaign = await loadCampaign(ctx, input.id, false);
      const windows = (await windowsByLink(ctx.db, [campaign.id])).get(campaign.id) ?? [];
      return {
        at: input.at,
        resolution: resolveCampaignDestination(campaign, windows, input.at),
        activeWindowId: activeWindow(windows, input.at)?.id ?? null,
      };
    }),

  /**
   * The live campaign RATE for the paywall/confirm UI: what switching one on costs
   * per month. Separate from shortLinks.entitlement (which covers the whole links
   * workspace) so the campaigns screen can quote its own price without assuming it.
   */
  pricing: protectedProcedure
    .input(z.object({ brandId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertBrandAccessAny(ctx, input.brandId, LINKS_READ);
      const offer = await getUrlShortenerOffer(ctx.db, 'campaign');
      const ownerId = await brandOwnerId(ctx.db, input.brandId);
      return {
        unitAmount: offer?.unitAmount ?? null,
        currency: offer?.currency ?? 'AUD',
        priceId: offer?.priceId ?? null,
        // Billing is OWNER-scoped (one subscription spans every brand they own),
        // so the billable count is the owner's active campaigns — counted through
        // countOwnerActiveLinks rather than an ad-hoc query, which is how this
        // previously ended up unscoped and counting every brand's campaigns.
        activeCount: ownerId
          ? await countOwnerActiveLinks(ctx.db, ownerId, 'campaign')
          : 0,
      };
    }),

  /**
   * Delete a campaign outright (its windows cascade). Kept here rather than
   * reusing shortLinks.remove so the campaigns screen has a symmetric API — the
   * billing quantity resync is identical.
   */
  remove: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const campaign = await loadCampaign(ctx, input.id, true);
      await deleteLink(ctx.db, campaign, ctx.user.id);
      const ownerId = await brandOwnerId(ctx.db, campaign.brandId);
      if (ownerId) await syncUrlShortenerQuantity(ctx.db, ownerId);
      return { id: campaign.id };
    }),
});

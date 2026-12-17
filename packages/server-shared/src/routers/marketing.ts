/**
 * What the signed-out ProDesk landing page needs from the server: the live
 * prices it quotes, and somewhere to keep the emails people leave.
 */
import { z } from 'zod';
import { router, publicProcedure } from '../trpc/trpc.js';
import { marketingSignups } from '../db/schema.js';
import { getUrlShortenerOffer } from '../modules/feature-subscriptions/per-unit.js';
import { getSignaturesOffer } from '../modules/signatures/billing.js';
import { HOUR, MINUTE, assertRateLimits } from '../lib/rate-limit.js';

/** Apps shown as "Coming soon" on the landing page. */
const COMING_SOON_APPS = ['verdict', 'services', 'brand-kit', 'shop', 'squeeze', 'people'] as const;

type Offer = { unitAmount: number | null; currency: string } | null;

const price = (offer: Offer) =>
  offer?.unitAmount == null ? null : { amount: offer.unitAmount, currency: offer.currency };

export const marketingRouter = router({
  /**
   * The monthly prices quoted before sign-up. Null means "not set up here", and
   * the page then says the same thing without a number — it never guesses one.
   */
  prices: publicProcedure.query(async ({ ctx }) => {
    const [link, campaign, signature] = await Promise.all([
      getUrlShortenerOffer(ctx.db, 'link'),
      getUrlShortenerOffer(ctx.db, 'campaign'),
      getSignaturesOffer(ctx.db),
    ]);
    return {
      addeyLiveCode: price(link),
      addeyLiveCampaign: price(campaign),
      sigkittPerson: price(signature),
    };
  }),

  /**
   * "Notify me" (apps) and the footer's "Subscribe" (news). Signing up twice is
   * not an error, and the answer never says whether the address was already there.
   */
  joinList: publicProcedure
    .input(
      z.object({
        email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
        list: z.enum(['apps', 'news']),
        app: z.enum(COMING_SOON_APPS).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const who = ctx.ip ?? 'unknown';
      await assertRateLimits(
        [
          { key: `mkt:join:${who}:10m`, limit: 10, windowMs: 10 * MINUTE },
          { key: `mkt:join:${who}:1h`, limit: 30, windowMs: HOUR },
        ],
        'Too many tries. Please try again later.',
        // Losing a lead to a Redis outage is worse than a burst of inserts the
        // unique index already bounds.
        { failOpen: true },
      );
      await ctx.db
        .insert(marketingSignups)
        .values(input)
        .onConflictDoUpdate({
          target: [marketingSignups.email, marketingSignups.list],
          // Keep the app they asked about first unless they name another.
          set: { updatedAt: new Date(), ...(input.app ? { app: input.app } : {}) },
        });
      return { ok: true as const };
    }),
});

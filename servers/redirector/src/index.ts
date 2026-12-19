import express from 'express';
import type { Request } from 'express';
import { db, eq, sql } from '@prodesk/server-shared/db';
import {
  shortLinks,
  linkDestinationWindows,
  reviewLocations,
} from '@prodesk/server-shared/db/schema';
import { env } from '@prodesk/server-shared/lib/env';
import { isHttpUrl } from '@prodesk/server-shared/lib/http-url';
import { codeState, isDown } from '@prodesk/server-shared/modules/short-links/code-state';
import { recordLinkEvent } from '@prodesk/server-shared/modules/short-links/events';
import {
  nextScheduleChange,
  resolveCampaignDestination,
  type CampaignResolution,
} from '@prodesk/server-shared/modules/short-links/campaign-schedule';
import { DEMO_SLUG } from '@prodesk/server-shared/modules/short-links/slug-format';
import { recordSignatureEvent } from '@prodesk/server-shared/modules/signatures/events';
import {
  detectBot,
  visitorHash,
  utcDayStamp,
} from '@prodesk/server-shared/modules/analytics/capture';
import { lookup } from 'fast-geoip';
import { destinationDownHtml, formerOwner, messageHtml, notActiveHtml, notLiveYetHtml, pausedHtml, publicBrand } from './pages.js';
import { appOrigin } from './origin.js';
import { followBanner, showBanner } from './banner.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const app = express();
app.set('trust proxy', true);

/** First forwarded client IP (or Express's resolved req.ip). */
function clientIp(req: Request): string | undefined {
  const ipHeader = req.get('x-forwarded-for');
  return ipHeader ? ipHeader.split(',')[0].trim() : req.ip;
}

/**
 * Per-hit capture signals shared by both redirect routes: whether the request
 * is automated/prefetch (`isBot`) and a privacy-preserving unique-visitor
 * fingerprint (`ipHash`). The salt is a stable server secret; the hash rotates
 * daily so it can't track a visitor across days.
 */
function captureSignals(req: Request): {
  isBot: boolean;
  ipHash: string | null;
} {
  const ua = req.get('user-agent');
  return {
    isBot: detectBot(ua, (name: string) => req.get(name)),
    ipHash: visitorHash(
      clientIp(req),
      ua,
      utcDayStamp(),
      env.SUPABASE_JWT_SECRET,
    ),
  };
}

/**
 * Resolve the visitor country: prefer the edge proxy header when present
 * (Cloudflare / Vercel / generic), otherwise fall back to a local GeoIP lookup
 * on the forwarded IP. Never throws.
 */
async function getCountry(req: Request): Promise<string | null> {
  const edgeCountry =
    req.get('cf-ipcountry') ??
    req.get('x-vercel-ip-country') ??
    req.get('x-country');
  if (edgeCountry) return edgeCountry;

  try {
    const ipHeader = req.get('x-forwarded-for');
    const ip = ipHeader ? ipHeader.split(',')[0].trim() : req.ip;
    if (ip && ip !== '127.0.0.1' && ip !== '::1') {
      const geo = await lookup(ip);
      return geo?.country ?? null;
    }
  } catch (err) {
    console.error('[Redirector] Local GeoIP lookup failed:', err);
  }
  return null;
}

/** Event types accepted by the signature analytics enum. */
const SIGNATURE_EVENT_TYPES = new Set([
  'banner_click',
  'cta_click',
  'verdiict_review_click',
  'verdiict_reviews_click',
  'social_click',
  'email_click',
  'phone_click',
  'website_click',
]);

app.get('/health', (_req, res) => {
  res.json({ ok: true, env: env.NODE_ENV });
});

app.get('/favicon.ico', (_req, res) => {
  res.type('image/svg+xml');
  res.send(
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  );
});

/** Nobody lives here: the front door of the short-link address is Addey's own site. */
app.get('/', (_req, res) => res.redirect(302, appOrigin()));

/** The code on Addey's public page, which people do point their phones at. */
app.get(`/${DEMO_SLUG}`, (_req, res) => res.redirect(302, `${appOrigin()}/#try`));

/**
 * Email-signature click tracking. Exported signatures wrap every clickable link
 * through `/s/?url=<dest>&brand=<id>&event=<type>&sb=&member=&campaign=&label=`
 * (see clients/signatures signatureGenerator.wrapTrackingUrl). We record the
 * click fire-and-forget, then 302 to the real destination.
 */
app.get('/s', async (req, res) => {
  const destination = typeof req.query.url === 'string' ? req.query.url : '';
  const brandId = typeof req.query.brand === 'string' ? req.query.brand : '';

  // Only http(s) destinations are safe to 302 to; anything else → home.
  let parsed: URL | null = null;
  try {
    parsed = new URL(destination);
  } catch {
    parsed = null;
  }
  if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
    return res.redirect(appOrigin());
  }

  const eventType = typeof req.query.event === 'string' ? req.query.event : '';

  // Record the click without blocking the redirect. Requires a brand id and a
  // known event type; unknown/missing → skip recording but still redirect.
  if (brandId && SIGNATURE_EVENT_TYPES.has(eventType)) {
    const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    const { isBot, ipHash } = captureSignals(req);
    getCountry(req)
      .then((country) =>
        recordSignatureEvent(db, {
          brandId,
          eventType: eventType as Parameters<
            typeof recordSignatureEvent
          >[1]['eventType'],
          signatureBrandId: str(req.query.sb) ?? null,
          memberId: str(req.query.member) ?? null,
          campaignId: str(req.query.campaign) ?? null,
          label: str(req.query.label) ?? null,
          userAgent: req.get('user-agent'),
          referer: req.get('referer') ?? req.get('referrer'),
          country,
          isBot,
          ipHash,
        }),
      )
      .catch((err: unknown) =>
        console.error('Failed to record signature event', err),
      );
  }

  return res.redirect(302, parsed.toString());
});

/** The banner in someone's signature, and where a click on it goes. */
app.get('/b/:memberId', (req, res, next) => (UUID_RE.test(req.params.memberId) ? showBanner(req, res) : next()));
app.get('/b/:memberId/go', (req, res, next) =>
  UUID_RE.test(req.params.memberId)
    ? followBanner(req, res, { ...captureSignals(req), country: getCountry(req) }, appOrigin())
    : next(),
);

/**
 * Verdiict review-page hop. QR codes encode this URL with the location's
 * immutable id, so a printed code survives any number of review-link (slug)
 * renames — each scan resolves the CURRENT slug and 302s to the Verdiict
 * frontend. Query params are passed through (e.g. a future ?rr= read receipt).
 */
app.get('/v/:locationId', async (req, res) => {
  const { locationId } = req.params;
  const reviewsOrigin = env.VITE_REVIEWS_PRODESK_ORIGIN;
  const proto = reviewsOrigin.includes('localhost') ? 'http' : 'https';
  if (!UUID_RE.test(locationId)) {
    return res.status(404).send(notActiveHtml(null));
  }
  try {
    const [loc] = await db
      .select({ slug: reviewLocations.slug })
      .from(reviewLocations)
      .where(eq(reviewLocations.id, locationId))
      .limit(1);
    if (loc) {
      const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      return res.redirect(302, `${proto}://${reviewsOrigin}/r/${loc.slug}${qs}`);
    }
  } catch (error) {
    console.error('Error resolving review location:', error);
  }
  return res.status(404).send(notActiveHtml(null));
});

app.get('/:slug', async (req, res) => {
  const { slug } = req.params;
  if (!slug) {
    return res.redirect(appOrigin());
  }

  try {
    const [link] = await db
      .select({
        id: shortLinks.id,
        kind: shortLinks.kind,
        destinationUrl: shortLinks.destinationUrl,
        fallbackText: shortLinks.fallbackText,
        brandId: shortLinks.brandId,
        isActive: shortLinks.isActive,
        firstLiveAt: shortLinks.firstLiveAt,
        failedChecks: shortLinks.failedChecks,
      })
      .from(shortLinks)
      .where(sql`lower(${shortLinks.slug}) = ${slug.toLowerCase()}`)
      .limit(1);

    if (link && !link.isActive) {
      // Switched on a minute from now, it must work: nothing may remember this.
      res.set('Cache-Control', 'no-store');
      return codeState(link) === 'draft'
        ? res.status(404).send(notLiveYetHtml())
        : res.send(pausedHtml(await publicBrand(link.brandId)));
    }

    if (link) {
      // A CAMPAIGN's destination depends on the date: its windows override the
      // default while they're in effect. Resolved with the same shared pure rule
      // the dashboard previews with (campaign-schedule.ts), so what we serve and
      // what the user was shown can never drift. Plain links skip this query.
      let resolution: CampaignResolution | null = null;
      /* When a text fallback is being shown, the next window boundary is what the
         page tells the visitor to come back for. Only meaningful for campaigns. */
      let nextChangeAt: Date | null = null;
      if (link.kind === 'campaign') {
        const windows = await db
          .select({
            id: linkDestinationWindows.id,
            destinationUrl: linkDestinationWindows.destinationUrl,
            startsAt: linkDestinationWindows.startsAt,
            endsAt: linkDestinationWindows.endsAt,
            createdAt: linkDestinationWindows.createdAt,
            label: linkDestinationWindows.label,
          })
          .from(linkDestinationWindows)
          .where(eq(linkDestinationWindows.linkId, link.id));
        const now = new Date();
        resolution = resolveCampaignDestination(link, windows, now);
        nextChangeAt = nextScheduleChange(windows, now);
        // Misconfigured campaign (no window in effect, no fallback of either
        // kind) — nothing to serve, so treat it as a dead slug.
        if (!resolution) {
          return res.status(404).send(notActiveHtml(null));
        }
      }

      const { isBot, ipHash } = captureSignals(req);

      // Fire and forget click count increment (denormalized fast counter). People
      // only, like every other number: it also decides the click-milestone emails.
      if (!isBot) {
        db.update(shortLinks)
          .set({ clickCount: sql`${shortLinks.clickCount} + 1` })
          .where(eq(shortLinks.id, link.id))
          .execute()
          .catch((err: any) =>
            console.error('Failed to increment click count for slug', slug, err),
          );
      }

      // Fire and forget analytics event (device/referrer/country/time-series).
      // Country comes from the edge proxy header when present (Cloudflare /
      // Vercel / generic); absent on plain Railway → local GeoIP lookup fallback.
      // A `?qr=1` marker (set on QR-encoded URLs) distinguishes scans from clicks.
      const source = req.query.qr === '1' ? 'qr' : 'link';
      getCountry(req)
        .then((country) =>
          recordLinkEvent(db, {
            linkId: link.id,
            brandId: link.brandId,
            userAgent: req.get('user-agent'),
            referer: req.get('referer') ?? req.get('referrer'),
            country,
            source,
            isBot,
            ipHash,
          }),
        )
        .catch((err: unknown) =>
          console.error('Failed to record link event for slug', slug, err),
        );

      // A campaign whose fallback is TEXT has nowhere to send the visitor, so we
      // render the message itself. Clicks are still counted above — the hit
      // happened, it just didn't go anywhere.
      if (resolution?.type === 'text') {
        return res
          .status(200)
          .set('Cache-Control', 'no-store')
          .send(messageHtml(await publicBrand(link.brandId), resolution.text, nextChangeAt));
      }

      const target = resolution?.url ?? link.destinationUrl;
      // Unreachable for a plain link (destination_url is NOT NULL for kind='link'
      // per short_links_destination_ck) and handled above for campaigns; this is
      // the belt-and-braces guard so a bad row 404s instead of crashing.
      // Only http(s) is safe to 302 to — a stored `javascript:`/`data:` URL 404s.
      if (!target || !isHttpUrl(target)) {
        return res.status(404).send(notActiveHtml(null));
      }
      if (isDown(link)) {
        return res.set('Cache-Control', 'no-store').send(destinationDownHtml(await publicBrand(link.brandId), target));
      }
      // A campaign's answer changes on a schedule, so it must never be cached by
      // the browser or an intermediary the way a permanent link could be.
      if (link.kind === 'campaign') res.set('Cache-Control', 'no-store');
      return res.redirect(302, target);
    }

    const former = await formerOwner(slug);
    if (former) return res.status(410).send(notActiveHtml(former.brandId ? await publicBrand(former.brandId) : null));
  } catch (error: any) {
    if (error?.code === '42P01' || error?.cause?.code === '42P01') {
      console.warn(
        `[Redirector] Warning: "short_links" table does not exist. Skipping DB lookup.`,
      );
    } else {
      console.error('Error resolving short link:', error);
    }
  }

  // Not found or error
  res.status(404).send(notActiveHtml(null));
});

// Catch-all for any other unmatched routes (e.g. /foo/bar)
app.use((_req, res) => {
  res.status(404).send(notActiveHtml(null));
});

const port = process.env.PORT || 4001; // Default to a different port than main backend
app.listen(port, () => {
  console.log(`▸ Redirector service on http://localhost:${port}`);
});

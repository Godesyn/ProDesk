/**
 * The banner in an email signature. Every signature holds the same two addresses for
 * its person, and what they answer changes as campaigns come and go.
 */
import type { Request, Response } from 'express';
import { db } from '@prodesk/server-shared/db';
import { isHttpUrl } from '@prodesk/server-shared/lib/http-url';
import { bannerFor, bannerSeen } from '@prodesk/server-shared/modules/signatures/banners';
import { recordSignatureEvent } from '@prodesk/server-shared/modules/signatures/events';

/** See-through, and as flat as a line: the email stretches it to the banner's width, and a square one would leave a hole. */
const NOTHING = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAlgAAAABCAMAAAA1piD4AAAAA1BMVEVMaXFNx9g6AAAAAXRSTlMAQObYZgAAAAlwSFlzAAAD6AAAA+gBtXtSawAAAA9JREFUeNpjYBgFo4AGAAACWQABu6IK3gAAAABJRU5ErkJggg==', 'base64');

const find = (memberId: string) =>
  bannerFor(db, memberId).catch((err: unknown) => {
    console.error('[Redirector] banner lookup failed', err);
    return null;
  });

export async function showBanner(req: Request, res: Response) {
  // Tomorrow's banner is a different one, so nobody may keep today's.
  res.set('Cache-Control', 'no-store, max-age=0');
  const memberId = req.params.memberId!;
  const shown = (await find(memberId))?.shown;
  if (!shown || !isHttpUrl(shown.imageUrl)) return res.type('png').send(NOTHING);
  bannerSeen(db, memberId, shown.campaignId).catch((err: unknown) => console.error('[Redirector] banner view not counted', err));
  return res.redirect(302, shown.imageUrl);
}

const website = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

export async function followBanner(
  req: Request,
  res: Response,
  visitor: { isBot: boolean; ipHash: string | null; country: Promise<string | null> },
  home: string,
) {
  res.set('Cache-Control', 'no-store');
  const memberId = req.params.memberId!;
  const found = await find(memberId);
  if (found?.shown) {
    const { campaignId, bannerId } = found.shown;
    visitor.country
      .then((country) =>
        recordSignatureEvent(db, {
          brandId: found.brandId,
          eventType: 'banner_click',
          memberId,
          campaignId,
          bannerId,
          userAgent: req.get('user-agent'),
          referer: req.get('referer') ?? req.get('referrer'),
          country,
          isBot: visitor.isBot,
          ipHash: visitor.ipHash,
        }),
      )
      .catch((err: unknown) => console.error('[Redirector] banner click not recorded', err));
  }
  // The banner they saw may have ended since the email was sent.
  const link = found?.shown?.linkUrl ?? found?.website;
  const target = link && website(link);
  return res.redirect(302, target && isHttpUrl(target) ? target : home);
}

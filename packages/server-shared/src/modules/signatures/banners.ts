/**
 * The banner under someone's emails right now. Their signature holds one address
 * (`/b/<person>` on the redirector), so what it shows can change without them
 * copying the signature again.
 */
import { and, asc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brandKits, brands, signatureCampaignBanners, signatureCampaigns, signatureMembers, signatureSettings } from '../../db/schema.js';
import { bannerOfTheDay, campaignToShow } from './campaign-state.js';
import { departmentContent } from './content.js';
import { combineBrandKit } from './brand-kit-view.js';

export type Banner = typeof signatureCampaignBanners.$inferSelect;
export type Campaign = typeof signatureCampaigns.$inferSelect;

/** A brand's campaigns with their banners in order, newest first. `endedToo` is for lists. */
export async function campaignsWithBanners(
  db: DB,
  brandId: string,
  { endedToo, now = new Date() }: { endedToo: boolean; now?: Date },
): Promise<(Campaign & { banners: Banner[] })[]> {
  const campaigns = await db
    .select()
    .from(signatureCampaigns)
    .where(
      and(
        eq(signatureCampaigns.brandId, brandId),
        endedToo
          ? undefined
          : and(
              eq(signatureCampaigns.isActive, true),
              eq(signatureCampaigns.isDraft, false),
              or(isNull(signatureCampaigns.endsAt), gt(signatureCampaigns.endsAt, now)),
            ),
      ),
    )
    .orderBy(sql`${signatureCampaigns.createdAt} desc`);
  if (!campaigns.length) return [];
  const banners = await db
    .select()
    .from(signatureCampaignBanners)
    .where(inArray(signatureCampaignBanners.campaignId, campaigns.map((c) => c.id)))
    .orderBy(asc(signatureCampaignBanners.sortOrder), asc(signatureCampaignBanners.createdAt));
  return campaigns.map((c) => ({ ...c, banners: banners.filter((b) => b.campaignId === c.id) }));
}

export interface ShownBanner {
  imageUrl: string;
  /** Null = nowhere to send a click. */
  linkUrl: string | null;
  campaignId: string | null;
  bannerId: string | null;
}

/** Null = we don't know this person, or they have nothing to show. */
export async function bannerFor(db: DB, memberId: string, now = new Date()): Promise<{ brandId: string; website: string | null; shown: ShownBanner | null } | null> {
  const [row] = await db
    .select({ member: signatureMembers, brand: brands, removedAt: signatureSettings.removedAt })
    .from(signatureMembers)
    .innerJoin(brands, eq(signatureMembers.brandId, brands.id))
    .leftJoin(signatureSettings, eq(signatureSettings.brandId, brands.id))
    .where(eq(signatureMembers.id, memberId))
    .limit(1);
  if (!row) return null;
  const { member, brand, removedAt } = row;
  const known = { brandId: brand.id, website: brand.website };
  if (removedAt || !member.isActive) return { ...known, shown: null };

  const [[kit], campaigns] = await Promise.all([
    db
      .select()
      .from(brandKits)
      .where(
        member.departmentId
          ? eq(brandKits.id, member.departmentId)
          : and(eq(brandKits.brandId, brand.id), eq(brandKits.isDefault, true)),
      )
      .limit(1),
    campaignsWithBanners(db, brand.id, { endedToo: false, now }),
  ]);
  if (!kit) return { ...known, shown: null };

  const look = { ...departmentContent(combineBrandKit(kit, brand)), ...member.design };
  const campaign = look.campaignBanner === false ? null : campaignToShow(campaigns, kit.id, member.id, now);
  const banner = campaign && bannerOfTheDay(campaign, member.id, now);
  if (campaign && banner) {
    return {
      ...known,
      shown: {
        imageUrl: banner.imageUrl,
        linkUrl: banner.linkUrl ?? campaign.linkUrl ?? brand.website,
        campaignId: campaign.id,
        bannerId: banner.id,
      },
    };
  }
  // Nothing running: back to the banner their own design has, if any.
  return {
    ...known,
    shown:
      look.showBanner && look.bannerUrl
        ? { imageUrl: look.bannerUrl, linkUrl: look.bannerLinkUrl || brand.website, campaignId: null, bannerId: null }
        : null,
  };
}

/** An email app asked for the banner, so the signature is in real emails. */
export async function bannerSeen(db: DB, memberId: string, campaignId: string | null): Promise<void> {
  await markInstalled(db, memberId);
  if (campaignId) {
    await db
      .update(signatureCampaigns)
      .set({ views: sql`${signatureCampaigns.views} + 1` })
      .where(eq(signatureCampaigns.id, campaignId));
  }
}

/** We can't look inside their email app; the first sign of life from the signature is how we know. */
export async function markInstalled(db: DB, memberId: string): Promise<void> {
  await db
    .update(signatureMembers)
    .set({ installedAt: new Date() })
    .where(and(eq(signatureMembers.id, memberId), isNull(signatureMembers.installedAt)));
}

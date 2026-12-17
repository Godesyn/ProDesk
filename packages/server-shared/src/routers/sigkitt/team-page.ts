/**
 * The public page a brand can send round with everyone's signature on it. Anyone
 * with the address can open it, so it carries what is printed in a signature and
 * nothing else: above all no install keys, which would let a visitor change someone's.
 */
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands, signatureMembers } from '../../db/schema.js';
import { campaignsWithBanners } from '../../modules/signatures/banners.js';
import { bannerOfTheDay, campaignToShow } from '../../modules/signatures/campaign-state.js';
import { SOCIAL_KEYS, type SocialKey } from '../../modules/signatures/content.js';
import { getSigkittSettings } from '../../modules/signatures/settings.js';
import { departmentFor, departmentsOf } from './access.js';

type Member = typeof signatureMembers.$inferSelect;

/** A person as their signature shows them. Also what the install page gets. */
export const printedDetails = (person: Member) => ({
  fullName: person.fullName,
  jobTitle: person.jobTitle,
  department: person.department,
  email: person.email,
  phone: person.phone,
  mobile: person.mobile,
  photoUrl: person.photoUrl,
  photoLinkUrl: person.photoLinkUrl,
  verdiictUrl: person.verdiictUrl,
  verdiictReviewsUrl: person.verdiictReviewsUrl,
  ...(Object.fromEntries(SOCIAL_KEYS.map((k) => [k, person[k]])) as Record<SocialKey, string | null>),
  design: person.design,
});

/** Everyone in one department, or with null everyone in the brand, each in their own department's design. */
export async function teamPage(db: DB, brandId: string, onlyDepartmentId: string | null) {
  const [brand] = await db.select().from(brands).where(eq(brands.id, brandId)).limit(1);
  const settings = await getSigkittSettings(db, brandId);
  if (!brand || settings.removedAt) throw new TRPCError({ code: 'NOT_FOUND', message: 'This page isn’t active any more.' });
  const [departments, campaigns, people] = await Promise.all([
    departmentsOf(db, brand),
    campaignsWithBanners(db, brandId, { endedToo: false }),
    db
      .select()
      .from(signatureMembers)
      .where(and(eq(signatureMembers.brandId, brandId), eq(signatureMembers.isActive, true)))
      .orderBy(asc(signatureMembers.fullName)),
  ]);
  const now = new Date();
  return {
    brandId,
    brandName: brand.businessName,
    brandLogoUrl: brand.logoUrl,
    disclaimerOn: settings.disclaimerOn,
    /** Null = the whole brand. */
    departmentName: departments.find((d) => d.id === onlyDepartmentId)?.name ?? null,
    departments: departments.map(({ id, name, look }) => {
      const campaign = campaignToShow(campaigns, id, null, now);
      const banner = campaign && bannerOfTheDay(campaign, id, now);
      return { id, name, look, campaign: campaign && banner ? { imageUrl: banner.imageUrl, linkUrl: banner.linkUrl ?? campaign.linkUrl } : null };
    }),
    people: people
      .map((person) => ({ id: person.id, departmentId: departmentFor(departments, person.departmentId).id, ...printedDetails(person) }))
      .filter((person) => !onlyDepartmentId || person.departmentId === onlyDepartmentId),
  };
}

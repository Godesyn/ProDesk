/** A brand's Addey settings, and who its alerts go to. */
import { and, arrayContains, eq } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands, linkSettings, staff, users } from '../../db/schema.js';

export type LinkSettings = Omit<typeof linkSettings.$inferSelect, 'brandId' | 'updatedAt'>;

/** Kept in step with the column defaults in db/schema.ts. */
export const DEFAULT_LINK_SETTINGS: LinkSettings = {
  brandedPausedPage: true,
  pausedWebsite: null,
  pausedPhone: null,
  emailCampaignSwitch: true,
  emailDestinationDown: true,
  emailMilestones: true,
  emailWeeklySummary: true,
  emailEditors: false,
};

export async function getLinkSettings(db: DB, brandId: string): Promise<LinkSettings> {
  const [row] = await db.select().from(linkSettings).where(eq(linkSettings.brandId, brandId)).limit(1);
  if (!row) return DEFAULT_LINK_SETTINGS;
  const { brandId: _brand, updatedAt: _at, ...settings } = row;
  return settings;
}

export async function saveLinkSettings(db: DB, brandId: string, settings: Partial<LinkSettings>): Promise<void> {
  await db
    .insert(linkSettings)
    .values({ ...settings, brandId })
    .onConflictDoUpdate({ target: linkSettings.brandId, set: { ...settings, updatedAt: new Date() } });
}

/** Email addresses of everyone who can edit the brand's links, the owner aside. */
export async function editorEmails(db: DB, brandId: string): Promise<string[]> {
  const rows = await db
    .select({ email: users.email })
    .from(staff)
    .innerJoin(users, eq(staff.userId, users.id))
    .where(and(eq(staff.brandId, brandId), eq(staff.status, 'active'), arrayContains(staff.permissions, ['links'])));
  return rows.map((r) => r.email);
}

export async function alertRecipients(db: DB, brandId: string, settings: LinkSettings): Promise<string[]> {
  const [owner] = await db
    .select({ email: users.email })
    .from(brands)
    .innerJoin(users, eq(brands.ownerId, users.id))
    .where(eq(brands.id, brandId))
    .limit(1);
  return [...new Set([...(owner ? [owner.email] : []), ...(settings.emailEditors ? await editorEmails(db, brandId) : [])])];
}

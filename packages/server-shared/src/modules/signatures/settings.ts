/** A brand's SigKitt settings, and who its emails go to. */
import { and, arrayContains, eq } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands, signatureSettings, staff, users } from '../../db/schema.js';

export type SigkittSettings = Omit<typeof signatureSettings.$inferSelect, 'brandId' | 'updatedAt'>;

/** Kept in step with the column defaults in db/schema.ts. */
export const DEFAULT_SIGKITT_SETTINGS: SigkittSettings = {
  disclaimerOn: true,
  installReminders: true,
  strategistCanChange: true,
  emailCampaignLive: true,
  emailMonthlySummary: true,
  removedAt: null,
};

export async function getSigkittSettings(db: DB, brandId: string): Promise<SigkittSettings> {
  const [row] = await db.select().from(signatureSettings).where(eq(signatureSettings.brandId, brandId)).limit(1);
  if (!row) return DEFAULT_SIGKITT_SETTINGS;
  const { brandId: _brand, updatedAt: _at, ...settings } = row;
  return settings;
}

export async function saveSigkittSettings(db: DB, brandId: string, settings: Partial<SigkittSettings>): Promise<void> {
  await db
    .insert(signatureSettings)
    .values({ ...settings, brandId })
    .onConflictDoUpdate({ target: signatureSettings.brandId, set: { ...settings, updatedAt: new Date() } });
}

/** The owner, and everyone who helps run the brand's SigKitt as an admin. */
export async function adminEmails(db: DB, brandId: string): Promise<string[]> {
  const [owner, admins] = await Promise.all([
    db.select({ email: users.email }).from(brands).innerJoin(users, eq(brands.ownerId, users.id)).where(eq(brands.id, brandId)),
    db
      .select({ email: users.email })
      .from(staff)
      .innerJoin(users, eq(staff.userId, users.id))
      .where(and(eq(staff.brandId, brandId), eq(staff.status, 'active'), arrayContains(staff.permissions, ['staffManagement', 'signatures']))),
  ]);
  return [...new Set([...owner, ...admins].map((r) => r.email))];
}

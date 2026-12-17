/** Who may do what in a brand's SigKitt, and the two things nearly every screen starts from. */
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../../db/index.js';
import { brandKits, signatureMembers, users, type brands } from '../../db/schema.js';
import { openDesk } from '../../modules/desk/open-desk.js';
import { appRole, isBrandAdmin } from '../../modules/desk/roles.js';
import { ensureBrandKit } from '../../modules/signatures/billing.js';
import { combineBrandKit } from '../../modules/signatures/brand-kit-view.js';
import type { DepartmentLook } from '../../modules/signatures/content.js';
import { getSigkittSettings } from '../../modules/signatures/settings.js';
import type { Context } from '../../trpc/context.js';

/** Own: they have a signature here, and that is all they can see and change. */
export type SigkittRole = 'Admin' | 'Editor' | 'Own';

const RANK: Record<SigkittRole, number> = { Own: 0, Editor: 1, Admin: 2 };

export const brandInput = z.object({ brandId: z.string().uuid() });

type Brand = typeof brands.$inferSelect;

/**
 * The brand, the person asking and their role. Refuses anyone below `need`, and
 * everyone while SigKitt is off the brand unless `evenRemoved`.
 */
export async function openSigkitt(ctx: Context, brandId: string, need: SigkittRole = 'Editor', evenRemoved = false) {
  const { brand, userId, access } = await openDesk(ctx, brandId);
  const [[user], settings] = await Promise.all([
    ctx.db
      .select({ email: users.email, firstName: users.firstName, lastName: users.lastName })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    getSigkittSettings(ctx.db, brand.id),
  ]);
  const [me] = await ctx.db
    .select()
    .from(signatureMembers)
    .where(and(eq(signatureMembers.brandId, brand.id), eq(sql`lower(${signatureMembers.email})`, user!.email.toLowerCase())))
    .orderBy(desc(signatureMembers.isActive), asc(signatureMembers.createdAt))
    .limit(1);
  const granted = ctx.user!.isSuperAdmin ? 'Admin' : appRole('sigkitt', access);
  const role: SigkittRole | null = granted === 'Admin' || granted === 'Editor' ? granted : me ? 'Own' : null;
  if (!role || RANK[role] < RANK[need]) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'You don’t have access to do that in SigKitt.' });
  }
  if (settings.removedAt && !evenRemoved) {
    throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'SigKitt has been removed from this brand. The owner can add it back.' });
  }
  return {
    brand,
    userId,
    user: user!,
    role,
    settings,
    /** Their own line in the list of people, if they have one. */
    me: me ?? null,
    isOwner: access.isOwner || ctx.user!.isSuperAdmin,
    seesMoney: isBrandAdmin(access) || ctx.user!.isSuperAdmin,
  };
}

const LOOK = [
  'name', 'brandDisplayName', 'website', 'address', 'logoUrl', 'logoLinkUrl', 'logoWidth', 'primaryColor', 'secondaryColor', 'fontFamily',
  'barColor', 'barTextColor', 'barLogoUrl', 'barLogoLinkUrl', 'brandTagline', 'poweredByLogoUrl', 'poweredByLinkUrl', 'poweredByLabel',
  'verdiictUrl', 'verdiictReviewsUrl', 'disclaimer', 'defaultTemplate', 'design',
] as const satisfies readonly (keyof DepartmentLook)[];

/** Only what a signature is drawn from: this also goes to people without an account. */
export function lookOf(kit: typeof brandKits.$inferSelect, brand: Brand): DepartmentLook {
  const combined = combineBrandKit(kit, brand);
  return Object.fromEntries(LOOK.map((field) => [field, combined[field]])) as unknown as DepartmentLook;
}

export const departmentName = (kit: { departmentName: string | null }) => kit.departmentName ?? 'Main';

/** A brand's departments, the default one first. There is always at least that one. */
export async function departmentsOf(db: DB, brand: Brand) {
  const read = () =>
    db
      .select()
      .from(brandKits)
      .where(eq(brandKits.brandId, brand.id))
      .orderBy(desc(brandKits.isDefault), asc(brandKits.sortOrder), asc(brandKits.createdAt));
  let kits = await read();
  if (!kits.length) {
    await ensureBrandKit(db, brand.id);
    kits = await read();
  }
  return kits.map((kit) => ({
    id: kit.id,
    name: departmentName(kit),
    isDefault: kit.isDefault,
    designChangedAt: kit.designChangedAt,
    undo: kit.undo,
    look: lookOf(kit, brand),
  }));
}

export type Department = Awaited<ReturnType<typeof departmentsOf>>[number];

/** The department someone is in: the brand's default one unless they were put in another. */
export const departmentFor = (departments: Department[], departmentId: string | null | undefined): Department =>
  departments.find((d) => d.id === departmentId) ?? departments[0]!;

export function findDepartment(departments: Department[], id: string): Department {
  const found = departments.find((d) => d.id === id);
  if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'That department no longer exists.' });
  return found;
}

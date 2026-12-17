import { and, eq } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { brands, staff } from '../../db/schema.js';
import type { Context } from '../../trpc/context.js';
import { assertBrandAccess } from '../../trpc/permissions.js';
import type { BrandAccess } from './roles.js';

/** The brand, and what the person asking may do in it. Throws if they're not in it. */
export async function openDesk(ctx: Context, brandId: string) {
  const { isOwner } = await assertBrandAccess(ctx, brandId);
  const userId = ctx.user!.id;
  const [[brand], [member]] = await Promise.all([
    ctx.db.select().from(brands).where(eq(brands.id, brandId)).limit(1),
    isOwner
      ? []
      : ctx.db
          .select({ permissions: staff.permissions })
          .from(staff)
          .where(and(eq(staff.brandId, brandId), eq(staff.userId, userId), eq(staff.status, 'active')))
          .limit(1),
  ]);
  // A super-admin gets past the access check for an id that isn't a brand.
  if (!brand) throw new TRPCError({ code: 'NOT_FOUND', message: 'Brand not found' });
  const access: BrandAccess = { isOwner, permissions: member?.permissions ?? [] };
  return { brand, userId, access };
}

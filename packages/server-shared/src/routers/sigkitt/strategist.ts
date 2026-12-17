/** "Generate with AI": three designs from a sentence, changed on request, applied only when someone says so. */
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../../db/index.js';
import { signatureMembers } from '../../db/schema.js';
import { DAY, HOUR, assertRateLimits } from '../../lib/rate-limit.js';
import { campaignsWithBanners } from '../../modules/signatures/banners.js';
import { campaignState, reaches } from '../../modules/signatures/campaign-state.js';
import { departmentContent } from '../../modules/signatures/content.js';
import { signatureContent } from '../../modules/signatures/content-schema.js';
import { BRIEF_MAX, designOptions, refineOption, type DesignFacts } from '../../modules/signatures/strategist.js';
import type { Context } from '../../trpc/context.js';
import { protectedProcedure, router } from '../../trpc/trpc.js';
import { brandInput, departmentFor, departmentsOf, findDepartment, openSigkitt, type Department } from './access.js';
import { inDepartment, setDesign } from './departments.js';

const asked = brandInput.extend({
  departmentId: z.string().uuid(),
  brief: z.string().trim().min(1).max(BRIEF_MAX),
  withCampaign: z.boolean().default(true),
});
const option = z.object({ title: z.string().max(60), why: z.string().max(200), design: signatureContent });

/** What the Strategist is told about the people a design is for. Also used by the ProDesk chat. */
export async function factsFor(
  db: DB,
  brand: { id: string; businessName: string },
  department: Department,
  onlyFor: string | null,
  withCampaign: boolean,
): Promise<DesignFacts> {
  const now = new Date();
  const [people, campaigns] = await Promise.all([
    db
      .select({ jobTitle: signatureMembers.jobTitle, photoUrl: signatureMembers.photoUrl })
      .from(signatureMembers)
      .where(onlyFor ? eq(signatureMembers.id, onlyFor) : inDepartment(brand.id, department)),
    withCampaign ? campaignsWithBanners(db, brand.id, { endedToo: false, now }) : [],
  ]);
  const look = departmentContent(department.look);
  return {
    brandName: brand.businessName,
    departmentName: department.isDefault ? null : department.name,
    people: people.length,
    jobTitles: [...new Set(people.flatMap((p) => (p.jobTitle ? [p.jobTitle] : [])))].slice(0, 8),
    look,
    hasLogo: !!look.logoUrl,
    photos: people.filter((p) => p.photoUrl).length,
    campaigns: campaigns
      .filter((c) => ['live', 'scheduled'].includes(campaignState(c, c.banners.length, now)) && reaches(c, department.id))
      .map((c) => ({ name: c.name, linkUrl: c.linkUrl })),
  };
}

/** Checks access and the limits, then runs `work` with a plain message for whatever goes wrong at the model's end. */
async function withStrategist<T>(
  ctx: Context,
  input: z.infer<typeof asked>,
  work: (asking: { db: DB; brandId: string; userId: string }, facts: DesignFacts) => Promise<T>,
): Promise<T> {
  const { brand, userId, role, me } = await openSigkitt(ctx, input.brandId, 'Own');
  await assertRateLimits(
    [
      { key: `sigkitt:design:${userId}`, limit: 30, windowMs: HOUR },
      { key: `sigkitt:design:brand:${brand.id}`, limit: 150, windowMs: DAY },
    ],
    'That’s a lot of designs in a short time. Try again in a little while.',
  );
  const departments = await departmentsOf(ctx.db, brand);
  const department = role === 'Own' ? departmentFor(departments, me?.departmentId) : findDepartment(departments, input.departmentId);
  const facts = await factsFor(ctx.db, brand, department, role === 'Own' ? me!.id : null, input.withCampaign);
  try {
    return await work({ db: ctx.db, brandId: brand.id, userId }, facts);
  } catch (err) {
    console.error('[sigkitt] design failed', err);
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Couldn’t design options. Nothing changed, so try again.' });
  }
}

export const strategistRouter = router({
  options: protectedProcedure
    .input(asked)
    .mutation(({ ctx, input }) => withStrategist(ctx, input, (asking, facts) => designOptions(asking, facts, input.brief))),

  refine: protectedProcedure
    .input(asked.extend({ option, change: z.string().trim().min(1).max(BRIEF_MAX) }))
    .mutation(({ ctx, input }) =>
      withStrategist(ctx, input, (asking, facts) => refineOption(asking, facts, { brief: input.brief, option: input.option, change: input.change })),
    ),

  /** Gives a whole department the design. "Undo" is `departments.undoDesign`. */
  applyDesign: protectedProcedure
    .input(brandInput.extend({ departmentId: z.string().uuid(), design: signatureContent }))
    .mutation(async ({ ctx, input }) => {
      const { brand, userId, settings } = await openSigkitt(ctx, input.brandId);
      if (!settings.strategistCanChange) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'The Strategist can only suggest here. An admin can change that in SigKitt’s settings.' });
      }
      const department = findDepartment(await departmentsOf(ctx.db, brand), input.departmentId);
      const { copyAgain } = await setDesign(
        ctx,
        brand.id,
        department,
        { ...departmentContent(department.look), ...input.design },
        { userId, withStrategist: true, replaceOwn: true },
      );
      const people = await ctx.db
        .select({ id: signatureMembers.id })
        .from(signatureMembers)
        .where(and(inDepartment(brand.id, department), eq(signatureMembers.isActive, true)));
      return { people: people.length, copyAgain };
    }),
});

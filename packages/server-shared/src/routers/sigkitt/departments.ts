/** Departments: one design each, worn by everyone in it with their own details. */
import { TRPCError } from '@trpc/server';
import { and, eq, inArray, isNotNull, isNull, max, sql } from 'drizzle-orm';
import { z } from 'zod';
import { brandKits, savedSignatures, signatureCampaigns, signatureMembers } from '../../db/schema.js';
import { addDeskApp } from '../../modules/desk/apps.js';
import { addRecord } from '../../modules/desk/records.js';
import { brandContent, differences, splitContent, withoutPerson, type DesignUndo, type SignatureContent } from '../../modules/signatures/content.js';
import { readContent, signatureContent } from '../../modules/signatures/content-schema.js';
import { ensureBrandSignatureSlug } from '../../modules/signatures/billing.js';
import { cloneDepartmentDesign, mintDepartmentSlug } from '../../modules/signatures/departments.js';
import type { Context } from '../../trpc/context.js';
import { protectedProcedure, router } from '../../trpc/trpc.js';
import { brandInput, departmentsOf, findDepartment, openSigkitt, type Department } from './access.js';

const departmentInput = brandInput.extend({ departmentId: z.string().uuid() });
const name = z.string().trim().min(1).max(40);

/** Everyone in a department: for the default one, also everyone who was never put anywhere. */
export const inDepartment = (brandId: string, department: Pick<Department, 'id' | 'isDefault'>) =>
  and(
    eq(signatureMembers.brandId, brandId),
    department.isDefault
      ? sql`(${signatureMembers.departmentId} is null or ${signatureMembers.departmentId} = ${department.id})`
      : eq(signatureMembers.departmentId, department.id),
  );

/** "Your main signature" / "The Kitchen signature" */
const signatureOf = (department: Department) => (department.isDefault ? 'Your main signature' : `The ${department.name} signature`);

/**
 * Give a department a new design. `replaceOwn` also takes away looks people had of
 * their own, which "Undo" gives back. Returns who has to copy their signature again.
 */
export async function setDesign(
  ctx: Context,
  brandId: string,
  department: Department,
  content: SignatureContent,
  by: { userId: string; withStrategist: boolean; replaceOwn: boolean },
): Promise<{ copyAgain: string[] }> {
  const design = differences(withoutPerson(content), brandContent(department.look));
  const here = inDepartment(brandId, department);
  const own = by.replaceOwn
    ? await ctx.db
        .select({ id: signatureMembers.id, design: signatureMembers.design })
        .from(signatureMembers)
        .where(and(here, isNotNull(signatureMembers.design)))
    : [];
  const undo: DesignUndo = {
    design: department.look.design ?? null,
    people: own.map((p) => ({ id: p.id, design: p.design! })),
    at: new Date().toISOString(),
    byUserId: by.userId,
  };
  await ctx.db.transaction(async (tx) => {
    await tx.update(brandKits).set({ design, designChangedAt: new Date(), undo }).where(eq(brandKits.id, department.id));
    if (own.length) await tx.update(signatureMembers).set({ design: null }).where(inArray(signatureMembers.id, own.map((p) => p.id)));
  });
  await addRecord(ctx.db, {
    brandId,
    app: 'sigkitt',
    kind: 'design_changed',
    title: `${signatureOf(department)} has a new design${by.withStrategist ? ', made with the Strategist' : ''}`,
    path: `/departments/${department.id}`,
    actorUserId: by.userId,
  });
  const installed = await ctx.db
    .select({ id: signatureMembers.id })
    .from(signatureMembers)
    .where(and(here, eq(signatureMembers.isActive, true), isNotNull(signatureMembers.installedAt), isNull(signatureMembers.design)));
  return { copyAgain: installed.map((p) => p.id) };
}

export const departmentsRouter = router({
  create: protectedProcedure
    .input(
      brandInput.extend({
        name,
        /** Null = start from the brand kit alone. */
        from: z.object({ kind: z.enum(['department', 'version']), id: z.string().uuid() }).nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { brand, userId } = await openSigkitt(ctx, input.brandId);
      const departments = await departmentsOf(ctx.db, brand);
      if (departments.some((d) => d.name.toLowerCase() === input.name.toLowerCase())) {
        throw new TRPCError({ code: 'CONFLICT', message: `You already have a ${input.name} department.` });
      }
      const { from } = input;
      let seed: Record<string, unknown> = {};
      if (from?.kind === 'department') {
        findDepartment(departments, from.id);
        const [source] = await ctx.db.select().from(brandKits).where(eq(brandKits.id, from.id)).limit(1);
        seed = cloneDepartmentDesign(source!, null);
      } else if (from) {
        const [version] = await ctx.db
          .select({ data: savedSignatures.data })
          .from(savedSignatures)
          .where(and(eq(savedSignatures.id, from.id), eq(savedSignatures.brandId, brand.id)))
          .limit(1);
        if (!version) throw new TRPCError({ code: 'NOT_FOUND', message: 'That signature no longer exists.' });
        // Someone's own LinkedIn isn't the whole department's: only the look comes along.
        seed = { design: splitContent(departments[0]!.look, readContent(version.data)).design };
      }
      const ofBrand = eq(brandKits.brandId, brand.id);
      const [[place], slugs] = await Promise.all([
        ctx.db.select({ last: max(brandKits.sortOrder) }).from(brandKits).where(ofBrand),
        ctx.db.select({ slug: brandKits.slug }).from(brandKits).where(ofBrand),
      ]);
      const [row] = await ctx.db
        .insert(brandKits)
        .values({
          name: departments[0]!.look.name,
          ...seed,
          brandId: brand.id,
          createdByUserId: userId,
          departmentName: input.name,
          slug: mintDepartmentSlug(
            input.name,
            slugs.map((s) => s.slug),
          ),
          isDefault: false,
          sortOrder: (place?.last ?? 0) + 1,
        })
        .returning({ id: brandKits.id });
      await addDeskApp(ctx.db, brand.id, 'sigkitt');
      return row!;
    }),

  rename: protectedProcedure.input(departmentInput.extend({ name })).mutation(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const departments = await departmentsOf(ctx.db, brand);
    const { id } = findDepartment(departments, input.departmentId);
    if (departments.some((d) => d.id !== id && d.name.toLowerCase() === input.name.toLowerCase())) {
      throw new TRPCError({ code: 'CONFLICT', message: `You already have a ${input.name} department.` });
    }
    await ctx.db.update(brandKits).set({ departmentName: input.name }).where(eq(brandKits.id, id));
  }),

  /** New people start in the main one, and it can't be deleted. Nobody changes design because of this. */
  makeMain: protectedProcedure.input(departmentInput).mutation(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const departments = await departmentsOf(ctx.db, brand);
    const { id, isDefault } = findDepartment(departments, input.departmentId);
    if (isDefault) return;
    await ctx.db.transaction(async (tx) => {
      // People who were never put anywhere follow the main one, so first write down where they are now.
      await tx
        .update(signatureMembers)
        .set({ departmentId: departments[0]!.id })
        .where(and(eq(signatureMembers.brandId, brand.id), isNull(signatureMembers.departmentId)));
      await tx.update(brandKits).set({ isDefault: false }).where(and(eq(brandKits.brandId, brand.id), eq(brandKits.isDefault, true)));
      await tx.update(brandKits).set({ isDefault: true }).where(eq(brandKits.id, id));
    });
  }),

  /** Where the page with everyone's signature is: one department's, or the whole brand's. */
  teamPage: protectedProcedure.input(brandInput.extend({ departmentId: z.string().uuid().nullable() })).query(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const ofBrand = brand.signatureSlug ?? (await ensureBrandSignatureSlug(ctx.db, brand.id));
    if (!input.departmentId) return { path: `/team/${ofBrand}` };
    const [kit] = await ctx.db
      .select({ slug: brandKits.slug })
      .from(brandKits)
      .where(and(eq(brandKits.id, input.departmentId), eq(brandKits.brandId, brand.id)))
      .limit(1);
    if (!kit) throw new TRPCError({ code: 'NOT_FOUND', message: 'That department no longer exists.' });
    return { path: `/team/${ofBrand}/${kit.slug}` };
  }),

  /** Its people move to the default department; nobody loses their signature or their seat. */
  remove: protectedProcedure.input(departmentInput).mutation(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const departments = await departmentsOf(ctx.db, brand);
    const { id, isDefault } = findDepartment(departments, input.departmentId);
    if (isDefault) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'This is your main department, so it can’t be deleted.' });
    const main = departments[0]!.id;
    const campaigns = eq(signatureCampaigns.brandId, brand.id);
    await ctx.db.transaction(async (tx) => {
      // Rows are anchored to a department and deleted with it, so move the anchors first.
      await tx.update(signatureMembers).set({ signatureBrandId: main }).where(eq(signatureMembers.signatureBrandId, id));
      await tx.update(signatureCampaigns).set({ signatureBrandId: main }).where(eq(signatureCampaigns.signatureBrandId, id));
      // A campaign that was only for this department has nowhere left to show.
      await tx
        .update(signatureCampaigns)
        .set({ isActive: false })
        .where(and(campaigns, sql`${signatureCampaigns.departmentIds} = array[${id}]::uuid[]`));
      await tx
        .update(signatureCampaigns)
        .set({ departmentIds: sql`array_remove(${signatureCampaigns.departmentIds}, ${id}::uuid)` })
        .where(and(campaigns, sql`${id}::uuid = any(${signatureCampaigns.departmentIds})`));
      await tx.delete(brandKits).where(eq(brandKits.id, id));
    });
  }),

  saveDesign: protectedProcedure.input(departmentInput.extend({ content: signatureContent })).mutation(async ({ ctx, input }) => {
    const { brand, userId } = await openSigkitt(ctx, input.brandId);
    const department = findDepartment(await departmentsOf(ctx.db, brand), input.departmentId);
    return setDesign(ctx, brand.id, department, input.content, { userId, withStrategist: false, replaceOwn: false });
  }),

  /** Puts back what the last change replaced. */
  undoDesign: protectedProcedure.input(departmentInput).mutation(async ({ ctx, input }) => {
    const { brand, userId } = await openSigkitt(ctx, input.brandId);
    const department = findDepartment(await departmentsOf(ctx.db, brand), input.departmentId);
    const { undo } = department;
    if (!undo) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'There’s nothing to undo.' });
    await ctx.db.transaction(async (tx) => {
      await tx.update(brandKits).set({ design: undo.design, designChangedAt: new Date(), undo: null }).where(eq(brandKits.id, department.id));
      for (const person of undo.people) {
        await tx
          .update(signatureMembers)
          .set({ design: person.design })
          // Unless they've since made themselves another.
          .where(and(eq(signatureMembers.id, person.id), eq(signatureMembers.brandId, brand.id), isNull(signatureMembers.design)));
      }
    });
    await addRecord(ctx.db, {
      brandId: brand.id,
      app: 'sigkitt',
      kind: 'design_changed',
      title: `${signatureOf(department)} went back to its earlier design`,
      path: `/departments/${department.id}`,
      actorUserId: userId,
    });
  }),
});

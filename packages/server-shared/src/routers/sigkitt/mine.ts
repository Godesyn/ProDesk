/** Someone's own signature: the versions they've saved, and putting one in their email. */
import { TRPCError } from '@trpc/server';
import { and, count, desc, eq, ne, notLike } from 'drizzle-orm';
import { z } from 'zod';
import { savedSignatures, signatureMembers, users } from '../../db/schema.js';
import { addDeskApp } from '../../modules/desk/apps.js';
import { addRecord } from '../../modules/desk/records.js';
import { ensureBrandKit } from '../../modules/signatures/billing.js';
import { splitContent } from '../../modules/signatures/content.js';
import { readContent, signatureContent } from '../../modules/signatures/content-schema.js';
import { EMAIL_APPS, EMAIL_APP_NAMES } from '../../modules/signatures/install-status.js';
import { seatsChanged, seatTerms } from '../../modules/signatures/seats.js';
import { sendSteps } from '../../modules/signatures/steps.js';
import { protectedProcedure, router } from '../../trpc/trpc.js';
import { brandInput, departmentFor, departmentsOf, openSigkitt } from './access.js';

const MAX_VERSIONS = 50;
/** The earlier app kept its open editor in this table under a name like `__this__`. */
const isVersion = notLike(savedSignatures.name, '\\_\\_%');

export const versionsRouter = router({
  /** Yours, newest first. `everyone` adds your teammates', for people who design for others. */
  list: protectedProcedure.input(brandInput.extend({ everyone: z.boolean().default(false) })).query(async ({ ctx, input }) => {
    const { brand, userId } = await openSigkitt(ctx, input.brandId, input.everyone ? 'Editor' : 'Own');
    const rows = await ctx.db
      .select({ version: savedSignatures, by: users.firstName, app: signatureMembers.installedApp, installedAt: signatureMembers.installedAt })
      .from(savedSignatures)
      .leftJoin(users, eq(savedSignatures.createdByUserId, users.id))
      .leftJoin(signatureMembers, eq(savedSignatures.memberId, signatureMembers.id))
      .where(and(eq(savedSignatures.brandId, brand.id), isVersion, ...(input.everyone ? [] : [eq(savedSignatures.createdByUserId, userId)])))
      .orderBy(desc(savedSignatures.isLive), desc(savedSignatures.updatedAt))
      .limit(200);
    return rows.map(({ version, by, app, installedAt }) => ({
      id: version.id,
      name: version.name,
      content: readContent(version.data),
      isLive: version.isLive,
      mine: version.createdByUserId === userId,
      by,
      installedApp: version.isLive ? app : null,
      /** Saved again since it was installed: their email still has the older one. */
      changedSince: version.isLive && !!installedAt && version.updatedAt > installedAt,
      updatedAt: version.updatedAt,
    }));
  }),

  /** Creates a version, or updates it when `id` is given. */
  save: protectedProcedure
    .input(brandInput.extend({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(80).optional(), content: signatureContent.optional() }))
    .mutation(async ({ ctx, input }) => {
      const { brand, userId } = await openSigkitt(ctx, input.brandId, 'Own');
      const mine = and(eq(savedSignatures.brandId, brand.id), eq(savedSignatures.createdByUserId, userId), isVersion);
      const data = input.content && JSON.stringify(input.content);
      if (input.id) {
        const [row] = await ctx.db
          .update(savedSignatures)
          // A new name alone isn't a change to the signature.
          .set({ ...(input.name && { name: input.name }), ...(data ? { data, updatedAt: new Date() } : { updatedAt: savedSignatures.updatedAt }) })
          .where(and(mine, eq(savedSignatures.id, input.id)))
          .returning({ id: savedSignatures.id });
        // Deleted in another tab: keep the work as a new version.
        if (row || !data) return row ?? { id: input.id };
      }
      const [existing] = await ctx.db.select({ n: count() }).from(savedSignatures).where(mine);
      if (existing!.n >= MAX_VERSIONS) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: `You have ${MAX_VERSIONS} saved signatures. Delete one you don’t need first.` });
      }
      const [row] = await ctx.db
        .insert(savedSignatures)
        .values({
          brandId: brand.id,
          createdByUserId: userId,
          name: input.name ?? (existing!.n ? `Signature ${existing!.n + 1}` : 'My signature'),
          data: data ?? '{}',
        })
        .returning({ id: savedSignatures.id });
      await addDeskApp(ctx.db, brand.id, 'sigkitt');
      return row!;
    }),

  /**
   * Signatures the earlier app kept in someone's browser, saved here for the first
   * time. They're read field by field, because some hold values we no longer take.
   */
  bringOver: protectedProcedure
    .input(brandInput.extend({ saved: z.array(z.object({ name: z.string().trim().max(200), data: z.record(z.string(), z.unknown()) })).min(1).max(MAX_VERSIONS) }))
    .mutation(async ({ ctx, input }) => {
      const { brand, userId } = await openSigkitt(ctx, input.brandId, 'Own');
      const [existing] = await ctx.db
        .select({ n: count() })
        .from(savedSignatures)
        .where(and(eq(savedSignatures.brandId, brand.id), eq(savedSignatures.createdByUserId, userId), isVersion));
      const room = input.saved.slice(0, Math.max(0, MAX_VERSIONS - existing!.n));
      if (!room.length) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: `You have ${MAX_VERSIONS} saved signatures. Delete one you don’t need first.` });
      await ctx.db.insert(savedSignatures).values(
        room.map(({ name, data }) => ({
          brandId: brand.id,
          createdByUserId: userId,
          name: name.replace(/^_+/, '').slice(0, 80) || 'My signature',
          data: JSON.stringify(readContent(JSON.stringify(data))),
        })),
      );
      return { kept: room.length, left: input.saved.length - room.length };
    }),

  remove: protectedProcedure.input(brandInput.extend({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const { brand, userId, role } = await openSigkitt(ctx, input.brandId, 'Own');
    await ctx.db
      .delete(savedSignatures)
      .where(
        and(
          eq(savedSignatures.id, input.id),
          eq(savedSignatures.brandId, brand.id),
          // An admin can tidy up after someone who has left.
          ...(role === 'Admin' ? [] : [eq(savedSignatures.createdByUserId, userId)]),
        ),
      );
  }),
});

export const installRouter = router({
  /**
   * Puts a version on the person's own line in the list, so its links and banner are
   * theirs. Comes before copying. Their own seat never waits for a card.
   */
  prepare: protectedProcedure
    .input(brandInput.extend({ versionId: z.string().uuid(), departmentId: z.string().uuid().optional() }))
    .mutation(async ({ ctx, input }) => {
      const { brand, userId, user, role, me } = await openSigkitt(ctx, input.brandId, 'Own');
      const [version] = await ctx.db
        .select()
        .from(savedSignatures)
        .where(and(eq(savedSignatures.id, input.versionId), eq(savedSignatures.brandId, brand.id), eq(savedSignatures.createdByUserId, userId)))
        .limit(1);
      if (!version) throw new TRPCError({ code: 'NOT_FOUND', message: 'That signature no longer exists.' });
      const departments = await departmentsOf(ctx.db, brand);
      const department = departmentFor(departments, role === 'Own' ? me?.departmentId : (input.departmentId ?? me?.departmentId));
      const content = { ...readContent(version.data), email: user.email };
      if (!content.fullName) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Add your name first.' });
      const { details, design } = splitContent(department.look, content);
      const values = { ...details, design, departmentId: department.isDefault ? null : department.id };

      if (me) {
        await ctx.db
          .update(signatureMembers)
          .set({ ...values, isActive: true, pausedAt: null })
          .where(eq(signatureMembers.id, me.id));
        if (!me.isActive) await seatsChanged(ctx.db, brand.id);
      } else if (role !== 'Admin' && !(await seatTerms(ctx.db, brand.ownerId)).needsCard) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'You aren’t on the SigKitt list yet. Ask the owner or an admin to add you.' });
      }
      const memberId =
        me?.id ??
        (
          await ctx.db
            .insert(signatureMembers)
            .values({ ...values, brandId: brand.id, signatureBrandId: await ensureBrandKit(ctx.db, brand.id, userId) })
            .returning({ id: signatureMembers.id })
        )[0]!.id;
      if (!me) await seatsChanged(ctx.db, brand.id);
      await ctx.db.update(savedSignatures).set({ memberId, updatedAt: savedSignatures.updatedAt }).where(eq(savedSignatures.id, version.id));
      return { memberId, departmentId: department.id };
    }),

  /** "I've added it": we can't see inside their email app, so we ask. */
  confirm: protectedProcedure
    .input(brandInput.extend({ versionId: z.string().uuid(), app: z.enum(EMAIL_APPS) }))
    .mutation(async ({ ctx, input }) => {
      const { brand, userId, me } = await openSigkitt(ctx, input.brandId, 'Own');
      if (!me) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Copy your signature first.' });
      await ctx.db
        .update(signatureMembers)
        .set({ installedAt: new Date(), installedApp: input.app, reminders: 0 })
        .where(eq(signatureMembers.id, me.id));
      const mine = and(eq(savedSignatures.brandId, brand.id), eq(savedSignatures.createdByUserId, userId));
      const keep = { updatedAt: savedSignatures.updatedAt };
      await ctx.db.update(savedSignatures).set({ isLive: false, ...keep }).where(and(mine, ne(savedSignatures.id, input.versionId)));
      await ctx.db.update(savedSignatures).set({ isLive: true, ...keep }).where(and(mine, eq(savedSignatures.id, input.versionId)));
      if (!me.installedAt) {
        await addRecord(ctx.db, {
          brandId: brand.id,
          app: 'sigkitt',
          kind: 'installed',
          title: `${me.fullName}’s signature is in ${EMAIL_APP_NAMES[input.app]}`,
          path: '/team',
          actorUserId: userId,
        });
      }
    }),

  /** For when copying doesn't work on this computer. */
  emailMe: protectedProcedure.input(brandInput).mutation(async ({ ctx, input }) => {
    const { me, userId } = await openSigkitt(ctx, input.brandId, 'Own');
    if (!me) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Save your signature first.' });
    await sendSteps(ctx.db, [me], me.installedAt ? 'changed' : 'new', userId);
  }),
});

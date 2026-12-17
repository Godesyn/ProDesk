/** The people with a signature. One person is one seat, whichever department they're in. */
import { TRPCError } from '@trpc/server';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../../db/index.js';
import { signatureMembers, staff, users } from '../../db/schema.js';
import { HOUR, assertRateLimit } from '../../lib/rate-limit.js';
import { addDeskApp } from '../../modules/desk/apps.js';
import { addRecord } from '../../modules/desk/records.js';
import { ensureBrandKit } from '../../modules/signatures/billing.js';
import { emailProblem } from '../../modules/signatures/checks.js';
import { SOCIAL_KEYS, type SocialKey } from '../../modules/signatures/content.js';
import { signatureContent } from '../../modules/signatures/content-schema.js';
import { installStatus } from '../../modules/signatures/install-status.js';
import { peopleAdded, seatsChanged, seatTerms } from '../../modules/signatures/seats.js';
import { sendSteps } from '../../modules/signatures/steps.js';
import { protectedProcedure, router } from '../../trpc/trpc.js';
import { brandInput, departmentFor, departmentsOf, findDepartment, openSigkitt, type Department } from './access.js';

const emails = z
  .array(z.string().trim().toLowerCase().min(1).max(254))
  .min(1)
  .max(200, 'Add up to 200 people at a time.')
  .transform((list) => [...new Set(list)]);
const ids = z.array(z.string().uuid()).min(1).max(500);

/** "leo.marsh@…" → "Leo Marsh": a start, until they fill in their own. */
export const nameFromEmail = (email: string) =>
  email
    .split('@')[0]!
    .replace(/\+.*$/, '')
    .split(/[._-]+/)
    .filter((part) => part && !/^\d+$/.test(part))
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ') || email;

type Person = typeof signatureMembers.$inferSelect;

export type EmailVerdict =
  | { email: string; state: 'new' }
  /** On the list but in another department: they move, and no seat is added. */
  | { email: string; state: 'moves'; name: string; from: string }
  | { email: string; state: 'here'; name: string }
  | { email: string; state: 'invalid'; problem: string };

async function sortOut(db: DB, brandId: string, departments: Department[], into: Department, list: string[]) {
  const known = await db
    .select()
    .from(signatureMembers)
    .where(and(eq(signatureMembers.brandId, brandId), inArray(sql`lower(${signatureMembers.email})`, list)));
  return list.map((email): { verdict: EmailVerdict; person?: Person } => {
    const problem = emailProblem(email);
    if (problem) return { verdict: { email, state: 'invalid', problem } };
    const person = known.find((p) => p.email?.toLowerCase() === email);
    if (!person) return { verdict: { email, state: 'new' } };
    const from = departmentFor(departments, person.departmentId);
    const name = person.fullName;
    return { person, verdict: from.id === into.id ? { email, state: 'here', name } : { email, state: 'moves', name, from: from.name } };
  });
}

const DAY_MS = 86_400_000;

/** What's added to today's bill for the rest of this month. Stripe has the last word. */
function dueToday(each: number, seats: number, nextInvoiceOn: Date | null): number | null {
  if (!nextInvoiceOn) return null;
  const start = new Date(nextInvoiceOn);
  start.setUTCMonth(start.getUTCMonth() - 1);
  const whole = (nextInvoiceOn.getTime() - start.getTime()) / DAY_MS;
  const left = Math.min(whole, Math.max(0, (nextInvoiceOn.getTime() - Date.now()) / DAY_MS));
  return Math.round(((each * seats * left) / whole) * 100) / 100;
}

/** Details someone may have filled in for them. Empty = cleared. */
const details = signatureContent.pick({ fullName: true, jobTitle: true, department: true, phone: true, mobile: true, photoUrl: true, linkedin: true });

/** A row of an imported list. */
const imported = signatureContent
  .pick({ fullName: true, jobTitle: true, department: true, phone: true, mobile: true, ...(Object.fromEntries(SOCIAL_KEYS.map((k) => [k, true])) as Record<SocialKey, true>) })
  .extend({ email: z.string().trim().toLowerCase().max(254) });

export const peopleRouter = router({
  list: protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const [departments, people] = await Promise.all([
      departmentsOf(ctx.db, brand),
      ctx.db.select().from(signatureMembers).where(eq(signatureMembers.brandId, brand.id)).orderBy(asc(signatureMembers.fullName)),
    ]);
    return people.map(({ installKey: _secret, renderedIconUrls: _icons, signatureBrandId: _anchor, photoKey: _key, ...person }) => {
      const department = departmentFor(departments, person.departmentId);
      return { ...person, departmentId: department.id, status: installStatus(person, department.designChangedAt) };
    });
  }),

  /** What adding these addresses would do and cost, before anything is done. */
  check: protectedProcedure.input(brandInput.extend({ departmentId: z.string().uuid(), emails })).query(async ({ ctx, input }) => {
    const { brand, role } = await openSigkitt(ctx, input.brandId);
    const departments = await departmentsOf(ctx.db, brand);
    const into = findDepartment(departments, input.departmentId);
    const [list, terms] = await Promise.all([sortOut(ctx.db, brand.id, departments, into, input.emails), seatTerms(ctx.db, brand.ownerId)]);
    const newSeats = list.filter(({ verdict }) => verdict.state === 'new').length;
    return {
      people: list.map(({ verdict }) => verdict),
      newSeats,
      each: terms.each,
      currency: terms.currency,
      needsCard: terms.needsCard,
      dueToday: terms.each === null ? null : dueToday(terms.each, newSeats, terms.nextInvoiceOn),
      nextInvoiceOn: terms.nextInvoiceOn,
      mayAdd: role === 'Admin' || newSeats === 0,
    };
  }),

  /**
   * Adds people to a department and emails them their steps. Those already on the
   * list move there. Without a card the new ones wait (seats.ts switches them on).
   */
  add: protectedProcedure
    .input(
      brandInput.extend({
        departmentId: z.string().uuid(),
        emails,
        /** How many new seats the person agreed to pay for. */
        agreedSeats: z.number().int().min(0),
        /** From an imported list. Only for new people: those already here may have filled in their own. */
        details: z.array(imported).max(200).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { brand, userId, role } = await openSigkitt(ctx, input.brandId);
      const departments = await departmentsOf(ctx.db, brand);
      const into = findDepartment(departments, input.departmentId);
      const list = await sortOut(ctx.db, brand.id, departments, into, input.emails);
      const bad = list.find(({ verdict }) => verdict.state === 'invalid')?.verdict;
      if (bad?.state === 'invalid') throw new TRPCError({ code: 'BAD_REQUEST', message: bad.problem });
      const fresh = list.filter(({ verdict }) => verdict.state === 'new').map(({ verdict }) => verdict.email);
      if (fresh.length && role !== 'Admin') {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Each new person adds to the bill, so only the owner or an admin can add them.' });
      }
      if (fresh.length > input.agreedSeats) {
        throw new TRPCError({ code: 'CONFLICT', message: 'The number of new seats has changed. Check it and confirm again.' });
      }

      const departmentId = into.isDefault ? null : into.id;
      const moving = list.flatMap(({ verdict, person }) => (verdict.state === 'moves' && person ? [person] : []));
      if (moving.length) {
        await ctx.db
          .update(signatureMembers)
          .set({ departmentId })
          .where(inArray(signatureMembers.id, moving.map((p) => p.id)));
        await sendSteps(ctx.db, moving.filter((p) => p.installedAt), 'changed', userId);
      }
      if (!fresh.length) return { added: 0, moved: moving.length, waiting: 0 };

      const { needsCard } = await seatTerms(ctx.db, brand.ownerId);
      const [anchor, accounts] = await Promise.all([
        ensureBrandKit(ctx.db, brand.id, userId),
        // Their real name, when they already work in this brand's ProDesk.
        ctx.db
          .select({ email: sql<string>`lower(${users.email})`, first: users.firstName, last: users.lastName })
          .from(users)
          .leftJoin(staff, and(eq(staff.userId, users.id), eq(staff.brandId, brand.id)))
          .where(and(inArray(sql`lower(${users.email})`, fresh), sql`(${staff.id} is not null or ${users.id} = ${brand.ownerId})`)),
      ]);
      const added = await ctx.db
        .insert(signatureMembers)
        .values(
          fresh.map((email) => {
            const account = accounts.find((a) => a.email === email);
            const { email: _email, fullName, ...rest } = input.details.find((d) => d.email === email) ?? { email };
            return {
              ...(Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) as Partial<typeof signatureMembers.$inferInsert>),
              brandId: brand.id,
              signatureBrandId: anchor,
              departmentId,
              email,
              fullName: fullName || [account?.first, account?.last].filter(Boolean).join(' ') || nameFromEmail(email),
              isActive: !needsCard,
            };
          }),
        )
        .returning();
      await addDeskApp(ctx.db, brand.id, 'sigkitt');
      if (needsCard) return { added: 0, moved: moving.length, waiting: added.length };

      await seatsChanged(ctx.db, brand.id);
      await addRecord(ctx.db, {
        brandId: brand.id,
        app: 'sigkitt',
        kind: 'person_added',
        title: peopleAdded(added.map((p) => p.fullName)),
        path: '/team',
        actorUserId: userId,
      });
      await sendSteps(ctx.db, added, 'new', userId);
      return { added: added.length, moved: moving.length, waiting: 0 };
    }),

  move: protectedProcedure.input(brandInput.extend({ ids, departmentId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    const into = findDepartment(await departmentsOf(ctx.db, brand), input.departmentId);
    const moved = await ctx.db
      .update(signatureMembers)
      .set({ departmentId: into.isDefault ? null : into.id })
      .where(and(eq(signatureMembers.brandId, brand.id), inArray(signatureMembers.id, input.ids)))
      .returning({ id: signatureMembers.id, installedAt: signatureMembers.installedAt });
    return { moved: moved.length, copyAgain: moved.filter((p) => p.installedAt).map((p) => p.id) };
  }),

  /** The seat stops; the signature in their email app keeps working as it is. */
  remove: protectedProcedure.input(brandInput.extend({ ids })).mutation(async ({ ctx, input }) => {
    const { brand, userId } = await openSigkitt(ctx, input.brandId, 'Admin');
    const gone = await ctx.db
      .delete(signatureMembers)
      .where(and(eq(signatureMembers.brandId, brand.id), inArray(signatureMembers.id, input.ids)))
      .returning({ fullName: signatureMembers.fullName, isActive: signatureMembers.isActive });
    if (!gone.some((p) => p.isActive)) return;
    await seatsChanged(ctx.db, brand.id);
    await addRecord(ctx.db, {
      brandId: brand.id,
      app: 'sigkitt',
      kind: 'person_removed',
      title: gone.length === 1 ? `${gone[0]!.fullName} was removed from SigKitt` : `${gone.length} people were removed from SigKitt`,
      path: '/team',
      actorUserId: userId,
    });
  }),

  /** Fill in or correct someone's details for them. */
  update: protectedProcedure.input(brandInput.extend({ id: z.string().uuid(), details })).mutation(async ({ ctx, input }) => {
    const { brand } = await openSigkitt(ctx, input.brandId);
    if (input.details.fullName === '') throw new TRPCError({ code: 'BAD_REQUEST', message: 'They need a name — it’s the first line.' });
    const values = Object.fromEntries(Object.entries(input.details).map(([k, v]) => [k, v || null])) as Partial<typeof signatureMembers.$inferInsert>;
    if (!Object.keys(values).length) return;
    await ctx.db
      .update(signatureMembers)
      .set(values)
      .where(and(eq(signatureMembers.id, input.id), eq(signatureMembers.brandId, brand.id)));
  }),

  /** "Copy it again" for those who have it already, the install steps for everyone else. */
  sendSteps: protectedProcedure.input(brandInput.extend({ ids })).mutation(async ({ ctx, input }) => {
    const { brand, userId } = await openSigkitt(ctx, input.brandId);
    await assertRateLimit(`sigkitt:steps:${brand.id}`, 30, HOUR, 'You’ve sent a lot of emails this hour. Try again in a little while.');
    const people = await ctx.db
      .select()
      .from(signatureMembers)
      .where(and(eq(signatureMembers.brandId, brand.id), inArray(signatureMembers.id, input.ids)));
    const again = await sendSteps(ctx.db, people.filter((p) => p.installedAt), 'changed', userId);
    const first = await sendSteps(ctx.db, people.filter((p) => !p.installedAt), 'new', userId);
    return { sent: again + first, withoutEmail: people.filter((p) => !p.email).length };
  }),
});

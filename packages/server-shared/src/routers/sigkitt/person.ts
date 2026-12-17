/**
 * The page behind someone's install link. No account: the key in their link is the
 * proof, so these only ever show and change that one person's details.
 */
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../../db/index.js';
import { brands, signatureMembers } from '../../db/schema.js';
import { HOUR, assertRateLimit } from '../../lib/rate-limit.js';
import { addRecord } from '../../modules/desk/records.js';
import { bannerFor } from '../../modules/signatures/banners.js';
import { signatureContent } from '../../modules/signatures/content-schema.js';
import { EMAIL_APPS, EMAIL_APP_NAMES } from '../../modules/signatures/install-status.js';
import { savePicture, pictureInput } from '../../modules/signatures/pictures.js';
import { getSigkittSettings } from '../../modules/signatures/settings.js';
import { publicProcedure, router } from '../../trpc/trpc.js';
import { departmentFor, departmentsOf } from './access.js';
import { printedDetails } from './team-page.js';

const keyInput = z.object({ key: z.string().uuid() });

async function openByKey(db: DB, key: string) {
  const [row] = await db
    .select({ person: signatureMembers, brand: brands })
    .from(signatureMembers)
    .innerJoin(brands, eq(signatureMembers.brandId, brands.id))
    .where(eq(signatureMembers.installKey, key))
    .limit(1);
  const usable = row && row.person.isActive && !(await getSigkittSettings(db, row.brand.id)).removedAt;
  if (!usable) throw new TRPCError({ code: 'NOT_FOUND', message: 'This link isn’t active any more. Ask whoever sent it for a new one.' });
  return row;
}

const details = signatureContent.pick({ fullName: true, jobTitle: true, phone: true, mobile: true, photoUrl: true, linkedin: true });

export const personRouter = router({
  get: publicProcedure.input(keyInput).query(async ({ ctx, input }) => {
    const { person, brand } = await openByKey(ctx.db, input.key);
    const [departments, settings, banner] = await Promise.all([
      departmentsOf(ctx.db, brand),
      getSigkittSettings(ctx.db, brand.id),
      bannerFor(ctx.db, person.id),
    ]);
    const department = departmentFor(departments, person.departmentId);
    await ctx.db.update(signatureMembers).set({ openedAt: new Date() }).where(eq(signatureMembers.id, person.id));
    return {
      id: person.id,
      brandId: brand.id,
      brandName: brand.businessName,
      brandLogoUrl: brand.logoUrl,
      department: { id: department.id, name: department.name, isDefault: department.isDefault, look: department.look },
      person: printedDetails(person),
      disclaimerOn: settings.disclaimerOn,
      banner: banner?.shown ?? null,
      installedAt: person.installedAt,
      installedApp: person.installedApp,
    };
  }),

  save: publicProcedure.input(keyInput.extend({ details })).mutation(async ({ ctx, input }) => {
    const { person } = await openByKey(ctx.db, input.key);
    await assertRateLimit(`sigkitt:person:${person.id}`, 60, HOUR, 'That’s a lot of changes at once. Try again in a little while.');
    if (input.details.fullName === '') throw new TRPCError({ code: 'BAD_REQUEST', message: 'Add your name — it’s the first line.' });
    const values = Object.fromEntries(Object.entries(input.details).map(([k, v]) => [k, v || null])) as Partial<typeof signatureMembers.$inferInsert>;
    if (!Object.keys(values).length) return;
    await ctx.db.update(signatureMembers).set(values).where(eq(signatureMembers.id, person.id));
  }),

  uploadPhoto: publicProcedure.input(keyInput.extend({ picture: pictureInput })).mutation(async ({ ctx, input }) => {
    const { person } = await openByKey(ctx.db, input.key);
    await assertRateLimit(`sigkitt:photo:${person.id}`, 20, HOUR, 'That’s a lot of photos at once. Try again in a little while.');
    const { url } = await savePicture(ctx.db, person.brandId, input.picture, null);
    return { url };
  }),

  installed: publicProcedure.input(keyInput.extend({ app: z.enum(EMAIL_APPS) })).mutation(async ({ ctx, input }) => {
    const { person } = await openByKey(ctx.db, input.key);
    await ctx.db
      .update(signatureMembers)
      .set({ installedAt: new Date(), installedApp: input.app, reminders: 0 })
      .where(eq(signatureMembers.id, person.id));
    if (person.installedAt) return;
    await addRecord(ctx.db, {
      brandId: person.brandId,
      app: 'sigkitt',
      kind: 'installed',
      title: `${person.fullName}’s signature is in ${EMAIL_APP_NAMES[input.app]}`,
      path: '/team',
    });
  }),
});

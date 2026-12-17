/** The ProDesk home: live numbers, set-up steps, the Records feed and search. */
import { z } from 'zod';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { router, protectedProcedure } from '../trpc/trpc.js';
import { brands, staff, users } from '../db/schema.js';
import { assertBrandAccess } from '../trpc/permissions.js';
import { DESK_APPS, addDeskApp } from '../modules/desk/apps.js';
import { addeyHome, searchCodes, searchPeople, sigkittHome } from '../modules/desk/home.js';
import { openDesk } from '../modules/desk/open-desk.js';
import { countUnread, listRecords, markRecordsRead } from '../modules/desk/records.js';
import { appRole, deskRole, isBrandAdmin } from '../modules/desk/roles.js';
import { setupSteps } from '../modules/desk/setup.js';
import { DEFAULT_TIME_ZONE } from '../modules/desk/time-zone.js';

const brandInput = z.object({ brandId: z.string().uuid() });

export const deskRouter = router({
  home: protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
    const { brand, userId, access } = await openDesk(ctx, input.brandId);
    const admin = isBrandAdmin(access);
    const ownerId = admin ? brand.ownerId : null;
    const mayOpen = (app: (typeof DESK_APPS)[number]) => brand.deskApps.includes(app) && appRole(app, access) !== null;

    const [addey, sigkitt, unread, team] = await Promise.all([
      mayOpen('addey') ? addeyHome(ctx.db, brand.id, ownerId, brand.timeZone ?? DEFAULT_TIME_ZONE) : null,
      mayOpen('sigkitt') ? sigkittHome(ctx.db, brand.id, ownerId) : null,
      countUnread(ctx.db, { brandId: brand.id, userId, access }),
      ctx.db.$count(staff, and(eq(staff.brandId, brand.id), inArray(staff.status, ['pending', 'active']))),
    ]);

    return {
      role: deskRole(access),
      canManage: admin,
      apps: brand.deskApps.map((app) => ({ app, role: appRole(app, access) })),
      addey,
      sigkitt,
      // Getting set up means paying and inviting people, which is the admins' job.
      setup: admin
        ? setupSteps({
            apps: brand.deskApps,
            totalCodes: addey?.totalCodes ?? 0,
            everLive: addey?.everLive ?? false,
            people: sigkitt?.people ?? 0,
            hasTeam: team > 0,
          })
        : [],
      ...unread,
    };
  }),

  records: protectedProcedure
    .input(
      brandInput.extend({
        attentionOnly: z.boolean().default(false),
        limit: z.number().int().min(1).max(50).default(20),
        cursor: z.number().int().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { brand, userId, access } = await openDesk(ctx, input.brandId);
      const { items, hasMore } = await listRecords(
        ctx.db,
        { brandId: brand.id, userId, access },
        { limit: input.limit, offset: input.cursor, attentionOnly: input.attentionOnly },
      );
      return { items, nextCursor: hasMore ? input.cursor + input.limit : null };
    }),

  markRecordsRead: protectedProcedure.input(brandInput).mutation(async ({ ctx, input }) => {
    await assertBrandAccess(ctx, input.brandId);
    await markRecordsRead(ctx.db, input.brandId, ctx.user.id);
  }),

  /** Adding an app is free, but it is still a decision for the brand's admins. */
  addApp: protectedProcedure
    .input(brandInput.extend({ app: z.enum(DESK_APPS) }))
    .mutation(async ({ ctx, input }) => {
      await assertBrandAccess(ctx, input.brandId, 'staffManagement');
      return { added: await addDeskApp(ctx.db, input.brandId, input.app) };
    }),

  /** Everyone in the brand, the owner first, for Settings → Team & roles. */
  team: protectedProcedure.input(brandInput).query(async ({ ctx, input }) => {
    await assertBrandAccess(ctx, input.brandId, 'staffManagement');
    const person = {
      firstName: users.firstName,
      lastName: users.lastName,
      photo: users.profileUrl,
    };
    const [[owner], members] = await Promise.all([
      ctx.db
        .select({ ...person, email: users.email })
        .from(brands)
        .innerJoin(users, eq(brands.ownerId, users.id))
        .where(eq(brands.id, input.brandId))
        .limit(1),
      ctx.db
        .select({
          ...person,
          id: staff.id,
          email: staff.email,
          status: staff.status,
          permissions: staff.permissions,
        })
        .from(staff)
        .leftJoin(users, eq(staff.userId, users.id))
        .where(and(eq(staff.brandId, input.brandId), inArray(staff.status, ['pending', 'active'])))
        .orderBy(asc(staff.createdAt)),
    ]);
    const row = (
      p: Pick<NonNullable<typeof owner>, 'firstName' | 'lastName' | 'photo' | 'email'>,
      access: { isOwner: boolean; permissions: string[] },
      seat: { id: string | null; pending: boolean },
    ) => ({
      ...seat,
      name: [p.firstName, p.lastName].filter(Boolean).join(' ') || null,
      email: p.email,
      photo: p.photo,
      permissions: access.permissions,
      role: deskRole(access),
      addey: appRole('addey', access),
      sigkitt: appRole('sigkitt', access),
    });
    return [
      ...(owner ? [row(owner, { isOwner: true, permissions: [] }, { id: null, pending: false })] : []),
      ...members.map((m) =>
        row(m, { isOwner: false, permissions: m.permissions }, { id: m.id, pending: m.status === 'pending' }),
      ),
    ];
  }),

  search: protectedProcedure
    .input(brandInput.extend({ q: z.string().trim().min(1).max(80) }))
    .query(async ({ ctx, input }) => {
      const { brand, access } = await openDesk(ctx, input.brandId);
      const [codes, people] = await Promise.all([
        appRole('addey', access) ? searchCodes(ctx.db, brand.id, input.q, 6) : [],
        appRole('sigkitt', access) ? searchPeople(ctx.db, brand.id, input.q, 4) : [],
      ]);
      return { codes, people };
    }),
});

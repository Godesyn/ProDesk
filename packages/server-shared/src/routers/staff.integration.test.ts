import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { makeTestDb } from '../test/db.js';
import type { DB } from '../db/index.js';
import type { Context } from '../trpc/context.js';
import { brands, staff, users } from '../db/schema.js';

const enqueueEmail = vi.fn();
const sendEmail = vi.fn();
vi.mock('../lib/notify.js', async (real) => ({ ...(await real<object>()), enqueueEmail }));
vi.mock('../modules/email/mailer.js', () => ({ sendEmail, getUnsubscribeUrl: () => 'https://example.com/stop' }));

const { staffRouter } = await import('./staff.js');
const { sendTeamInvite } = await import('../modules/email/team-invite.js');
const { signInviteToken, verifyInviteToken } = await import('../lib/invite-token.js');
const { authRouter } = await import('./auth.js');

const id = { owner: randomUUID(), brand: randomUUID() };
let db: DB;
let close: () => Promise<void>;
const team = () =>
  staffRouter.createCaller({
    db,
    auth: { userId: id.owner },
    user: { id: id.owner, email: 'owner@example.com', isSuperAdmin: false },
    tenant: null,
    clientOrigin: 'http://localhost:5174',
    ip: '127.0.0.1',
  } as unknown as Context);
const visitor = (user: { id: string; email: string } | null) =>
  authRouter.createCaller({ db, auth: user && { userId: user.id }, user, tenant: null, ip: '127.0.0.1' } as unknown as Context);
const invite = (email: string) =>
  team().invite({ orgType: 'brand', orgId: id.brand, email, permissions: ['brandDashboard', 'linksViewer', 'signatures'] });

beforeAll(async () => {
  ({ db, close } = await makeTestDb());
  await db.insert(users).values({ id: id.owner, email: 'owner@example.com', firstName: 'Simon', lastName: '<b>Lee</b>' });
  await db.insert(brands).values({ id: id.brand, ownerId: id.owner, businessName: 'Harbour & Co' });
}, 120_000);
afterAll(() => close());

describe('inviting a teammate', () => {
  it('gives one seat per person, however the address is typed', async () => {
    const seat = await invite('  Dana@Example.com ');
    expect(seat.email).toBe('dana@example.com');
    expect(enqueueEmail).toHaveBeenCalledWith('staff-invite', { staffId: seat.id, origin: 'http://localhost:5174' });
    await expect(invite('DANA@example.com')).rejects.toThrow('already been invited');

    await db.update(staff).set({ status: 'active' }).where(eq(staff.id, seat.id));
    await expect(invite('dana@example.com')).rejects.toThrow('already on the team');

    await team().remove({ id: seat.id });
    expect((await invite('dana@example.com')).status).toBe('pending');
  });

  it('says who, where and what in the email, and links to the seat', async () => {
    const seat = await invite('lee@example.com');
    await sendTeamInvite(db, seat as typeof staff.$inferSelect, 'http://localhost:5174');
    const { to, subject, html } = sendEmail.mock.calls.at(-1)![0] as { to: string; subject: string; html: string };
    expect(to).toBe('lee@example.com');
    expect(subject).toBe('Simon <b>Lee</b> invited you to Harbour & Co');
    expect(html).toContain('Harbour &amp; Co');
    expect(html).not.toContain('<b>Lee</b>');
    expect(html).toContain('Addey (view only), SigKitt');
    const token = /signup\?invite=([^"]+)"/.exec(html)![1]!;
    expect(await verifyInviteToken(token)).toMatchObject({ kind: 'staff', staffId: seat.id });
  });

  it('tells the sign-up screen who is asking, until the seat is taken', async () => {
    const seat = await invite('sky@example.com');
    const token = await signInviteToken({ kind: 'staff', email: seat.email, staffId: seat.id });
    expect(await visitor(null).teamInvite({ token })).toMatchObject({
      seat: {
        email: 'sky@example.com',
        team: 'Harbour & Co',
        role: 'Member',
        apps: ['addey', 'sigkitt'],
        hasAccount: false,
      },
      inviter: 'Simon <b>Lee</b>',
    });
    const old = await signInviteToken({ kind: 'staff', email: seat.email, staffId: seat.id }, -1);
    expect(await visitor(null).teamInvite({ token: old })).toEqual({ seat: null, inviter: 'Simon <b>Lee</b>' });
    expect(await visitor(null).teamInvite({ token: 'made-up' })).toEqual({ seat: null, inviter: null });

    const [sky, other] = [
      { id: randomUUID(), email: 'sky@example.com' },
      { id: randomUUID(), email: 'other@example.com' },
    ];
    await db.insert(users).values([sky, other]);
    // Only the address it was sent to can take the seat.
    expect(await visitor(other).redeemInvite({ token })).toMatchObject({ kind: 'invalid' });
    expect(await visitor(sky).redeemInvite({ token })).toEqual({ kind: 'staff' });
    expect(await visitor(null).teamInvite({ token })).toMatchObject({ seat: null });

    // The link is spent: it must not move the seat to whoever opens it next.
    expect(await visitor(other).redeemInvite({ token })).toMatchObject({ kind: 'invalid' });
    const [after] = await db.select().from(staff).where(eq(staff.id, seat.id));
    expect(after).toMatchObject({ userId: sky.id, status: 'active' });
  });
});

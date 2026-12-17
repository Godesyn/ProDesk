import { eq } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands, users, type staff } from '../../db/schema.js';
import { signInviteToken } from '../../lib/invite-token.js';
import { appRole, deskRole } from '../desk/roles.js';
import { buildTeamInviteEmail, TEAM_INVITE_DAYS } from './auth-emails.js';
import { emailBaseUrl } from './branding.js';
import { getUnsubscribeUrl, sendEmail } from './mailer.js';

/** Ask someone to join a brand. The link both signs them up and gives them their seat. */
export async function sendTeamInvite(db: DB, seat: typeof staff.$inferSelect, origin: string | null | undefined) {
  const [[brand], [inviter]] = await Promise.all([
    db.select({ name: brands.businessName }).from(brands).where(eq(brands.id, seat.brandId!)).limit(1),
    seat.invitedBy
      ? db
          .select({ firstName: users.firstName, lastName: users.lastName, email: users.email })
          .from(users)
          .where(eq(users.id, seat.invitedBy))
          .limit(1)
      : [],
  ]);
  const access = { isOwner: false, permissions: seat.permissions };
  const token = await signInviteToken({ kind: 'staff', email: seat.email, staffId: seat.id }, TEAM_INVITE_DAYS);
  await sendEmail({
    to: seat.email,
    channel: 'staff_invite',
    ...buildTeamInviteEmail({
      brandName: brand?.name ?? 'a team',
      inviterName: [inviter?.firstName, inviter?.lastName].filter(Boolean).join(' ').trim() || null,
      inviterEmail: inviter?.email ?? null,
      role: deskRole(access),
      apps: [
        ...(appRole('addey', access) ? [appRole('addey', access) === 'Viewer' ? 'Addey (view only)' : 'Addey'] : []),
        ...(appRole('sigkitt', access) ? ['SigKitt'] : []),
      ],
      acceptUrl: `${emailBaseUrl(origin)}/signup?invite=${token}`,
      unsubscribeUrl: getUnsubscribeUrl('staff_invite', seat.email),
    }),
  });
}

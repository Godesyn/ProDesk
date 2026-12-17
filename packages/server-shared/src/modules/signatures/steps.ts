/** Emailing people their signature and how to put it in their email app. */
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brandKits, brands, signatureMembers, users } from '../../db/schema.js';
import { env } from '../../lib/env.js';
import { enqueueEmail } from '../../lib/notify.js';
import { sendEmail } from '../email/mailer.js';
import { signatureChangedEmail, installReminderEmail, installStepsEmail } from '../email/sigkitt-emails.js';
import { personContent } from './content.js';
import { combineBrandKit } from './brand-kit-view.js';

/** Why we're writing: their first time, a nudge, or the look has changed since they installed. */
export type StepsKind = 'new' | 'reminder' | 'changed';

type Member = Pick<typeof signatureMembers.$inferSelect, 'id' | 'email' | 'isActive'>;

/** Where someone gets their signature. Works without an account: the key is the proof. */
export function installUrl(installKey: string): string {
  const host = env.VITE_SIGNATURES_PRODESK_ORIGIN;
  return `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}/install/${installKey}`;
}

/** Books an email for each of these people who has an address. Returns how many. */
export async function sendSteps(db: DB, people: readonly Member[], kind: StepsKind, byUserId: string | null): Promise<number> {
  const reachable = people.filter((p) => p.isActive && p.email);
  if (!reachable.length) return 0;
  await db
    .update(signatureMembers)
    .set({
      stepsSentAt: new Date(),
      reminders: kind === 'reminder' ? sql`${signatureMembers.reminders} + 1` : 0,
    })
    .where(inArray(signatureMembers.id, reachable.map((p) => p.id)));
  for (const person of reachable) {
    const job = { memberId: person.id, kind, byUserId };
    // The queue is down: send it now rather than tell someone it went when it didn't.
    if (!(await enqueueEmail('signature-steps', job))) {
      await deliverSteps(db, job).catch((err) => console.error('[sigkitt] steps email failed', person.id, (err as Error).message));
    }
  }
  return reachable.length;
}

/** The job behind `sendSteps`: reads everything fresh, so nobody is sent yesterday's details. */
export async function deliverSteps(db: DB, job: { memberId: string; kind: StepsKind; byUserId: string | null }): Promise<void> {
  const [row] = await db
    .select({ member: signatureMembers, brand: brands })
    .from(signatureMembers)
    .innerJoin(brands, eq(signatureMembers.brandId, brands.id))
    .where(and(eq(signatureMembers.id, job.memberId), eq(signatureMembers.isActive, true), isNotNull(signatureMembers.email)))
    .limit(1);
  if (!row) return;
  const { member, brand } = row;
  // Installed since the nudge was booked.
  if (job.kind === 'reminder' && member.installedAt) return;
  const [[kit], [sender]] = await Promise.all([
    db
      .select()
      .from(brandKits)
      .where(member.departmentId ? eq(brandKits.id, member.departmentId) : and(eq(brandKits.brandId, brand.id), eq(brandKits.isDefault, true)))
      .limit(1),
    db
      .select({ firstName: users.firstName, email: users.email })
      .from(users)
      .where(eq(users.id, job.byUserId ?? brand.ownerId))
      .limit(1),
  ]);
  if (!kit) return;
  const build = { new: installStepsEmail, reminder: installReminderEmail, changed: signatureChangedEmail }[job.kind];
  await sendEmail({
    to: member.email!,
    replyTo: sender?.email,
    ...build({
      brandName: brand.businessName,
      departmentName: kit.isDefault ? null : kit.departmentName,
      senderFirstName: sender?.firstName ?? null,
      signature: personContent(combineBrandKit(kit, brand), member),
      url: installUrl(member.installKey),
    }),
  });
}

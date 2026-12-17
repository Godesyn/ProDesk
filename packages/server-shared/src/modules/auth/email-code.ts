/**
 * The 6-digit code that confirms a new account's email address.
 *
 * Rules (from the ProDesk sign-up design): a code lasts 10 minutes, 5 wrong
 * tries cancel it, and a new one can be sent once every 30 seconds and at most
 * 5 times an hour.
 *
 * All of the state lives in one row per user rather than in Redis, so the limits
 * hold through a Redis restart and can be tested against a real Postgres.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, lt, lte, sql } from 'drizzle-orm';
import { db as defaultDb } from '../../db/index.js';
import { emailVerificationCodes } from '../../db/schema.js';

type Db = typeof defaultDb;

export const EMAIL_CODE_TTL_MS = 10 * 60_000;
export const EMAIL_CODE_MAX_TRIES = 5;
export const EMAIL_CODE_RESEND_GAP_MS = 30_000;
export const EMAIL_CODE_WINDOW_MS = 60 * 60_000;
export const EMAIL_CODE_MAX_PER_WINDOW = 5;

function hashCode(code: string, userId: string): string {
  return createHash('sha256').update(`${code}:${userId}`).digest('hex');
}

const secondsUntil = (at: number, now: number) => Math.max(0, Math.ceil((at - now) / 1000));

export type IssueResult =
  /** A new code was stored — email `code` to the user. */
  | { status: 'issued'; code: string; resendInSec: number }
  /** Nothing was sent: a code went out less than 30 seconds ago. */
  | { status: 'wait'; resendInSec: number }
  /** Nothing was sent: 5 codes already went out this hour. */
  | { status: 'limit'; resendInSec: number };

/**
 * Create a new code for the user, replacing any earlier one.
 *
 * `skipGap` waives the 30-second gap (not the hourly cap) for the one case where
 * a fresh code is owed immediately: the user has just corrected their address.
 */
export async function issueEmailCode(
  db: Db,
  userId: string,
  opts: { skipGap?: boolean; now?: Date } = {},
): Promise<IssueResult> {
  const now = opts.now ?? new Date();
  const t = now.getTime();
  const [row] = await db
    .select()
    .from(emailVerificationCodes)
    .where(eq(emailVerificationCodes.userId, userId))
    .limit(1);

  const windowLive = !!row && row.windowStartedAt.getTime() + EMAIL_CODE_WINDOW_MS > t;
  if (row) {
    const nextAllowed = row.sentAt.getTime() + EMAIL_CODE_RESEND_GAP_MS;
    if (windowLive && row.sentInWindow >= EMAIL_CODE_MAX_PER_WINDOW) {
      const windowEnds = row.windowStartedAt.getTime() + EMAIL_CODE_WINDOW_MS;
      return { status: 'limit', resendInSec: secondsUntil(windowEnds, t) };
    }
    if (!opts.skipGap && nextAllowed > t) {
      return { status: 'wait', resendInSec: secondsUntil(nextAllowed, t) };
    }
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const fresh = {
    codeHash: hashCode(code, userId),
    expiresAt: new Date(t + EMAIL_CODE_TTL_MS),
    attempts: 0,
    sentAt: now,
    windowStartedAt: windowLive ? row.windowStartedAt : now,
    sentInWindow: windowLive ? row.sentInWindow + 1 : 1,
  };
  const [saved] = await db
    .insert(emailVerificationCodes)
    .values({ userId, ...fresh })
    .onConflictDoUpdate({
      target: emailVerificationCodes.userId,
      set: fresh,
      // Two sends racing each other (a double click, two tabs) both read the same
      // row above. Only the first may win, or the second email would silently
      // cancel the code in the first.
      setWhere: row
        ? eq(emailVerificationCodes.sentAt, row.sentAt)
        : lte(emailVerificationCodes.sentAt, new Date(t - EMAIL_CODE_RESEND_GAP_MS)),
    })
    .returning({ userId: emailVerificationCodes.userId });
  if (!saved) return { status: 'wait', resendInSec: EMAIL_CODE_RESEND_GAP_MS / 1000 };
  return { status: 'issued', code, resendInSec: EMAIL_CODE_RESEND_GAP_MS / 1000 };
}

/** Is there a code the user could still type in? Null when there is none. */
export async function liveEmailCode(
  db: Db,
  userId: string,
  now = new Date(),
): Promise<{ resendInSec: number } | null> {
  const [row] = await db
    .select({ sentAt: emailVerificationCodes.sentAt })
    .from(emailVerificationCodes)
    .where(
      and(
        eq(emailVerificationCodes.userId, userId),
        gt(emailVerificationCodes.expiresAt, now),
        lt(emailVerificationCodes.attempts, EMAIL_CODE_MAX_TRIES),
      ),
    )
    .limit(1);
  if (!row) return null;
  return {
    resendInSec: secondsUntil(row.sentAt.getTime() + EMAIL_CODE_RESEND_GAP_MS, now.getTime()),
  };
}

export type CheckResult =
  | { status: 'ok' }
  | { status: 'wrong'; triesLeft: number }
  /** Too old, too many tries, or never sent — the user needs a new code. */
  | { status: 'expired' };

/**
 * Check a typed code. The try is spent BEFORE the comparison, in one UPDATE, so
 * a burst of parallel guesses cannot get more than the allowed number.
 * A correct code is deleted, so it works once.
 */
export async function checkEmailCode(
  db: Db,
  userId: string,
  code: string,
  now = new Date(),
): Promise<CheckResult> {
  const [row] = await db
    .update(emailVerificationCodes)
    .set({ attempts: sql`${emailVerificationCodes.attempts} + 1` })
    .where(
      and(
        eq(emailVerificationCodes.userId, userId),
        gt(emailVerificationCodes.expiresAt, now),
        lt(emailVerificationCodes.attempts, EMAIL_CODE_MAX_TRIES),
      ),
    )
    .returning({
      codeHash: emailVerificationCodes.codeHash,
      attempts: emailVerificationCodes.attempts,
    });
  if (!row) return { status: 'expired' };

  const matches = timingSafeEqual(
    Buffer.from(hashCode(code, userId), 'hex'),
    Buffer.from(row.codeHash, 'hex'),
  );
  if (!matches) {
    const triesLeft = EMAIL_CODE_MAX_TRIES - row.attempts;
    return triesLeft > 0 ? { status: 'wrong', triesLeft } : { status: 'expired' };
  }
  await db.delete(emailVerificationCodes).where(eq(emailVerificationCodes.userId, userId));
  return { status: 'ok' };
}

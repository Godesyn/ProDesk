/**
 * "Too many attempts" for the password form: 5 failed tries in 15 minutes pauses
 * sign-in for that account from that address, and tells the owner.
 *
 * This is a courtesy layer, not the security boundary. The browser signs in
 * against Supabase directly, so a script can skip this counter — what stops a
 * script is Supabase's own rate limit on the token endpoint. Counting here gives
 * a real person a clear message and gives the account owner a heads-up.
 */
import { createHash } from 'node:crypto';
import { redis } from '../../jobs/queues.js';
import { DAY, MINUTE, consumeRateLimit } from '../../lib/rate-limit.js';

export const SIGN_IN_MAX_FAILURES = 5;
export const SIGN_IN_LOCK_MS = 15 * MINUTE;

const emailKey = (email: string) =>
  createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32);

/**
 * Record one failed password sign-in. Returns when sign-in may be tried again,
 * or null while there are tries left. Redis being down never locks anyone out.
 */
export async function recordFailedSignIn(
  email: string,
  ip: string | null,
): Promise<{ lockedUntil: Date | null }> {
  const key = `signin:fail:${emailKey(email)}:${ip ?? 'unknown'}`;
  // `limit` is one short of the cap: the 5th failure is the one that locks.
  const ok = await consumeRateLimit(key, SIGN_IN_MAX_FAILURES - 1, SIGN_IN_LOCK_MS, {
    failOpen: true,
  });
  if (ok) return { lockedUntil: null };
  const left = await redis.pttl(key).catch(() => SIGN_IN_LOCK_MS);
  return { lockedUntil: new Date(Date.now() + (left > 0 ? left : SIGN_IN_LOCK_MS)) };
}

/** At most one "someone tried to sign in" email per account per day. */
export function mayNotifyOwner(email: string): Promise<boolean> {
  return consumeRateLimit(`signin:notice:${emailKey(email)}`, 1, DAY);
}

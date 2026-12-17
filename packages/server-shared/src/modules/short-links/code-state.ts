/**
 * Where a code is in its life. Pure, so the screens, the redirector and the jobs
 * all say the same thing.
 *
 *   draft  — never live. Free, and kept for as long as the brand likes.
 *   live   — redirecting, and billed.
 *   parked — was live, switched off. Deleted after PARKING_DAYS.
 */
const DAY_MS = 86_400_000;

/** How long a code that has been live may stay off before it is deleted. */
export const PARKING_DAYS = 30;
/** How many days before that the brand is warned. */
export const PARKING_WARNING_DAYS = 5;

export type CodeState = 'draft' | 'live' | 'parked';

interface Code {
  isActive: boolean;
  firstLiveAt: Date | string | null;
}

export function codeState({ isActive, firstLiveAt }: Code): CodeState {
  return isActive ? 'live' : firstLiveAt ? 'parked' : 'draft';
}

type ParkableCode = Code & { disabledAt: Date | string | null; createdAt: Date | string };

/** When a parked code is deleted; null for live codes and drafts, which never are. */
export function deletedOn(code: ParkableCode): Date | null {
  if (codeState(code) !== 'parked') return null;
  return new Date(new Date(code.disabledAt ?? code.createdAt).getTime() + PARKING_DAYS * DAY_MS);
}

export function parkedDaysLeft(code: ParkableCode, now: Date = new Date()): number | null {
  const date = deletedOn(code);
  return date && Math.max(0, Math.ceil((date.getTime() - now.getTime()) / DAY_MS));
}

/** Failed checks in a row before we say a page is down: one can be a blip. */
export const DOWN_AFTER = 2;

/** A live code whose page isn't loading. Scanners get the paused page meanwhile. */
export const isDown = (code: { isActive: boolean; failedChecks: number }): boolean =>
  code.isActive && code.failedChecks >= DOWN_AFTER;

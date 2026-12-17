/** Pure; shared with the screens. A brand that hasn't chosen a zone gets this one. */
export const DEFAULT_TIME_ZONE = 'Australia/Sydney';

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-AU', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day (YYYY-MM-DD) it is in `timeZone` at `at`. */
export function dayIn(timeZone: string, at: Date): string {
  // en-CA is the locale whose short date already reads YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at);
}

/** The `count` calendar days ending today in `timeZone`, oldest first. */
export function lastDays(timeZone: string, count: number, now: Date): string[] {
  // Counting back from the day itself, not from `now`, keeps days that are 23 or
  // 25 hours long (clock changes) from being skipped or doubled.
  const today = Date.parse(`${dayIn(timeZone, now)}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    new Date(today - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

/** What the clock on the wall reads in `timeZone` at `at`: "2026-12-01T09:00". */
export function wallClock(timeZone: string, at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}

/** The moment the clock on the wall in `timeZone` reads `wall` ("2026-12-01T09:00"). */
export function fromWallClock(timeZone: string, wall: string): Date {
  const asUtc = Date.parse(`${wall}:00Z`);
  // Read the zone's offset near that moment, then again at the answer: the first
  // read can land on the wrong side of a clock change.
  let at = asUtc;
  for (let i = 0; i < 2; i++) at = asUtc - (Date.parse(`${wallClock(timeZone, new Date(at))}:00Z`) - at);
  return new Date(at);
}

/** Midnight at the start of `day` (YYYY-MM-DD) in `timeZone`. */
export const startOfDay = (timeZone: string, day: string): Date => fromWallClock(timeZone, `${day}T00:00`);

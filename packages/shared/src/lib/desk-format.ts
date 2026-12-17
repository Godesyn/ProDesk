/** How the ProDesk apps write addresses, dates and amounts. */
import { dayIn, lastDays, wallClock } from '@server/modules/desk/time-zone';

/** An address as people say it: no "https://", no "www.", no slash at the end. */
export const bareUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** "1 Dec", with the year when it isn't this one. */
export function dayMonth(at: Date | string, timeZone: string): string {
  const date = new Date(at);
  const year = (d: Date) => wallClock(timeZone, d).slice(0, 4);
  return date.toLocaleDateString('en-AU', {
    timeZone,
    day: 'numeric',
    month: 'short',
    ...(year(date) !== year(new Date()) && { year: 'numeric' }),
  });
}

/** "31 Dec, 9:00", and just "31 Dec" at midnight. */
export function dayTime(at: Date | string, timeZone: string): string {
  const clock = wallClock(timeZone, new Date(at)).slice(11);
  return clock === '00:00' ? dayMonth(at, timeZone) : `${dayMonth(at, timeZone)}, ${clock.replace(/^0/, '')}`;
}

/** "Today, 14:05", "Yesterday", or the date. */
export function ago(at: Date, timeZone: string, now = new Date()): string {
  const [yesterday, today] = lastDays(timeZone, 2, now);
  const day = dayIn(timeZone, at);
  if (day === today) return `Today, ${wallClock(timeZone, at).slice(11).replace(/^0/, '')}`;
  return day === yesterday ? 'Yesterday' : dayMonth(at, timeZone);
}

/** "▲ 18%" against the stretch before; null when there was nothing to compare with. */
export function change(now: number, before: number): { text: string; up: boolean } | null {
  if (!before || now === before) return null;
  const up = now > before;
  return { text: `${up ? '▲' : '▼'} ${Math.round((Math.abs(now - before) / before) * 100)}%`, up };
}

export const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '0%');

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-AU')} ${n === 1 ? one : many}`;

/** "harbourcafe.com/menu" as a full address; null when it isn't a website. */
export function toAddress(raw: string): string | null {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    // "mailto:me@shop.com" would otherwise read as the site shop.com with a login.
    const isSite = /^[^.].*\.[^.]{2,}$/.test(url.hostname) && !url.username && !text.includes(':///');
    return isSite ? url.toString() : null;
  } catch {
    return null;
  }
}

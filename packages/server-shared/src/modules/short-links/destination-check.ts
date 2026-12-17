/** Does the page a code opens actually load? */
import { BOT_USER_AGENT, vetUrl } from '../../lib/safe-url.js';

export type DestinationCheck =
  | { state: 'ok' }
  /** No answer in time. It may be fine, so it never stops anyone. */
  | { state: 'slow' }
  /** `reason` completes "We couldn't open this page (…)". */
  | { state: 'broken'; reason: string };

const MAX_REDIRECTS = 5;

/**
 * What a status means for someone scanning the code. Only "there is nothing here"
 * and "the site is failing" count as broken: a 401, 403 or 429 is usually a site
 * turning away robots, and it opens fine on a phone. LinkedIn does that with 999.
 */
export function reasonFor(status: number, statusText: string): string | null {
  if (status === 404 || status === 410 || (status >= 500 && status < 600)) {
    const words = statusText || { 404: 'Not Found', 410: 'Gone', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout' }[status];
    return [status, words].filter(Boolean).join(' ');
  }
  return null;
}

export async function checkDestination(address: string, timeoutMs = 5_000): Promise<DestinationCheck> {
  const signal = AbortSignal.timeout(timeoutMs);
  let current = address;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const vetted = await vetUrl(current);
      if (!vetted.url) {
        return {
          state: 'broken',
          reason:
            vetted.refused === 'unknown-host'
              ? 'there is no website at that address'
              : vetted.refused === 'private'
                ? 'that address isn’t on the public internet'
                : 'that isn’t a web address',
        };
      }
      // GET, not HEAD: plenty of sites answer HEAD with an error. Only the status
      // is wanted, so the body is dropped unread.
      const response = await fetch(vetted.url, {
        redirect: 'manual',
        signal,
        headers: { 'user-agent': BOT_USER_AGENT, accept: 'text/html,*/*' },
      });
      void response.body?.cancel().catch(() => {});
      const next = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
      if (!next) {
        const reason = reasonFor(response.status, response.statusText);
        return reason ? { state: 'broken', reason } : { state: 'ok' };
      }
      current = new URL(next, vetted.url).toString();
    }
    return { state: 'broken', reason: 'it keeps redirecting' };
  } catch {
    return signal.aborted ? { state: 'slow' } : { state: 'broken', reason: 'the website isn’t responding' };
  }
}

/** How many single-letter edits apart two strings are. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length]!;
}

/**
 * The address they probably meant: one of `known` (pages this brand's codes
 * already open) on the same site and a typo or two away.
 */
export function didYouMean(address: string, known: readonly string[]): string | null {
  const wanted = new URL(address);
  let best: { url: string; away: number } | null = null;
  for (const url of known) {
    const candidate = new URL(url);
    if (candidate.host !== wanted.host || candidate.pathname === wanted.pathname) continue;
    const away = distance(candidate.pathname, wanted.pathname);
    if (away <= 3 && away < wanted.pathname.length / 2 && (!best || away < best.away)) best = { url, away };
  }
  return best?.url ?? null;
}

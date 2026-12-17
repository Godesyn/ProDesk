/** Checking, every few minutes, that the page behind each live code still loads. */
import { and, count, eq, gte, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { linkEvents, shortLinks } from '../../db/schema.js';
import { addRecord } from '../desk/records.js';
import { destinationDownEmail } from '../email/addey-emails.js';
import { linkLabel, linkPath, shortDestination, type Link } from './activation.js';
import { sendAddeyEmail } from './alerts.js';
import { resolveCampaignDestination } from './campaign-schedule.js';
import { DOWN_AFTER } from './code-state.js';
import { checkDestination, type DestinationCheck } from './destination-check.js';
import { windowsByLink } from './queries.js';

const AT_ONCE = 10;
/** Longer than when someone is waiting for the answer. */
const TIMEOUT_MS = 10_000;

async function announceDown(db: DB, link: Link, url: string): Promise<void> {
  const since = link.failingSince!;
  const added = await addRecord(db, {
    brandId: link.brandId,
    app: 'addey',
    kind: 'destination_down',
    title: `${linkLabel(link)} points to a page that isn’t loading (${shortDestination(url)})`,
    path: linkPath(link),
    needsAttention: true,
    dedupeKey: `down:${link.id}:${since.toISOString()}`,
  });
  if (!added) return;
  const [recent] = await db
    .select({ n: count() })
    .from(linkEvents)
    .where(and(eq(linkEvents.linkId, link.id), eq(linkEvents.isBot, false), gte(linkEvents.occurredAt, new Date(Date.now() - 3_600_000))));
  await sendAddeyEmail(db, link.brandId, 'emailDestinationDown', (brand) =>
    destinationDownEmail(brand, link, { url, reason: link.failure!, since, clicksLastHour: recent!.n }),
  );
}

export async function checkLiveDestinations(
  db: DB,
  check: (url: string, timeoutMs: number) => Promise<DestinationCheck> = checkDestination,
): Promise<{ checked: number; down: number }> {
  const links = await db.select().from(shortLinks).where(eq(shortLinks.isActive, true));
  const windows = await windowsByLink(db, links.filter((l) => l.kind === 'campaign').map((l) => l.id));
  const now = new Date();

  // Ten table codes often open the same menu: ask for each page once.
  const byUrl = new Map<string, Link[]>();
  for (const link of links) {
    const target = resolveCampaignDestination(link, windows.get(link.id) ?? [], now);
    if (target?.type === 'redirect') byUrl.set(target.url, [...(byUrl.get(target.url) ?? []), link]);
  }

  let down = 0;
  const queue = [...byUrl];
  const worker = async () => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [url, codes] = next;
      const result = await check(url, TIMEOUT_MS);
      for (const code of codes) {
        if (result.state === 'ok') {
          if (code.failedChecks > 0) {
            await db.update(shortLinks).set({ failedChecks: 0, failingSince: null, failure: null }).where(eq(shortLinks.id, code.id));
          }
          continue;
        }
        const [row] = await db
          .update(shortLinks)
          .set({
            failedChecks: sql`${shortLinks.failedChecks} + 1`,
            failingSince: sql`coalesce(${shortLinks.failingSince}, now())`,
            failure: result.state === 'slow' ? 'no answer' : result.reason,
          })
          .where(eq(shortLinks.id, code.id))
          .returning();
        if (!row || row.failedChecks < DOWN_AFTER) continue;
        down++;
        await announceDown(db, row, url);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return { checked: byUrl.size, down };
}

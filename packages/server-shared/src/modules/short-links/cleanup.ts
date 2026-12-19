/**
 * Freeing the addresses of codes nobody uses any more.
 *
 * A code that has been live and is then switched off is "parked": after 30 days
 * off it is deleted. A code that was NEVER live is a draft and is kept for as long
 * as the brand wants it. See code-state.ts.
 */
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { shortLinks } from '../../db/schema.js';
import { addRecord } from '../desk/records.js';
import { sendAddeyEmail } from './alerts.js';
import { parkedEmail } from '../email/addey-emails.js';
import { deleteLink, linkLabel, linkPath } from './activation.js';
import { PARKING_DAYS, PARKING_WARNING_DAYS, deletedOn } from './code-state.js';

const DAY_MS = 86_400_000;

/** Codes that have been off for `days` or longer. */
const parkedFor = (days: number) =>
  and(
    eq(shortLinks.isActive, false),
    isNotNull(shortLinks.firstLiveAt),
    // `disabled_at` is null on rows older than that column. The driver takes a Date
    // only next to a plain column, so beside coalesce() it goes as text.
    sql`coalesce(${shortLinks.disabledAt}, ${shortLinks.createdAt}) <= ${new Date(Date.now() - days * DAY_MS).toISOString()}::timestamp`,
  );

/** Deletes codes parked for 30 days or more. */
export async function purgeExpiredDisabledLinks(db: DB): Promise<{ deletedCount: number }> {
  const expired = await db.select().from(shortLinks).where(parkedFor(PARKING_DAYS));
  for (const link of expired) await deleteLink(db, link, null, 'was deleted after 30 days off');
  if (expired.length > 0) {
    console.log(`[short-links-cleanup] Purged ${expired.length} expired parked short links:`, expired.map((r) => r.slug).join(', '));
  }
  return { deletedCount: expired.length };
}

/** Puts codes about to be deleted under Notifications and emails, once per time parked. */
export async function warnBeforePurge(db: DB): Promise<{ warned: number }> {
  const links = await db.select().from(shortLinks).where(parkedFor(PARKING_DAYS - PARKING_WARNING_DAYS));
  let warned = 0;
  for (const link of links) {
    const since = (link.disabledAt ?? link.createdAt).toISOString();
    const added = await addRecord(db, {
      brandId: link.brandId,
      app: 'addey',
      kind: 'code_parked',
      title: `${linkLabel(link)} will be deleted within ${PARKING_WARNING_DAYS} days. Switch it on to keep it`,
      path: linkPath(link),
      needsAttention: true,
      dedupeKey: `parked:${link.id}:${since}`,
    });
    if (!added) continue;
    warned++;
    // Losing a printed code can't be undone, so this one has no off switch.
    await sendAddeyEmail(db, link.brandId, null, (brand) => parkedEmail(brand, link, deletedOn(link)!));
  }
  return { warned };
}

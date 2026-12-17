/**
 * The "Records" feed: one line per thing that happened in a brand. Anything that
 * needs a person is also listed under Notifications.
 */
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { deskRecordReads, deskRecords } from '../../db/schema.js';
import type { DeskApp } from './apps.js';
import { appRole, isBrandAdmin, type BrandAccess } from './roles.js';

export type DeskRecordApp = DeskApp | 'strategist' | 'team' | 'billing';

export interface NewRecord {
  brandId: string;
  app: DeskRecordApp;
  kind: string;
  /** The whole line as shown: "Winter menu poster passed 1,000 clicks". */
  title: string;
  needsAttention?: boolean;
  path?: string | null;
  /** Who did it. It is never "new" to them. */
  actorUserId?: string | null;
  /** Writing the same key twice for a brand keeps the first. */
  dedupeKey?: string;
}

/**
 * Write one record. Never throws: the feed is a side effect, and a code that went
 * live must not be reported as failed because its line in the feed did. Returns
 * whether a new line was written, so a caller can send its email exactly once.
 */
export async function addRecord(db: DB, record: NewRecord): Promise<boolean> {
  try {
    const rows = await db
      .insert(deskRecords)
      .values(record)
      .onConflictDoNothing()
      .returning({ id: deskRecords.id });
    return rows.length > 0;
  } catch (err) {
    console.error('[desk] record not written', record.kind, err);
    return false;
  }
}

/** The parts of the feed this person may see. */
export function visibleRecordApps(access: BrandAccess): DeskRecordApp[] {
  return [
    ...(['addey', 'sigkitt'] as const).filter((app) => appRole(app, access)),
    'strategist' as const,
    'team' as const,
    ...(isBrandAdmin(access) ? (['billing'] as const) : []),
  ];
}

interface Reader {
  brandId: string;
  userId: string;
  access: BrandAccess;
}

const visibleTo = ({ brandId, access }: Reader) =>
  and(eq(deskRecords.brandId, brandId), inArray(deskRecords.app, visibleRecordApps(access)));

const readBy = ({ userId }: Reader) =>
  and(eq(deskRecordReads.brandId, deskRecords.brandId), eq(deskRecordReads.userId, userId));

/** New to this person: after their last "Mark all read", and not their own doing. */
const isUnread = ({ userId }: Reader) => sql<boolean>`(
  ${deskRecords.actorUserId} is distinct from ${userId}::uuid
  and (${deskRecordReads.readAt} is null or ${deskRecords.createdAt} > ${deskRecordReads.readAt})
)`;

/** How many lines are new to this person, in all and among those needing attention. */
export async function countUnread(db: DB, reader: Reader): Promise<{ unread: number; attention: number }> {
  const [row] = await db
    .select({
      unread: count(),
      attention: sql<number>`count(*) filter (where ${deskRecords.needsAttention})`,
    })
    .from(deskRecords)
    .leftJoin(deskRecordReads, readBy(reader))
    .where(and(visibleTo(reader), isUnread(reader)));
  return { unread: Number(row?.unread ?? 0), attention: Number(row?.attention ?? 0) };
}

export async function listRecords(
  db: DB,
  reader: Reader,
  opts: { limit: number; offset: number; attentionOnly: boolean },
) {
  const rows = await db
    .select({
      id: deskRecords.id,
      app: deskRecords.app,
      kind: deskRecords.kind,
      title: deskRecords.title,
      path: deskRecords.path,
      needsAttention: deskRecords.needsAttention,
      createdAt: deskRecords.createdAt,
      unread: isUnread(reader),
    })
    .from(deskRecords)
    .leftJoin(deskRecordReads, readBy(reader))
    .where(and(visibleTo(reader), ...(opts.attentionOnly ? [eq(deskRecords.needsAttention, true)] : [])))
    .orderBy(desc(deskRecords.createdAt), desc(deskRecords.id))
    .limit(opts.limit + 1)
    .offset(opts.offset);
  return { items: rows.slice(0, opts.limit), hasMore: rows.length > opts.limit };
}

export async function markRecordsRead(db: DB, brandId: string, userId: string): Promise<void> {
  await db
    .insert(deskRecordReads)
    .values({ brandId, userId })
    .onConflictDoUpdate({
      target: [deskRecordReads.userId, deskRecordReads.brandId],
      set: { readAt: sql`now()` },
    });
}

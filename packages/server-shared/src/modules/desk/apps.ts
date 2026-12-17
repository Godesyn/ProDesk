import { and, eq, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands } from '../../db/schema.js';

/** The apps a brand can add today. The rest of the family is "Coming soon". */
export const DESK_APPS = ['addey', 'sigkitt'] as const;
export type DeskApp = (typeof DESK_APPS)[number];

/**
 * Move an app into the brand's "Your apps". Free, and safe to call every time the
 * app is used. Returns whether this call is the one that added it.
 */
export async function addDeskApp(db: DB, brandId: string, app: DeskApp): Promise<boolean> {
  const rows = await db
    .update(brands)
    .set({ deskApps: sql`array_append(${brands.deskApps}, ${app})` })
    .where(and(eq(brands.id, brandId), sql`not (${app} = any(${brands.deskApps}))`))
    .returning({ id: brands.id });
  return rows.length > 0;
}

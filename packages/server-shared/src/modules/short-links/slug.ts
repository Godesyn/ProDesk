/**
 * Short-link slug rules — shared by the links router, the campaigns router and the
 * AI tools. Slugs live in ONE global namespace: a campaign and a plain link can
 * never claim the same slug, because the redirector resolves a bare `/:slug` with
 * no idea which kind it is (enforced by short_links_slug_lower_idx).
 */
import { and, gt, inArray, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { retiredSlugs, shortLinks } from '../../db/schema.js';
import { RESERVED_SLUGS, randomSlug, slugFormatIssue, slugify } from './slug-format.js';

export { slugFormatIssue, slugify };

/** A deleted code's slug may still be in print; nobody else gets it this soon. */
const RETIRED_FOR_MS = 90 * 86_400_000;

/**
 * Which of these are spoken for: in use by any code, or recently given up by a
 * brand other than `brandId` (a brand may have its own old address back).
 */
export async function takenSlugs(db: DB, slugs: readonly string[], brandId: string | null): Promise<Set<string>> {
  if (slugs.length === 0) return new Set();
  const wanted = slugs.map((s) => s.toLowerCase());
  const lower = sql<string>`lower(${shortLinks.slug})`;
  const [used, retired] = await Promise.all([
    db.select({ slug: lower }).from(shortLinks).where(inArray(lower, wanted)),
    db
      .select({ slug: retiredSlugs.slug })
      .from(retiredSlugs)
      .where(
        and(
          inArray(retiredSlugs.slug, wanted),
          gt(retiredSlugs.retiredAt, new Date(Date.now() - RETIRED_FOR_MS)),
          ...(brandId ? [sql`${retiredSlugs.brandId} is distinct from ${brandId}::uuid`] : []),
        ),
      ),
  ]);
  return new Set([...used, ...retired].map((r) => r.slug));
}

/** True when the slug can't be claimed by `brandId` because someone has it. */
export async function slugTaken(db: DB, slug: string, brandId: string | null = null): Promise<boolean> {
  return (await takenSlugs(db, [slug], brandId)).size > 0;
}

/** Remember whose code this was, for the people still scanning it. */
export async function retireSlug(db: DB, slug: string, brandId: string): Promise<void> {
  await db
    .insert(retiredSlugs)
    .values({ slug: slug.toLowerCase(), brandId })
    .onConflictDoUpdate({ target: retiredSlugs.slug, set: { brandId, retiredAt: new Date() } });
}

/** Free slugs close to a taken one: "menu" for Harbour Café → menu-hc, harbour-menu, menu-2026. */
export async function suggestSlugs(db: DB, slug: string, brand: { id: string; name: string }): Promise<string[]> {
  const words = slugify(brand.name).split('-').filter(Boolean);
  const year = new Date().getFullYear();
  const ideas = [
    words.length > 1 ? `${slug}-${words.map((w) => w[0]).join('')}` : null,
    words[0] ? `${words[0]}-${slug}` : null,
    `${slug}-${year}`,
    words[0] ? `${slug}-${words[0]}` : null,
    `${slug}-2`,
    `${slug}-3`,
  ].filter((s): s is string => s !== null && slugFormatIssue(s) === null);
  const taken = await takenSlugs(db, ideas, brand.id);
  return [...new Set(ideas)].filter((s) => !taken.has(s)).slice(0, 3);
}

/** `count` random 6-character slugs, none in use and none in `claimed`. */
export async function generateUniqueSlugs(db: DB, count: number, claimed: ReadonlySet<string> = new Set()): Promise<string[]> {
  const found = new Set<string>();
  for (let attempt = 0; attempt < 8 && found.size < count; attempt++) {
    const ideas = Array.from({ length: count - found.size }, randomSlug).filter((s) => !claimed.has(s) && !RESERVED_SLUGS.has(s));
    const taken = await takenSlugs(db, ideas, null);
    for (const slug of ideas) if (!taken.has(slug)) found.add(slug);
  }
  if (found.size < count) throw new Error('Could not generate a unique slug');
  return [...found];
}

export const generateUniqueSlug = async (db: DB): Promise<string> => (await generateUniqueSlugs(db, 1))[0]!;

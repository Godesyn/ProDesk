/** Seats: one person with a signature is one seat, whichever department they're in. */
import { and, count, eq, isNull, sql } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands, featureSubscriptions, signatureMembers, signatureSeatCounts } from '../../db/schema.js';
import { addRecord } from '../desk/records.js';
import { DEFAULT_TIME_ZONE, dayIn } from '../desk/time-zone.js';
import { isBetaUser } from '../feature-subscriptions/entitlements.js';
import { getSignaturesOffer } from './billing.js';
import { getOwnerSignaturesSubscription, syncSignaturesQuantity } from './per-unit.js';
import { sendSteps } from './steps.js';

export interface SeatTerms {
  /** Null = the price hasn't been set up yet. */
  each: number | null;
  currency: string;
  /** Nobody can have a seat until a card is added. */
  needsCard: boolean;
  priceId: string | null;
  nextInvoiceOn: Date | null;
}

/** What one more person costs this owner, and whether they can be added straight away. */
export async function seatTerms(db: DB, ownerId: string): Promise<SeatTerms> {
  const [beta, sub, offer] = await Promise.all([isBetaUser(db, ownerId), getOwnerSignaturesSubscription(db, ownerId), getSignaturesOffer(db)]);
  const [period] = sub
    ? await db.select({ end: featureSubscriptions.currentPeriodEnd }).from(featureSubscriptions).where(eq(featureSubscriptions.id, sub.id))
    : [];
  return {
    each: beta ? 0 : sub ? Number(sub.amount) : (offer?.unitAmount ?? null),
    currency: sub?.currency ?? offer?.currency ?? 'AUD',
    needsCard: !beta && !sub,
    priceId: offer?.priceId ?? null,
    nextInvoiceOn: period?.end ?? null,
  };
}

/** After anyone joins or leaves: note the count for "Seats over time" and put the bill right. */
export async function seatsChanged(db: DB, brandId: string): Promise<void> {
  const [brand] = await db.select({ ownerId: brands.ownerId, timeZone: brands.timeZone }).from(brands).where(eq(brands.id, brandId)).limit(1);
  if (!brand) return;
  const [active] = await db
    .select({ n: count() })
    .from(signatureMembers)
    .where(and(eq(signatureMembers.brandId, brandId), eq(signatureMembers.isActive, true)));
  const day = dayIn(brand.timeZone ?? DEFAULT_TIME_ZONE, new Date());
  await db
    .insert(signatureSeatCounts)
    .values({ brandId, day, seats: active!.n })
    .onConflictDoUpdate({ target: [signatureSeatCounts.brandId, signatureSeatCounts.day], set: { seats: sql`excluded.seats` } });
  await syncSignaturesQuantity(db, brand.ownerId);
}

export const peopleAdded = (names: string[]) =>
  names.length === 1 ? `${names[0]} was added to SigKitt` : `${names.length} people were added to SigKitt`;

const isWaiting = (brandId: string) =>
  and(eq(signatureMembers.brandId, brandId), eq(signatureMembers.isActive, false), isNull(signatureMembers.pausedAt));

/** People who have been added but whose seat needs a card first. */
export const waitingSeats = (db: DB, brandId: string) =>
  db
    .select({ id: signatureMembers.id, fullName: signatureMembers.fullName, email: signatureMembers.email })
    .from(signatureMembers)
    .where(isWaiting(brandId))
    .orderBy(signatureMembers.createdAt);

/**
 * The card has gone through, so everyone who was waiting for it gets their seat and
 * their install steps. Safe to call twice: the second call finds nobody waiting.
 */
export async function activateWaitingSeats(db: DB, brandId: string): Promise<number> {
  const people = await db
    .update(signatureMembers)
    .set({ isActive: true })
    .where(isWaiting(brandId))
    .returning();
  if (!people.length) return 0;
  await seatsChanged(db, brandId);
  await addRecord(db, {
    brandId,
    app: 'sigkitt',
    kind: 'person_added',
    title: peopleAdded(people.map((p) => p.fullName)),
    path: '/team',
  });
  await sendSteps(db, people, 'new', null);
  return people.length;
}

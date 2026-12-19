import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  brands,
  featureSubscriptionPrices,
  featureSubscriptionProducts,
  featureSubscriptionTiers,
  shortLinks,
  users,
} from '../../db/schema.js';
import type { DB } from '../../db/index.js';
import { makeTestDb } from '../../test/db.js';

vi.mock('../stripe/client.js', () => ({ stripe: null }));
vi.mock('../../lib/notify.js', () => ({ enqueueEmail: async () => true }));
const { subscribeToPrice } = await import('./subscribe.js');

/** A test server has no Stripe key, so "Add card & go live" must do it all at once. */
describe('subscribing with no payment key', () => {
  const id = { owner: randomUUID(), rival: randomUUID(), brand: randomUUID(), other: randomUUID(), product: randomUUID(), tier: randomUUID(), price: randomUUID(), link: randomUUID(), theirs: randomUUID() };
  let db: DB;
  let close: () => Promise<void>;
  const isLive = async (linkId: string) => (await db.select().from(shortLinks).where(eq(shortLinks.id, linkId)))[0]!.isActive;

  beforeAll(async () => {
    ({ db, close } = await makeTestDb());
    await db.insert(users).values([
      { id: id.owner, email: 'owner@example.com' },
      { id: id.rival, email: 'rival@example.com' },
    ]);
    await db.insert(brands).values([
      { id: id.brand, ownerId: id.owner, businessName: 'Harbour Café' },
      { id: id.other, ownerId: id.rival, businessName: 'Rival' },
    ]);
    await db.insert(featureSubscriptionProducts).values({
      id: id.product, name: 'URL Shortener', slug: 'url-shortener', featureKey: 'url_shortener', featureKeys: ['url_shortener'], perUnit: true,
    });
    await db.insert(featureSubscriptionTiers).values({ id: id.tier, productId: id.product, name: 'Standard' });
    await db.insert(featureSubscriptionPrices).values({ id: id.price, tierId: id.tier, interval: 'month', amount: '1.00', currency: 'AUD' });
    await db.insert(shortLinks).values([
      { id: id.link, brandId: id.brand, slug: 'menu', nickname: 'Menu', destinationUrl: 'https://example.com', isActive: false },
      { id: id.theirs, brandId: id.other, slug: 'theirs', nickname: 'Theirs', destinationUrl: 'https://example.com', isActive: false },
    ]);
  }, 120_000);
  afterAll(() => close());

  it('switches on the code it was started for, and only one of that brand', async () => {
    const buy = (ownerId: string, pendingEnableLinkId: string) =>
      subscribeToPrice(db, { ownerId, actorUserId: ownerId, brandId: id.brand, priceId: id.price, pendingEnableLinkId });
    expect(await buy(id.rival, id.theirs)).toMatchObject({ status: 'activated_dev' });
    expect(await isLive(id.theirs)).toBe(false);
    expect(await buy(id.owner, id.link)).toMatchObject({ status: 'activated_dev' });
    expect(await isLive(id.link)).toBe(true);
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { makeTestDb } from '../test/db.js';
import type { DB } from '../db/index.js';
import type { Context } from '../trpc/context.js';
import {
  brands,
  deskRecords,
  featureSubscriptionPrices,
  featureSubscriptionProducts,
  featureSubscriptionTiers,
  linkEvents,
  shortLinks,
  staff,
  users,
} from '../db/schema.js';

vi.mock('../modules/stripe/client.js', () => ({ stripe: null }));

const { deskRouter } = await import('./desk.js');
const { shortLinksRouter } = await import('./shortLinks.js');
const { brandsRouter } = await import('./brands.js');
const { switchLinkOn } = await import('../modules/short-links/activation.js');
const { purgeExpiredDisabledLinks, warnBeforePurge } = await import('../modules/short-links/cleanup.js');
const { lastDays } = await import('../modules/desk/time-zone.js');

const id = {
  owner: randomUUID(),
  viewer: randomUUID(),
  stranger: randomUUID(),
  brand: randomUUID(),
  linkPrice: randomUUID(),
  campaignPrice: randomUUID(),
};
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

let db: DB;
let close: () => Promise<void>;
const as = (userId: string) =>
  ({
    db,
    auth: { userId },
    user: { id: userId, email: `${userId}@example.com`, isSuperAdmin: false },
    tenant: null,
    clientOrigin: 'http://localhost:5174',
    ip: '127.0.0.1',
  }) as unknown as Context;
const desk = (userId: string = id.owner) => deskRouter.createCaller(as(userId));
const links = (userId: string = id.owner) => shortLinksRouter.createCaller(as(userId));
const newLink = async (slug: string, values: Partial<typeof shortLinks.$inferInsert> = {}) =>
  (
    await db
      .insert(shortLinks)
      .values({ brandId: id.brand, slug, destinationUrl: 'https://example.com/menu', nickname: slug, isActive: false, ...values })
      .returning()
  )[0]!;

beforeAll(async () => {
  ({ db, close } = await makeTestDb());
  await db.insert(users).values([
    // Beta, so a code can be switched on without a card.
    { id: id.owner, email: 'owner@example.com', isBetaUser: true },
    { id: id.viewer, email: 'viewer@example.com' },
    { id: id.stranger, email: 'stranger@example.com' },
  ]);
  await db.insert(brands).values({ id: id.brand, ownerId: id.owner, businessName: 'Harbour Café' });
  const product = randomUUID();
  await db.insert(featureSubscriptionProducts).values({
    id: product, name: 'URL Shortener', slug: 'url-shortener', featureKey: 'url_shortener', featureKeys: ['url_shortener'], perUnit: true,
  });
  for (const [unitKind, price, amount] of [['link', id.linkPrice, '1.00'], ['campaign', id.campaignPrice, '3.00']] as const) {
    const [tier] = await db.insert(featureSubscriptionTiers).values({ productId: product, name: unitKind, unitKind }).returning();
    await db.insert(featureSubscriptionPrices).values({ id: price, tierId: tier!.id, interval: 'month', amount, currency: 'AUD' });
  }
}, 120_000);
afterAll(() => close());

describe('the ProDesk home', () => {
  it('starts with no apps and three steps', async () => {
    const home = await desk().home({ brandId: id.brand });
    expect(home).toMatchObject({ role: 'Owner', canManage: true, apps: [], addey: null, sigkitt: null, unread: 0 });
    expect(home.setup).toEqual([
      { id: 'brand', done: true },
      { id: 'first-app', done: false },
      { id: 'team', done: false },
    ]);
  });

  it('adds Addey with the first code, and follows it going live', async () => {
    const code = await links().create({
      brandId: id.brand, slug: 'winter-menu', destinationUrl: 'https://example.com/winter', nickname: 'Winter menu',
    });
    let home = await desk().home({ brandId: id.brand });
    expect(home.apps).toEqual([{ app: 'addey', role: 'Admin' }]);
    expect(home.addey).toMatchObject({ totalCodes: 1, liveCodes: 0, everLive: false });

    await links().toggleActive({ id: code!.id, isActive: true });
    home = await desk().home({ brandId: id.brand });
    expect(home.addey).toMatchObject({ liveCodes: 1, everLive: true });
    expect(home.setup.filter((s) => !s.done).map((s) => s.id)).toEqual(['team']);
  });

  it('counts people, not robots, and puts each click on the brand’s own day', async () => {
    const [code] = await db.select().from(shortLinks).where(eq(shortLinks.slug, 'winter-menu'));
    const hit = (daysBack: number, isBot = false) => ({
      linkId: code!.id, brandId: id.brand, occurredAt: daysAgo(daysBack), isBot,
    });
    await db.insert(linkEvents).values([hit(0), hit(0), hit(0, true), hit(3), hit(20), hit(40)]);

    const { addey } = await desk().home({ brandId: id.brand });
    expect(addey).toMatchObject({ clicks7d: 3, clicks30d: 4, clicksPrevious30d: 1 });
    expect(addey!.daily).toHaveLength(30);
    expect(addey!.daily.at(-1)).toEqual({ day: lastDays('Australia/Sydney', 1, new Date())[0], clicks: 2 });
    expect(addey!.topCode).toMatchObject({ slug: 'winter-menu', clicks30d: 4 });
  });

  it('shows a read-only teammate the numbers but not the bill', async () => {
    await db.insert(staff).values({
      email: 'viewer@example.com', type: 'brand', brandId: id.brand, userId: id.viewer, permissions: ['linksViewer'], status: 'active',
    });
    const home = await desk(id.viewer).home({ brandId: id.brand });
    expect(home).toMatchObject({ role: 'Guest', canManage: false, setup: [], apps: [{ app: 'addey', role: 'Viewer' }] });
    expect(home.addey).toMatchObject({ liveCodes: 1, monthly: null });
    await expect(desk(id.viewer).addApp({ brandId: id.brand, app: 'sigkitt' })).rejects.toThrow(/staffManagement/);
  });

  it('lists the owner and the team with their roles, to admins only', async () => {
    const team = await desk().team({ brandId: id.brand });
    expect(team.map((p) => [p.email, p.role, p.addey, p.sigkitt])).toEqual([
      ['owner@example.com', 'Owner', 'Admin', 'Admin'],
      ['viewer@example.com', 'Guest', 'Viewer', null],
    ]);
    await expect(desk(id.viewer).team({ brandId: id.brand })).rejects.toThrow(/staffManagement/);
  });

  it('keeps everyone else out', async () => {
    await expect(desk(id.stranger).home({ brandId: id.brand })).rejects.toThrow('Not a member of this brand');
    await expect(desk(id.stranger).records({ brandId: id.brand })).rejects.toThrow('Not a member of this brand');
    await expect(desk(id.stranger).search({ brandId: id.brand, q: 'menu' })).rejects.toThrow('Not a member of this brand');
    await expect(brandsRouter.createCaller(as(id.stranger)).dashboardStats({ brandId: id.brand })).rejects.toThrow('Not a member of this brand');
  });
});

describe('records', () => {
  it('is news to teammates, not to the person who did it, until they read it', async () => {
    const mine = await desk().records({ brandId: id.brand });
    expect(mine.items.map((r) => [r.title, r.unread])).toEqual([['Winter menu is live', false]]);

    expect((await desk(id.viewer).home({ brandId: id.brand })).unread).toBe(1);
    await desk(id.viewer).markRecordsRead({ brandId: id.brand });
    expect((await desk(id.viewer).home({ brandId: id.brand })).unread).toBe(0);
  });

  it('keeps billing lines from people who may not see billing', async () => {
    await db.insert(deskRecords).values({ brandId: id.brand, app: 'billing', kind: 'invoice', title: 'Your invoice is ready' });
    const titles = async (who: string) => (await desk(who).records({ brandId: id.brand })).items.map((r) => r.title);
    expect(await titles(id.owner)).toContain('Your invoice is ready');
    expect(await titles(id.viewer)).not.toContain('Your invoice is ready');
  });
});

describe('search', () => {
  it('finds codes by name, address or destination, and takes % literally', async () => {
    await newLink('fifty', { nickname: '50% off' });
    const find = async (q: string) => (await desk().search({ brandId: id.brand, q })).codes.map((c) => c.slug);
    expect(await find('WINTER')).toEqual(['winter-menu']);
    expect(await find('example.com/menu')).toEqual(['fifty']);
    expect(await find('%')).toEqual(['fifty']);
  });
});

describe('the price a code is locked at', () => {
  it('locks a campaign at the campaign rate, and keeps the first price', async () => {
    const campaign = await newLink('promo', { kind: 'campaign' });
    const live = await switchLinkOn(db, campaign, null);
    expect(live.billedPriceId).toBe(id.campaignPrice);

    const old = await newLink('old', { billedPriceId: id.campaignPrice });
    expect((await switchLinkOn(db, old, null)).billedPriceId).toBe(id.campaignPrice);
  });
});

describe('freeing addresses after 30 days off', () => {
  it('deletes only codes that have been live, and warns five days before, once', async () => {
    await newLink('draft', { disabledAt: daysAgo(90), createdAt: daysAgo(90) });
    await newLink('gone', { disabledAt: daysAgo(31), firstLiveAt: daysAgo(60) });
    await newLink('soon', { disabledAt: daysAgo(25), firstLiveAt: daysAgo(60) });
    await newLink('fresh', { disabledAt: daysAgo(5), firstLiveAt: daysAgo(60) });

    expect(await purgeExpiredDisabledLinks(db)).toEqual({ deletedCount: 1 });
    expect(await warnBeforePurge(db)).toEqual({ warned: 1 });
    expect(await warnBeforePurge(db)).toEqual({ warned: 0 });

    const slugs = (await db.select({ slug: shortLinks.slug }).from(shortLinks)).map((r) => r.slug);
    expect(slugs).toEqual(expect.arrayContaining(['draft', 'soon', 'fresh']));
    expect(slugs).not.toContain('gone');
    const { items } = await desk().records({ brandId: id.brand, attentionOnly: true });
    expect(items.map((r) => r.title)).toEqual(['soon will be deleted within 5 days. Switch it on to keep it']);
  });

  it('does not restart the 30 days when a code that is off is switched off again', async () => {
    const [fresh] = await db.select().from(shortLinks).where(eq(shortLinks.slug, 'fresh'));
    const again = await links().toggleActive({ id: fresh!.id, isActive: false });
    expect(again.disabledAt).toEqual(fresh!.disabledAt);
  });
});

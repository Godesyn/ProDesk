import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { makeTestDb } from '../test/db.js';
import type { DB } from '../db/index.js';
import type { Context } from '../trpc/context.js';
import {
  brands,
  deskRecords,
  linkDestinationWindows,
  linkEvents,
  retiredSlugs,
  shortLinks,
  staff,
  users,
} from '../db/schema.js';

const sent: { to: string; subject: string; html: string }[] = [];
vi.mock('../modules/stripe/client.js', () => ({ stripe: null }));
vi.mock('../modules/email/mailer.js', () => ({ sendEmail: async (mail: (typeof sent)[number]) => void sent.push(mail) }));

const { shortLinksRouter } = await import('./shortLinks.js');
const { linkCampaignsRouter } = await import('./linkCampaigns.js');
const { addeyRouter } = await import('./addey.js');
const { checkLiveDestinations } = await import('../modules/short-links/health.js');
const { announceCampaignSwitches, announceMilestones, sendWeeklySummaries } = await import('../modules/short-links/announce.js');
const { purgeExpiredDisabledLinks, warnBeforePurge } = await import('../modules/short-links/cleanup.js');

const id = { owner: randomUUID(), editor: randomUUID(), viewer: randomUUID(), rival: randomUUID(), brand: randomUUID(), other: randomUUID() };
const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);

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
const links = (userId = id.owner) => shortLinksRouter.createCaller(as(userId));
const campaigns = (userId = id.owner) => linkCampaignsRouter.createCaller(as(userId));
const addey = (userId = id.owner) => addeyRouter.createCaller(as(userId));

const make = (slug: string, nickname = slug) =>
  links().create({ brandId: id.brand, slug, nickname, destinationUrl: `https://example.com/${slug}` });
const linkRow = async (linkId: string) => (await db.select().from(shortLinks).where(eq(shortLinks.id, linkId)))[0]!;
const recordsOf = (kind: string) =>
  db.select().from(deskRecords).where(and(eq(deskRecords.brandId, id.brand), eq(deskRecords.kind, kind)));
const clicks = (linkId: string, at: Date[], brandId = id.brand) =>
  db.insert(linkEvents).values(at.map((occurredAt) => ({ linkId, brandId, occurredAt })));

beforeAll(async () => {
  ({ db, close } = await makeTestDb());
  await db.insert(users).values([
    // Beta, so a code can be switched on without a card.
    { id: id.owner, email: 'owner@example.com', isBetaUser: true },
    { id: id.editor, email: 'editor@example.com' },
    { id: id.viewer, email: 'viewer@example.com' },
    { id: id.rival, email: 'rival@example.com', isBetaUser: true },
  ]);
  await db.insert(brands).values([
    { id: id.brand, ownerId: id.owner, businessName: 'Harbour Café' },
    { id: id.other, ownerId: id.rival, businessName: 'Rival' },
  ]);
  await db.insert(staff).values([
    { type: 'brand', brandId: id.brand, userId: id.editor, email: 'editor@example.com', status: 'active', permissions: ['links'] },
    { type: 'brand', brandId: id.brand, userId: id.viewer, email: 'viewer@example.com', status: 'active', permissions: ['linksViewer'] },
  ]);
}, 120_000);
afterAll(() => close());
beforeEach(() => void (sent.length = 0));

describe('a code’s short link', () => {
  it('can change while it is a draft, and never once it has been live', async () => {
    const link = await make('spring');
    await links().update({ id: link.id, slug: 'spring-flyer' });
    await links().toggleActive({ id: link.id, isActive: true });
    await links().toggleActive({ id: link.id, isActive: false });
    await expect(links().update({ id: link.id, slug: 'spring-2' })).rejects.toThrow(/can’t change/);
  });

  it('stays out of other brands’ reach after it is deleted, but not its own', async () => {
    const link = await make('window');
    await links().toggleActive({ id: link.id, isActive: true });
    await links().remove({ id: link.id });
    expect(await db.select().from(retiredSlugs).where(eq(retiredSlugs.slug, 'window'))).toMatchObject([{ brandId: id.brand }]);

    const rival = { brandId: id.other, slug: 'window', nickname: 'x', destinationUrl: 'https://rival.example.com' };
    await expect(links(id.rival).create(rival)).rejects.toThrow('already in use');
    expect((await links().checkSlug({ slug: 'window', brandId: id.brand })).available).toBe(true);
    await db.update(retiredSlugs).set({ retiredAt: inDays(-91) });
    await links(id.rival).create(rival);
  });

  it('frees a draft’s address at once: nobody can have printed it', async () => {
    const link = await make('never-live');
    await links().remove({ id: link.id });
    expect((await links(id.rival).checkSlug({ slug: 'never-live', brandId: id.other })).available).toBe(true);
  });

  it('comes with ideas when it is taken', async () => {
    await make('menu');
    const answer = await links().checkSlug({ slug: 'menu', brandId: id.brand });
    expect(answer).toMatchObject({ available: false, reason: 'Already taken' });
    expect(answer.suggestions).toEqual(['menu-hc', 'harbour-menu', `menu-${new Date().getFullYear()}`]);
  });
});

describe('where a code goes', () => {
  it('keeps every page it has opened, newest first', async () => {
    const link = await make('history');
    await links(id.editor).update({ id: link.id, destinationUrl: 'https://example.com/new' });
    await links(id.editor).update({ id: link.id, nickname: 'Same page' });
    const { history } = await links(id.viewer).byId({ id: link.id });
    expect(history.map((h) => h.url)).toEqual(['https://example.com/new', 'https://example.com/history']);
  });

  it('is called down after two failed checks in a row, told once, and cleared by a good one', async () => {
    const link = await make('down-test', 'Flyer');
    await links().toggleActive({ id: link.id, isActive: true });
    const broken = (url: string) =>
      Promise.resolve(url.endsWith('/down-test') ? ({ state: 'broken', reason: '404 Not Found' } as const) : ({ state: 'ok' } as const));

    await checkLiveDestinations(db, broken);
    expect(await recordsOf('destination_down')).toHaveLength(0);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    sent.length = 0; // "Flyer is live"

    await checkLiveDestinations(db, broken);
    await checkLiveDestinations(db, broken);
    expect(await recordsOf('destination_down')).toMatchObject([{ needsAttention: true }]);
    expect(sent.map((m) => [m.to, m.subject])).toEqual([['owner@example.com', 'Flyer points to a broken page']]);
    expect(sent[0]!.html).toContain('404 Not Found');

    await checkLiveDestinations(db, async () => ({ state: 'ok' }));
    expect(await linkRow(link.id)).toMatchObject({ failedChecks: 0, failingSince: null, failure: null });
  });

  it('forgets a failure when the code is pointed somewhere else', async () => {
    const link = await make('moved');
    await db.update(shortLinks).set({ failedChecks: 3, failingSince: new Date(), failure: '404' }).where(eq(shortLinks.id, link.id));
    await links().update({ id: link.id, destinationUrl: 'https://example.com/works' });
    expect((await linkRow(link.id)).failedChecks).toBe(0);
  });
});

describe('bulk create', () => {
  it('makes the good rows, in order, and says what is wrong with the rest', async () => {
    const result = await links().bulkCreate({
      brandId: id.brand,
      qrConfig: { dotStyle: 'dots' },
      items: [
        { nickname: 'Table 1', destinationUrl: 'https://example.com/t' },
        { nickname: 'Table 2', destinationUrl: 'https://example.com/t', slug: 'table-2' },
        { nickname: 'Table 1', destinationUrl: 'https://example.com/t' },
        { nickname: 'Bad', destinationUrl: 'example' },
        { nickname: 'Clash', destinationUrl: 'https://example.com/c', slug: 'table-2' },
        { nickname: 'Script', destinationUrl: 'javascript:alert(1)' },
        { nickname: 'Taken', destinationUrl: 'https://example.com/c', slug: 'menu' },
      ],
    });
    expect(result.created.map((c) => c.nickname)).toEqual(['Table 1', 'Table 2']);
    expect(result.created[1]).toMatchObject({ slug: 'table-2', isActive: false, qrConfig: { dotStyle: 'dots' } });
    expect(result.errors.map((e) => [e.row, e.error])).toEqual([
      [2, 'Duplicate'],
      [3, 'Invalid URL'],
      [4, 'Short link taken'],
      [5, 'Invalid URL'],
      [6, 'Short link taken'],
    ]);
    const { switchedOn } = await links().switchOnMany({ brandId: id.brand, ids: result.created.map((c) => c.id) });
    expect(switchedOn).toBe(2);
    expect((await recordsOf('code_live')).map((r) => r.title)).toContain('2 codes are live');
  });

  it('can’t switch on another brand’s codes', async () => {
    const link = await make('not-yours');
    const { switchedOn } = await links(id.rival).switchOnMany({ brandId: id.other, ids: [link.id] });
    expect(switchedOn).toBe(0);
    expect((await linkRow(link.id)).isActive).toBe(false);
  });
});

describe('a campaign’s schedule', () => {
  const summer = { label: 'Summer', destinationUrl: 'https://example.com/summer', startsAt: inDays(-5), endsAt: inDays(5) };
  const autumn = { label: 'Autumn', destinationUrl: 'https://example.com/autumn', startsAt: inDays(5), endsAt: inDays(20) };
  const fallbackUrl = 'https://example.com/home';

  it('refuses two windows at once, and takes back-to-back ones', async () => {
    const base = { brandId: id.brand, nickname: 'Poster', fallbackUrl };
    await expect(
      campaigns().create({ ...base, windows: [summer, { ...autumn, startsAt: inDays(4) }] }),
    ).rejects.toThrow('“Autumn” starts before “Summer” ends');
    const made = await campaigns().create({ ...base, slug: 'poster', windows: [summer, autumn] });
    await expect(campaigns().addWindow({ campaignId: made.id, ...autumn, label: 'Sale' })).rejects.toThrow(/one page at a time/);
  });

  it('lets only the end of the window showing now move once the campaign is live', async () => {
    const [poster] = await db.select().from(shortLinks).where(eq(shortLinks.slug, 'poster'));
    await links().toggleActive({ id: poster!.id, isActive: true });
    const { windows } = await campaigns().byId({ id: poster!.id });
    const [now, next] = windows.map(({ id: windowId, label, destinationUrl, startsAt, endsAt }) => ({ id: windowId, label, destinationUrl, startsAt, endsAt }));
    const save = (list: object[]) => campaigns().saveSchedule({ id: poster!.id, fallbackUrl, windows: list as never });

    await expect(save([{ ...now, destinationUrl: 'https://example.com/other' }, next])).rejects.toThrow(/only its end date/);
    await expect(save([{ ...now, startsAt: inDays(-6) }, next])).rejects.toThrow(/only its end date/);
    await expect(save([{ ...now, endsAt: inDays(-1) }, next])).rejects.toThrow(/already be over/);
    await expect(save([{ ...now, id: randomUUID() }])).rejects.toThrow(/removed by someone else/);

    await save([{ ...now, endsAt: inDays(3) }, { label: 'New', destinationUrl: 'https://example.com/new', startsAt: inDays(3), endsAt: inDays(4) }]);
    const after = await campaigns().byId({ id: poster!.id });
    expect(after.windows.map((w) => w.label)).toEqual(['Summer', 'New']);
    expect(after.activeWindowId).toBe(now!.id);
  });

  it('counts the clicks in each window', async () => {
    const [poster] = await db.select().from(shortLinks).where(eq(shortLinks.slug, 'poster'));
    await clicks(poster!.id, [inDays(-6), inDays(-4), inDays(-1)]);
    const { windows } = await campaigns().byId({ id: poster!.id });
    expect(windows.map((w) => [w.label, w.clicks])).toEqual([['Summer', 2], ['New', 0]]);
  });

  it('tells the brand once when the page changes, and not for a window it was launched into', async () => {
    const made = await campaigns().create({
      brandId: id.brand, slug: 'switcher', nickname: 'Door', fallbackUrl,
      windows: [
        { ...summer, startsAt: new Date(Date.now() - 60_000), endsAt: inDays(1) },
        { ...autumn, startsAt: inDays(1), endsAt: inDays(2) },
      ],
    });
    await links().toggleActive({ id: made.id, isActive: true });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    sent.length = 0;
    expect(await announceCampaignSwitches(db)).toBe(0);

    const later = new Date(inDays(1).getTime() + 10 * 60_000);
    expect(await announceCampaignSwitches(db, later)).toBe(1);
    expect(await announceCampaignSwitches(db, later)).toBe(0);
    expect(sent.map((m) => m.subject)).toEqual(['Autumn is now live']);

    await announceCampaignSwitches(db, new Date(inDays(2).getTime() + 10 * 60_000));
    expect((await recordsOf('campaign_switched')).map((r) => r.title)).toEqual(['Door now shows Autumn', 'Door now shows its fallback page']);
    await db.delete(linkDestinationWindows).where(eq(linkDestinationWindows.linkId, made.id));
  });
});

describe('news about a code', () => {
  it('marks 100, 1,000 and 10,000 clicks, once each', async () => {
    const link = await make('popular', 'Menu');
    const reach = (n: number) => db.update(shortLinks).set({ clickCount: n }).where(eq(shortLinks.id, link.id));
    await reach(99);
    expect(await announceMilestones(db)).toBe(0);
    await reach(130);
    expect(await announceMilestones(db)).toBe(1);
    expect(await announceMilestones(db)).toBe(0);
    await reach(12_000);
    expect(await announceMilestones(db)).toBe(1);
    expect((await recordsOf('milestone')).map((r) => r.title)).toEqual(['Menu passed 100 clicks', 'Menu passed 10,000 clicks']);
  });

  it('sums up last week on Monday morning, brand time', async () => {
    const link = await make('weekly');
    await links().toggleActive({ id: link.id, isActive: true });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    sent.length = 0;
    // Monday 7 December 2026, 9:05 in Sydney.
    const monday = new Date('2026-12-06T22:05:00Z');
    await clicks(link.id, [
      new Date('2026-11-29T12:59:00Z'), // Sunday 23:59, the week before
      new Date('2026-11-29T13:01:00Z'), // Monday 00:01
      new Date('2026-12-06T12:59:00Z'), // Sunday 23:59
      new Date('2026-12-06T13:01:00Z'), // today
    ]);
    const mine = () => sent.filter((m) => m.to === 'owner@example.com');
    expect(await sendWeeklySummaries(db, new Date('2026-12-06T21:55:00Z'))).toBe(0);
    await sendWeeklySummaries(db, monday);
    await sendWeeklySummaries(db, new Date(monday.getTime() + 300_000));
    expect(mine().map((m) => m.subject)).toEqual(['2 clicks last week']);
  });

  it('goes to editors too when the brand asks, and to nobody when it is off', async () => {
    const link = await make('quiet');
    await addey().saveSettings({ brandId: id.brand, emailEditors: true });
    await db.update(shortLinks).set({ clickCount: 100 }).where(eq(shortLinks.id, link.id));
    await announceMilestones(db);
    expect(sent.map((m) => m.to).sort()).toEqual(['editor@example.com', 'owner@example.com']);

    sent.length = 0;
    await addey(id.editor).saveSettings({ brandId: id.brand, emailMilestones: false });
    await db.update(shortLinks).set({ clickCount: 1000 }).where(eq(shortLinks.id, link.id));
    expect(await announceMilestones(db)).toBe(1);
    expect(sent).toEqual([]);
    expect(await addey(id.viewer).settings({ brandId: id.brand })).toMatchObject({ emailEditors: true, emailMilestones: false, editors: 1 });
    await expect(addey(id.viewer).saveSettings({ brandId: id.brand, emailEditors: false })).rejects.toThrow();
    await addey().saveSettings({ brandId: id.brand, emailEditors: false });
  });
});

describe('a switched-off code', () => {
  it('is warned about five days before it goes, then deleted and its address kept', async () => {
    const link = await make('parked');
    await db.update(shortLinks).set({ firstLiveAt: inDays(-60), disabledAt: inDays(-26) }).where(eq(shortLinks.id, link.id));
    expect(await warnBeforePurge(db)).toEqual({ warned: 1 });
    expect(await warnBeforePurge(db)).toEqual({ warned: 0 });
    expect(sent.map((m) => m.subject)).toEqual([expect.stringMatching(/^parked will be deleted on /)]);
    expect(await purgeExpiredDisabledLinks(db)).toEqual({ deletedCount: 0 });

    await db.update(shortLinks).set({ disabledAt: inDays(-31) }).where(eq(shortLinks.id, link.id));
    expect(await purgeExpiredDisabledLinks(db)).toEqual({ deletedCount: 1 });
    expect((await links(id.rival).checkSlug({ slug: 'parked', brandId: id.other })).available).toBe(false);
  });
});

describe('drafts', () => {
  it('lists unfinished work beside codes that were never switched on', async () => {
    const { id: draft } = await addey(id.editor).saveDraft({ brandId: id.brand, kind: 'campaign', name: 'Xmas', content: { windows: [] } });
    const again = await addey(id.editor).saveDraft({ brandId: id.brand, id: draft, kind: 'campaign', name: 'Christmas', content: { windows: [1] } });
    expect(again.id).toBe(draft);
    const { unfinished, ready } = await addey(id.viewer).drafts({ brandId: id.brand });
    expect(unfinished).toMatchObject([{ id: draft, name: 'Christmas', content: { windows: [1] } }]);
    expect(ready.map((r) => r.slug)).toContain('moved');
    expect(ready.map((r) => r.slug)).not.toContain('spring-flyer');

    await expect(addey(id.viewer).removeDraft({ brandId: id.brand, id: draft })).rejects.toThrow();
    await addey(id.rival).removeDraft({ brandId: id.other, id: draft });
    expect((await addey().drafts({ brandId: id.brand })).unfinished).toHaveLength(1);
    await addey().removeDraft({ brandId: id.brand, id: draft });
    expect((await addey().drafts({ brandId: id.brand })).unfinished).toHaveLength(0);
  });
});

describe('the overview', () => {
  it('counts codes by state and hides money from people who can’t see billing', async () => {
    const mine = await addey().overview({ brandId: id.brand });
    expect(mine.counts.links).toBe(mine.counts.live + mine.counts.drafts + mine.counts.parked);
    expect(mine.counts.liveCampaigns).toBe(2);
    expect(mine.monthly).toEqual({ amount: 0, currency: 'AUD' });
    expect(mine.clicks7d).toBeGreaterThan(0);
    expect((await addey(id.editor).overview({ brandId: id.brand })).monthly).toBeNull();
    await expect(addey(id.rival).overview({ brandId: id.brand })).rejects.toThrow();
  });

  it('filters the list the same way it counts', async () => {
    const { counts } = await addey().overview({ brandId: id.brand });
    const listed = async (state: 'live' | 'draft' | 'parked') =>
      (await links().list({ brandId: id.brand, kind: 'link', state, limit: 100 })).items.length;
    expect([await listed('live'), await listed('draft'), await listed('parked')]).toEqual([counts.live, counts.drafts, counts.parked]);
  });
});

describe('removing Addey', () => {
  it('is the owner’s call, switches everything off and leaves it there to come back to', async () => {
    await expect(addey(id.editor).removeFromBrand({ brandId: id.brand })).rejects.toThrow(/Only the owner/);
    const { switchedOff } = await addey().removeFromBrand({ brandId: id.brand });
    expect(switchedOff).toBeGreaterThan(2);
    const [brand] = await db.select().from(brands).where(eq(brands.id, id.brand));
    expect(brand!.deskApps).not.toContain('addey');
    const { counts } = await addey().overview({ brandId: id.brand });
    expect(counts.live + counts.liveCampaigns).toBe(0);
    expect(counts.links).toBeGreaterThan(5);
  });
});

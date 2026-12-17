import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { makeTestDb } from '../../test/db.js';
import type { DB } from '../../db/index.js';
import type { Context } from '../../trpc/context.js';
import { brandKits, brands, deskRecords, signatureAnalyticsEvents, signatureCampaigns, signatureMembers, signatureSeatCounts, staff, users } from '../../db/schema.js';

const sent: { to: string; subject: string; html: string }[] = [];
const steps: { memberId: string; kind: string }[] = [];
const designOptions = vi.fn();
vi.mock('../../modules/stripe/client.js', () => ({ stripe: null }));
vi.mock('../../modules/email/mailer.js', () => ({ sendEmail: async (mail: (typeof sent)[number]) => void sent.push(mail) }));
vi.mock('../../lib/notify.js', async (real) => ({
  ...(await real<object>()),
  enqueueEmail: async (_name: string, job: (typeof steps)[number]) => Boolean(steps.push(job)),
}));
vi.mock('../../lib/rate-limit.js', async (real) => ({ ...(await real<object>()), assertRateLimit: async () => {}, assertRateLimits: async () => {} }));
vi.mock('../../modules/signatures/strategist.js', async (real) => ({ ...(await real<object>()), designOptions }));

const { sigkittRouter } = await import('./index.js');
const { teamPage } = await import('./team-page.js');
const { bannerFor, bannerSeen } = await import('../../modules/signatures/banners.js');
const { announceLiveCampaigns, remindToInstall } = await import('../../modules/signatures/announce.js');
const { activateWaitingSeats } = await import('../../modules/signatures/seats.js');

const id = { owner: randomUUID(), editor: randomUUID(), member: randomUUID(), poor: randomUUID(), brand: randomUUID(), unpaid: randomUUID() };
const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
const email = (userId: string) => `${Object.entries(id).find(([, v]) => v === userId)![0]}@example.com`;

let db: DB;
let close: () => Promise<void>;
const as = (userId = id.owner) =>
  sigkittRouter.createCaller({
    db,
    auth: { userId },
    user: { id: userId, email: email(userId), isSuperAdmin: false },
    tenant: null,
    clientOrigin: 'http://localhost:5178',
    ip: '127.0.0.1',
  } as unknown as Context);
const here = { brandId: id.brand };
const people = () => db.select().from(signatureMembers).where(eq(signatureMembers.brandId, id.brand));
const person = async (who: string) => (await people()).find((p) => p.email === who)!;
const departments = async () => (await as().looks(here)).departments;
const main = async () => (await departments())[0]!;
const add = (emails: string[], departmentId: string, agreedSeats = emails.length) => as().people.add({ ...here, emails, departmentId, agreedSeats });

beforeAll(async () => {
  ({ db, close } = await makeTestDb());
  await db.insert(users).values([
    // Beta, so people can be added without a card.
    { id: id.owner, email: 'owner@example.com', firstName: 'Olive', isBetaUser: true },
    { id: id.editor, email: 'editor@example.com', firstName: 'Ed', lastName: 'Itor' },
    { id: id.member, email: 'member@example.com', firstName: 'Mem' },
    { id: id.poor, email: 'poor@example.com', firstName: 'Pat', lastName: 'Poor' },
  ]);
  await db.insert(brands).values([
    { id: id.brand, ownerId: id.owner, businessName: 'Harbour Café', website: 'harbour.example', logoUrl: 'https://cdn.example/logo.png' },
    { id: id.unpaid, ownerId: id.poor, businessName: 'Corner Shop' },
  ]);
  await db.insert(staff).values([
    { type: 'brand', brandId: id.brand, userId: id.editor, email: 'editor@example.com', status: 'active', permissions: ['signatures'] },
    { type: 'brand', brandId: id.brand, userId: id.member, email: 'member@example.com', status: 'active', permissions: ['brandDashboard'] },
  ]);
}, 120_000);
afterAll(() => close());
beforeEach(() => void (sent.length = steps.length = 0));

describe('adding people', () => {
  it('says what it would do before doing it', async () => {
    const { id: kitchen } = await as().departments.create({ ...here, name: 'Kitchen', from: null });
    await add(['sam@example.com'], kitchen);
    const check = await as().people.check({ ...here, departmentId: (await main()).id, emails: ['ava@example.com', 'Sam@Example.com', 'leo@harbourcafe'] });
    expect(check.people).toMatchObject([
      { email: 'ava@example.com', state: 'new' },
      { email: 'sam@example.com', state: 'moves', from: 'Kitchen' },
      { email: 'leo@harbourcafe', state: 'invalid' },
    ]);
    expect(check).toMatchObject({ newSeats: 1, mayAdd: true });
  });

  it('gives each a seat, a name and their steps; moving costs nothing', async () => {
    const result = await add(['ava.lin@example.com', 'editor@example.com', 'sam@example.com'], (await main()).id, 2);
    expect(result).toEqual({ added: 2, moved: 1, waiting: 0 });
    expect(await person('ava.lin@example.com')).toMatchObject({ fullName: 'Ava Lin', isActive: true, departmentId: null });
    expect((await person('editor@example.com')).fullName).toBe('Ed Itor');
    expect((await person('sam@example.com')).departmentId).toBeNull();
    expect(steps.map((s) => s.kind)).toEqual(['new', 'new']);
    expect((await db.select().from(signatureSeatCounts).where(eq(signatureSeatCounts.brandId, id.brand)))[0]!.seats).toBe(3);
  });

  it('takes names and details from an imported list, but never over someone’s own', async () => {
    await as().people.add({
      ...here,
      departmentId: (await main()).id,
      emails: ['Nina.K@example.com', 'ava.lin@example.com'],
      agreedSeats: 1,
      details: [
        { email: 'nina.k@example.com', fullName: 'Nina Kovač', jobTitle: 'Barista', instagram: 'instagram.com/nina', phone: '' },
        { email: 'ava.lin@example.com', fullName: 'Someone Else' },
      ],
    });
    expect(await person('nina.k@example.com')).toMatchObject({ fullName: 'Nina Kovač', jobTitle: 'Barista', instagram: 'instagram.com/nina', phone: null });
    expect((await person('ava.lin@example.com')).fullName).toBe('Ava Lin');
    await as().people.remove({ ...here, ids: [(await person('nina.k@example.com')).id] });
  });

  it('never adds more than was agreed to', async () => {
    await expect(add(['one@example.com', 'two@example.com'], (await main()).id, 1)).rejects.toThrow(/has changed/);
  });

  it('is for the people who pay; editors can still move someone', async () => {
    const to = (await departments()).find((d) => d.name === 'Kitchen')!.id;
    await expect(as(id.editor).people.add({ ...here, departmentId: to, emails: ['new@example.com'], agreedSeats: 1 })).rejects.toThrow(/owner or an admin/);
    expect(await as(id.editor).people.add({ ...here, departmentId: to, emails: ['sam@example.com'], agreedSeats: 0 })).toMatchObject({ moved: 1 });
  });

  it('makes them wait for a card when there is none, then starts them all at once', async () => {
    const unpaid = { brandId: id.unpaid };
    const shop = as(id.poor);
    const departmentId = (await shop.looks(unpaid)).departments[0]!.id;
    expect(await shop.people.add({ ...unpaid, departmentId, emails: ['a@example.com', 'b@example.com'], agreedSeats: 2 })).toEqual({ added: 0, moved: 0, waiting: 2 });
    expect(steps).toEqual([]);
    expect((await shop.overview(unpaid)).counts).toMatchObject({ seats: 0, waiting: 2 });
    expect(await activateWaitingSeats(db, id.unpaid)).toBe(2);
    expect(await activateWaitingSeats(db, id.unpaid)).toBe(0);
    expect(steps).toHaveLength(2);
    expect((await shop.overview(unpaid)).counts).toMatchObject({ seats: 2, waiting: 0 });
  });
});

describe('who sees what', () => {
  it('hides everything but their own from someone who only has a signature', async () => {
    await expect(as(id.member).overview(here)).rejects.toThrow(/don’t have access/);
    await add(['member@example.com'], (await main()).id);
    const overview = await as(id.member).overview(here);
    expect(overview).toMatchObject({ role: 'Own', counts: null, money: null });
    expect((await as(id.member).looks(here)).departments).toHaveLength(1);
    await expect(as(id.member).people.list(here)).rejects.toThrow(/don’t have access/);
    await expect(as(id.member).strategist.applyDesign({ ...here, departmentId: (await main()).id, design: {} })).rejects.toThrow(/don’t have access/);
  });

  it('keeps money to the owner and admins, and install links to nobody', async () => {
    expect((await as(id.editor).overview(here)).money).toBeNull();
    expect((await as().overview(here)).money).toMatchObject({ needsCard: false, monthly: 0 });
    expect(JSON.stringify(await as().people.list(here))).not.toContain((await people())[0]!.installKey);
  });
});

describe('my own signature', () => {
  it('goes from a saved version to installed', async () => {
    const look = (await main()).look;
    const version = await as(id.editor).versions.save({ ...here, content: { fullName: 'Ed Itor', jobTitle: 'Manager', template: 'bold', company: look.name } });
    const { memberId } = await as(id.editor).install.prepare({ ...here, versionId: version.id });
    expect(await person('editor@example.com')).toMatchObject({ id: memberId, jobTitle: 'Manager', design: { template: 'bold' } });
    await as(id.editor).install.confirm({ ...here, versionId: version.id, app: 'gmail' });
    expect(await as(id.editor).versions.list(here)).toMatchObject([{ isLive: true, installedApp: 'gmail', changedSince: false, mine: true }]);
    await as(id.editor).versions.save({ ...here, id: version.id, content: { fullName: 'Ed Itor', template: 'minimal' } });
    expect((await as(id.editor).versions.list(here))[0]!.changedSince).toBe(true);
  });

  it('takes over what the earlier app kept in a browser, without the parts we no longer take', async () => {
    const data = { fullName: 'Ed Itor', template: 'bold', photoUrl: 'data:image/png;base64,AAAA', fontSize: '99px', brandDisplayName: 'Old field' };
    expect(await as(id.editor).versions.bringOver({ ...here, saved: [{ name: '__mine__', data }, { name: '', data: { fullName: 'Ed' } }] })).toEqual({ kept: 2, left: 0 });
    const names = (await as(id.editor).versions.list(here)).map((v) => v.name);
    expect(names).toContain('mine__');
    expect(names).toContain('My signature');
    expect((await as(id.editor).versions.list(here)).find((v) => v.name === 'mine__')!.content).toEqual({ fullName: 'Ed Itor', template: 'bold' });
  });

  it('can’t be copied before it has a name', async () => {
    const version = await as().versions.save({ ...here, content: {} });
    await expect(as().install.prepare({ ...here, versionId: version.id })).rejects.toThrow('Add your name first.');
  });
});

describe('a department’s design', () => {
  const mark = (who: string) => db.update(signatureMembers).set({ installedAt: inDays(-1) }).where(eq(signatureMembers.email, who));

  it('tells who has to copy again, and can be undone with everyone’s own look', async () => {
    await mark('ava.lin@example.com');
    const { id: departmentId, look } = await main();
    await as().departments.saveDesign({ ...here, departmentId, content: { ...look.design, template: 'corporate' } });
    const { copyAgain, people: reached } = await as().strategist.applyDesign({ ...here, departmentId, design: { template: 'hub', signOff: 'Cheers' } });
    expect(reached).toBe(3);
    // Ed had a look of his own, which a design for everyone replaces.
    expect(copyAgain.sort()).toEqual([(await person('ava.lin@example.com')).id, (await person('editor@example.com')).id].sort());
    expect((await person('editor@example.com')).design).toBeNull();
    expect((await as().people.list(here)).find((p) => p.email === 'ava.lin@example.com')!.status).toBe('old-design');

    await as().departments.undoDesign({ ...here, departmentId });
    expect((await main()).look.design).toMatchObject({ template: 'corporate' });
    expect((await person('editor@example.com')).design).toEqual({ template: 'bold' });
    await expect(as().departments.undoDesign({ ...here, departmentId })).rejects.toThrow(/nothing to undo/);
  });

  it('stays the Strategist’s suggestion when an admin wants it that way', async () => {
    await as().saveSettings({ ...here, strategistCanChange: false });
    await expect(as().strategist.applyDesign({ ...here, departmentId: (await main()).id, design: { template: 'hub' } })).rejects.toThrow(/only suggest/);
    await as().saveSettings({ ...here, strategistCanChange: true });
    await expect(as(id.editor).saveSettings({ ...here, strategistCanChange: false })).rejects.toThrow(/don’t have access/);
  });

  it('can start from another, and gives its people back when it goes', async () => {
    const kitchen = (await departments()).find((d) => d.name === 'Kitchen')!;
    await as().departments.saveDesign({ ...here, departmentId: kitchen.id, content: { template: 'minimal' } });
    const bar = await as().departments.create({ ...here, name: 'Bar', from: { kind: 'department', id: kitchen.id } });
    expect((await departments()).find((d) => d.id === bar.id)!.look.design).toMatchObject({ template: 'minimal' });
    await expect(as().departments.create({ ...here, name: 'bar', from: null })).rejects.toThrow(/already have/);

    await as().people.move({ ...here, ids: [(await person('sam@example.com')).id], departmentId: bar.id });
    await as().departments.remove({ ...here, departmentId: bar.id });
    expect(await person('sam@example.com')).toMatchObject({ departmentId: null, isActive: true });
    await expect(as().departments.remove({ ...here, departmentId: (await main()).id })).rejects.toThrow(/can’t be deleted/);
  });

  it('comes from three options, for the right people', async () => {
    designOptions.mockResolvedValue({ kind: 'question', question: 'Who for?', answers: [] });
    await as().strategist.options({ ...here, departmentId: (await main()).id, brief: 'Christmas' });
    expect(designOptions.mock.calls[0]![1]).toMatchObject({ brandName: 'Harbour Café', departmentName: null, hasLogo: true, people: (await people()).filter((p) => !p.departmentId).length });
    designOptions.mockRejectedValue(new Error('no key'));
    await expect(as().strategist.options({ ...here, departmentId: (await main()).id, brief: 'Christmas' })).rejects.toThrow(/nothing changed/i);
  });
});

describe('campaigns', () => {
  const banner = { imageUrl: 'https://cdn.example/spring.png', imageKey: '', linkUrl: null };
  const draft = { ...here, name: 'Spring menu', linkUrl: 'https://harbour.example/spring', startsAt: null, endsAt: null, departmentIds: null, rotationMode: 'sequential' as const, banners: [banner] };

  it('won’t go live half done, but a draft may be', async () => {
    await expect(as().campaigns.save({ ...draft, draft: false, banners: [] })).rejects.toThrow(/at least one banner/);
    await expect(as().campaigns.save({ ...draft, draft: false, startsAt: inDays(5), endsAt: inDays(2) })).rejects.toThrow(/before the start/);
    const { id: campaignId } = await as().campaigns.save({ ...draft, name: 'Unfinished', draft: true, banners: [] });
    await expect(as().campaigns.setActive({ ...here, id: campaignId, on: true })).rejects.toThrow(/at least one banner/);
    await as().campaigns.remove({ ...here, id: campaignId });
  });

  it('shows under the right people’s emails, counts, and stops', async () => {
    const ava = (await person('ava.lin@example.com')).id;
    const { id: campaignId } = await as().campaigns.save({ ...draft, draft: false });
    expect((await bannerFor(db, ava))!.shown).toMatchObject({ campaignId, linkUrl: 'https://harbour.example/spring' });
    expect((await main()).campaign).toMatchObject({ name: 'Spring menu' });

    await bannerSeen(db, ava, campaignId);
    const [row] = (await as().campaigns.list(here)).filter((c) => c.id === campaignId);
    await db.insert(signatureAnalyticsEvents).values({ brandId: id.brand, memberId: ava, eventType: 'banner_click', campaignId, bannerId: row!.banners[0]!.id });
    expect((await as().campaigns.list(here))[0]).toMatchObject({ views: 1, clicks: 1, banners: [{ clicks: 1 }] });
    // Keeping the banner keeps its clicks.
    await as().campaigns.save({ ...draft, id: campaignId, draft: false, banners: [{ ...banner, id: row!.banners[0]!.id }, banner] });
    expect((await as().campaigns.list(here))[0]).toMatchObject({ clicks: 1, banners: [{ clicks: 1 }, { clicks: 0 }] });
    expect(await as().analytics({ ...here, days: 30 })).toMatchObject({
      clicks: 1,
      byBanner: [{ campaign: 'Spring menu', clicks: 1 }],
      byReferrer: [{ key: 'Straight from an email', n: 1 }],
    });

    expect(await announceLiveCampaigns(db)).toBe(1);
    expect(await announceLiveCampaigns(db)).toBe(0);
    expect(sent.map((m) => m.to)).toEqual(['owner@example.com']);

    await as().campaigns.setActive({ ...here, id: campaignId, on: false });
    expect((await bannerFor(db, ava))!.shown).toBeNull();
  });

  it('goes quiet when the only department it was for is deleted', async () => {
    const { id: pop } = await as().departments.create({ ...here, name: 'Pop-up', from: null });
    const { id: campaignId } = await as().campaigns.save({ ...draft, draft: false, departmentIds: [pop] });
    await as().departments.remove({ ...here, departmentId: pop });
    expect((await db.select().from(signatureCampaigns).where(eq(signatureCampaigns.id, campaignId)))[0]).toMatchObject({ isActive: false });
  });
});

describe('the page with the whole team', () => {
  it('shows everyone in their own department’s design, and nobody’s install key', async () => {
    const page = await teamPage(db, id.brand, null);
    const all = await people();
    expect(page.people.map((p) => p.id).sort()).toEqual(all.map((p) => p.id).sort());
    for (const { installKey } of all) expect(JSON.stringify(page)).not.toContain(installKey);
    const { id: departmentId } = await as().departments.create({ ...here, name: 'Front desk', from: null });
    await as().people.move({ ...here, ids: [all[0]!.id], departmentId });
    const department = (await departments()).find((d) => d.id === departmentId)!;
    const ofOne = await teamPage(db, id.brand, department.id);
    expect(ofOne).toMatchObject({ departmentName: department.name });
    expect(ofOne.people).toHaveLength(department.people);
    expect(await as().departments.teamPage({ ...here, departmentId: department.id })).toEqual({ path: expect.stringMatching(/^\/team\/harbour-cafe\/[a-z-]+$/) });
  });

  it('keeps people where they are when another department becomes the main one', async () => {
    const before = await departments();
    const next = before.find((d) => !d.isDefault)!;
    await as().departments.makeMain({ ...here, departmentId: next.id });
    const after = await departments();
    expect(after[0]).toMatchObject({ id: next.id, isDefault: true });
    for (const d of before) expect(after.find((a) => a.id === d.id)!.people).toBe(d.people);
    await as().departments.makeMain({ ...here, departmentId: before[0]!.id });
  });
});

describe('the install link', () => {
  it('opens one person’s signature without an account, and only that', async () => {
    const ava = await person('ava.lin@example.com');
    const page = await as().person.get({ key: ava.installKey });
    expect(page).toMatchObject({ brandName: 'Harbour Café', person: { fullName: 'Ava Lin' } });
    await as().person.save({ key: ava.installKey, details: { jobTitle: 'Head Chef', phone: '' } });
    expect(await person('ava.lin@example.com')).toMatchObject({ jobTitle: 'Head Chef', phone: null });
    await expect(as().person.get({ key: randomUUID() })).rejects.toThrow(/isn’t active/);
  });

  it('stops working for someone who has been removed', async () => {
    const sam = await person('sam@example.com');
    await as().people.remove({ ...here, ids: [sam.id] });
    await expect(as().person.get({ key: sam.installKey })).rejects.toThrow(/isn’t active/);
  });
});

describe('nudging people', () => {
  it('waits a week, and stops once they have it', async () => {
    const at = new Date();
    // Mid-morning in Sydney, whenever this runs.
    at.setUTCHours(0, 30, 0, 0);
    await db.update(signatureMembers).set({ stepsSentAt: new Date(at.getTime() - 8 * DAY), installedAt: null }).where(eq(signatureMembers.email, 'ava.lin@example.com'));
    const nudged = async () => (await remindToInstall(db, at), steps.filter((s) => s.kind === 'reminder').map((s) => s.memberId));
    expect(await nudged()).toContain((await person('ava.lin@example.com')).id);
    steps.length = 0;
    expect(await nudged()).not.toContain((await person('ava.lin@example.com')).id);
  });
});

describe('taking SigKitt off the brand', () => {
  it('ends the seats and banners, deletes nothing, and can be undone', async () => {
    const before = (await as().overview(here)).counts!.seats;
    await expect(as(id.editor).remove(here)).rejects.toThrow(/Only the owner/);
    await as().remove(here);
    expect(await as().overview(here)).toMatchObject({ counts: { seats: 0 }, removedAt: expect.any(Date) });
    await expect(as().looks(here)).rejects.toThrow(/has been removed/);
    const ava = await person('ava.lin@example.com');
    expect((await bannerFor(db, ava.id))!.shown).toBeNull();
    expect(await db.select().from(deskRecords).where(and(eq(deskRecords.brandId, id.brand), eq(deskRecords.kind, 'app_removed')))).toHaveLength(1);

    expect(await as().restore(here)).toEqual({ waiting: 0 });
    expect((await as().overview(here)).counts!.seats).toBe(before);
    expect((await db.select({ apps: brands.deskApps }).from(brands).where(eq(brands.id, id.brand)))[0]!.apps).toContain('sigkitt');
    expect((await db.select().from(brandKits).where(eq(brandKits.brandId, id.brand))).length).toBeGreaterThan(1);
  });
});

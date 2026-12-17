import { describe, expect, it } from 'vitest';
import type { Campaign } from '../sigkitt';
import { EMPTY_CAMPAIGN, clashesWith, draftOf, readDraft, wrongCount } from './campaign';

const ZONE = 'Australia/Sydney';
const NOW = new Date('2026-12-01T00:00:00Z');
const banner = { key: 'a', imageUrl: 'https://x.test/a.png', imageKey: 'a', link: '' };

const campaign = (over: Partial<Campaign>): Campaign =>
  ({
    id: 'c1',
    name: 'Spring menu',
    linkUrl: 'https://harbour.test/menu',
    startsAt: new Date('2026-11-01T01:02:03Z'),
    endsAt: null,
    departmentIds: null,
    rotationMode: 'sequential',
    isDraft: false,
    isActive: true,
    createdAt: new Date('2026-10-01T00:00:00Z'),
    banners: [{ id: 'b1', imageUrl: 'https://x.test/b.png', imageKey: 'b', linkUrl: null, clicks: 4 }],
    ...over,
  }) as Campaign;

describe('readDraft', () => {
  it('lets a draft be half done but not go live', () => {
    const { typos, toGoLive } = readDraft({ ...EMPTY_CAMPAIGN, name: 'Christmas' }, ZONE, null, NOW);
    expect(wrongCount(typos)).toBe(0);
    expect(toGoLive.banners).toBeTruthy();
    expect(wrongCount(toGoLive)).toBe(1);
  });

  it('reads times on the brand’s clock', () => {
    const { startsAt, toGoLive } = readDraft({ ...EMPTY_CAMPAIGN, name: 'X', starts: '2026-12-05T09:00', ends: '2026-12-04T09:00', banners: [banner] }, ZONE, null, NOW);
    expect(startsAt!.toISOString()).toBe('2026-12-04T22:00:00.000Z');
    expect(toGoLive.ends).toContain('before the start');
  });

  it('keeps the exact start it had when it wasn’t touched', () => {
    const was = campaign({});
    const { input } = readDraft(draftOf(was, ZONE), ZONE, was, NOW);
    expect(input.startsAt).toEqual(was.startsAt);
    expect(input.linkUrl).toBe('https://harbour.test/menu');
    expect(input.banners[0]).toEqual({ id: 'b1', imageUrl: 'https://x.test/b.png', imageKey: 'b', linkUrl: null });
  });

  it('names each banner whose link is wrong', () => {
    const { typos } = readDraft({ ...EMPTY_CAMPAIGN, name: 'X', banners: [{ ...banner, link: 'not a link' }] }, ZONE, null, NOW);
    expect(typos.links).toEqual(['a']);
  });
});

describe('clashesWith', () => {
  const me = { startsAt: new Date('2026-12-05T00:00:00Z'), endsAt: new Date('2026-12-25T00:00:00Z'), departmentIds: ['kitchen'] };

  it('finds one that is on at the same time for the same people', () => {
    expect(clashesWith(me, [campaign({})], NOW)).toMatchObject([{ wins: false }]);
    expect(clashesWith(me, [campaign({ startsAt: new Date('2026-12-10T00:00:00Z') })], NOW)).toMatchObject([{ wins: true }]);
  });

  it('leaves out other departments, other dates, drafts and itself', () => {
    expect(
      clashesWith(
        { ...me, id: 'me' },
        [
          campaign({ id: 'me' }),
          campaign({ departmentIds: ['floor'] }),
          campaign({ endsAt: new Date('2026-12-04T00:00:00Z') }),
          campaign({ startsAt: new Date('2026-12-26T00:00:00Z') }),
          campaign({ isDraft: true }),
          campaign({ isActive: false }),
        ],
        NOW,
      ),
    ).toEqual([]);
  });
});

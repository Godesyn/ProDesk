import { describe, expect, it } from 'vitest';
import { bannerOfTheDay, campaignState, campaignToShow } from './campaign-state.js';

const now = new Date('2026-12-10T00:00:00Z');
const at = (days: number) => new Date(now.getTime() + days * 86_400_000);
const base = { isDraft: false, isActive: true, startsAt: at(-5), endsAt: at(5), createdAt: at(-9), departmentIds: null as string[] | null, banners: ['a'] };

describe('campaignState', () => {
  it.each([
    ['live', {}, 1],
    ['draft', { isDraft: true }, 1],
    ['off', { isActive: false }, 1],
    ['ended', { endsAt: at(-1) }, 1],
    ['ended', { endsAt: at(-1), isActive: false }, 1],
    ['scheduled', { startsAt: at(1) }, 1],
    ['needs-banner', {}, 0],
  ] as const)('is %s', (state, over, banners) => expect(campaignState({ ...base, ...over }, banners, now)).toBe(state));
});

describe('which campaign someone sees', () => {
  const spring = { ...base, name: 'spring' };
  const newest = { ...base, name: 'newest', startsAt: at(-1) };
  it('is the one that started last', () => expect(campaignToShow([spring, newest], 'kitchen', 'me', now)?.name).toBe('newest'));
  it('covers their department', () => {
    expect(campaignToShow([{ ...newest, departmentIds: ['bar'] }, spring], 'kitchen', 'me', now)?.name).toBe('spring');
  });
  it('is never one without a banner', () => expect(campaignToShow([{ ...newest, banners: [] }], 'kitchen', 'me', now)).toBeNull());
});

describe('which banner', () => {
  const campaign = { startsAt: at(-5), createdAt: at(-9), banners: ['a', 'b', 'c'] };
  it('takes turns by the day, in order', () => {
    expect([0, 1, 2, 3].map((d) => bannerOfTheDay({ ...campaign, rotationMode: 'sequential' }, 'me', at(d)))).toEqual(['c', 'a', 'b', 'c']);
  });
  it('stays the same all day, so a click lands on the page of the banner that was seen', () => {
    const random = { ...campaign, rotationMode: 'random' as const };
    expect(bannerOfTheDay(random, 'me', now)).toBe(bannerOfTheDay(random, 'me', new Date(now.getTime() + 3_600_000)));
  });
});

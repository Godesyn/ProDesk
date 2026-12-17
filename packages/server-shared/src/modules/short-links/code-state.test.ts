import { describe, expect, it } from 'vitest';
import { codeState, isDown, parkedDaysLeft } from './code-state.js';

const now = new Date('2026-07-31T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
const link = { isActive: false, firstLiveAt: daysAgo(90), disabledAt: daysAgo(10), createdAt: daysAgo(100) };

describe('where a code is in its life', () => {
  it('is a draft until it has been live, then live or parked', () => {
    expect(codeState({ isActive: false, firstLiveAt: null })).toBe('draft');
    expect(codeState({ isActive: true, firstLiveAt: now })).toBe('live');
    expect(codeState(link)).toBe('parked');
  });

  it('is down after two failed checks in a row, and only while live', () => {
    expect(isDown({ isActive: true, failedChecks: 1 })).toBe(false);
    expect(isDown({ isActive: true, failedChecks: 2 })).toBe(true);
    expect(isDown({ isActive: false, failedChecks: 2 })).toBe(false);
  });
});

describe('days left for a parked code', () => {
  it('counts 30 days from when it was switched off', () => {
    expect(parkedDaysLeft(link, now)).toBe(20);
    expect(parkedDaysLeft({ ...link, disabledAt: daysAgo(35) }, now)).toBe(0);
  });

  it('counts from creation when the row predates the switched-off date', () => {
    expect(parkedDaysLeft({ ...link, disabledAt: null, createdAt: daysAgo(29) }, now)).toBe(1);
  });

  it('has no end date for a live code or a draft', () => {
    expect(parkedDaysLeft({ ...link, isActive: true }, now)).toBeNull();
    expect(parkedDaysLeft({ ...link, firstLiveAt: null }, now)).toBeNull();
  });
});

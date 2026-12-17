import { describe, expect, it } from 'vitest';
import { dayIn, fromWallClock, isTimeZone, lastDays, startOfDay, wallClock } from './time-zone.js';

describe('days in the brand’s time zone', () => {
  it('is already tomorrow in Sydney while it is still today in London', () => {
    const at = new Date('2026-12-01T14:00:00Z');
    expect(dayIn('Australia/Sydney', at)).toBe('2026-12-02');
    expect(dayIn('Europe/London', at)).toBe('2026-12-01');
  });

  it('lists every day once across a clock change', () => {
    // Sydney clocks go forward on 4 October 2026, so that day is 23 hours long.
    expect(lastDays('Australia/Sydney', 4, new Date('2026-10-04T13:30:00Z'))).toEqual([
      '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05',
    ]);
  });

  it('turns a time on the wall into a moment and back, either side of a clock change', () => {
    const zone = 'Australia/Sydney';
    expect(fromWallClock(zone, '2026-12-01T09:00').toISOString()).toBe('2026-11-30T22:00:00.000Z');
    expect(fromWallClock(zone, '2026-07-01T09:00').toISOString()).toBe('2026-06-30T23:00:00.000Z');
    for (const wall of ['2026-10-04T01:30', '2026-10-04T03:30', '2026-04-05T01:30', '2026-04-05T04:00']) {
      expect(wallClock(zone, fromWallClock(zone, wall))).toBe(wall);
    }
    expect(startOfDay('America/New_York', '2026-12-01').toISOString()).toBe('2026-12-01T05:00:00.000Z');
  });

  it('refuses a zone that does not exist', () => {
    expect(isTimeZone('Australia/Sydney')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
  });
});

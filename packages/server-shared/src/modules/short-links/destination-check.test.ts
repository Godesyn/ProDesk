import { describe, expect, it } from 'vitest';
import { didYouMean, reasonFor } from './destination-check.js';

describe('reasonFor', () => {
  it('calls a missing page or a failing site broken', () => {
    expect(reasonFor(404, '')).toBe('404 Not Found');
    expect(reasonFor(410, 'Gone')).toBe('410 Gone');
    expect(reasonFor(502, '')).toBe('502 Bad Gateway');
  });

  it('lets through sites that only turn robots away', () => {
    for (const status of [200, 401, 403, 429, 999]) expect(reasonFor(status, '')).toBeNull();
  });
});

describe('didYouMean', () => {
  const known = ['https://cafe.example.com/menu', 'https://cafe.example.com/bookings'];

  it('offers a page that is a typo away', () => {
    expect(didYouMean('https://cafe.example.com/meun', known)).toBe('https://cafe.example.com/menu');
  });

  it('says nothing for another site or a very different page', () => {
    expect(didYouMean('https://other.example.com/meun', known)).toBeNull();
    expect(didYouMean('https://cafe.example.com/about-us', known)).toBeNull();
  });
});

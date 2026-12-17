import { describe, expect, it } from 'vitest';
import { parseBulkRows } from './bulk-rows.js';

/** [name, url, slug] of each row. */
const read = (text: string) => parseBulkRows(text).map((r) => [r.name, r.url, r.slug]);

describe('parseBulkRows', () => {
  it('reads "name, url", and the address on its own', () => {
    expect(read('Spring menu, https://cafe.com/spring\nhttps://cafe.com/book\ncafe.com')).toEqual([
      ['Spring menu', 'https://cafe.com/spring', ''],
      ['', 'https://cafe.com/book', ''],
      ['', 'cafe.com', ''],
    ]);
  });

  it('reads "url, name", as the old page asked for', () => {
    expect(read('https://cafe.com/one, Page one')).toEqual([['Page one', 'https://cafe.com/one', '']]);
  });

  it('keeps commas in a name that comes before the address', () => {
    expect(read('Fish, chips and wine, cafe.com/menu, fish-menu')).toEqual([['Fish, chips and wine', 'cafe.com/menu', 'fish-menu']]);
  });

  it('follows headings in any order', () => {
    expect(read('Short link,Website,Name\nWINTER,cafe.com/winter,Winter menu')).toEqual([['Winter menu', 'cafe.com/winter', 'winter']]);
    expect(read('url\ncafe.com/a')).toEqual([['', 'cafe.com/a', '']]);
  });

  it('takes a first row without an address for a row, not headings', () => {
    expect(read('Menu page\ncafe.com')).toEqual([
      ['Menu page', '', ''],
      ['', 'cafe.com', ''],
    ]);
  });

  it('reads what Excel and Sheets write', () => {
    expect(read('﻿Name,URL\r\n"Fish, chips",https://cafe.com/fish\r\n"The ""big"" one",cafe.com/big\r\n')).toEqual([
      ['Fish, chips', 'https://cafe.com/fish', ''],
      ['The "big" one', 'cafe.com/big', ''],
    ]);
    expect(read('Menu\tcafe.com/menu\nBook\tcafe.com/book')).toEqual([
      ['Menu', 'cafe.com/menu', ''],
      ['Book', 'cafe.com/book', ''],
    ]);
    expect(read('Menu;cafe.com/menu')).toEqual([['Menu', 'cafe.com/menu', '']]);
  });

  it('keeps rows it can’t use, with the line they were on', () => {
    expect(parseBulkRows('cafe.com\n\nPoster, not a link\n  \nJust words')).toEqual([
      { line: 1, name: '', url: 'cafe.com', slug: '' },
      { line: 3, name: 'Poster', url: 'not a link', slug: '' },
      { line: 5, name: 'Just words', url: '', slug: '' },
    ]);
  });

  it('counts lines inside quotes', () => {
    expect(parseBulkRows('"Two\nlines",cafe.com\ncafe.com/b')).toEqual([
      { line: 1, name: 'Two\nlines', url: 'cafe.com', slug: '' },
      { line: 3, name: '', url: 'cafe.com/b', slug: '' },
    ]);
  });

  it('finds nothing in nothing', () => {
    expect(parseBulkRows(' \n\n')).toEqual([]);
  });
});

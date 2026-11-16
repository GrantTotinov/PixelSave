import { describe, expect, it } from 'vitest';
import { isFormat } from '../src/lib/formats';
import { sitePattern } from '../src/lib/site';

describe('sitePattern', () => {
  it.each([
    ['https://cdn.site/a.png', 'https://cdn.site/*'],
    ['http://cdn.site:8080/a.png?x=1', 'http://cdn.site/*'],
    ['https://user:pw@cdn.site/a.png', 'https://cdn.site/*'],
    ['http://127.0.0.1:5173/a.png', 'http://127.0.0.1/*'],
    ['http://[::1]:8080/a.png', 'http://[::1]/*'],
  ])('%s -> %s', (src, expected) => {
    expect(sitePattern(src)).toBe(expected);
  });

  it.each([
    'data:image/png;base64,iVBORw0KGgo=',
    'blob:https://site/1234',
    'file:///C:/a.png',
    'ftp://site/a.png',
    'chrome://favicon/x',
    'nonsense',
    '',
  ])('asks no permission for %s', (src) => {
    expect(sitePattern(src)).toBeUndefined();
  });
});

describe('isFormat', () => {
  it('accepts menu ids for formats only', () => {
    expect(['png', 'jpg', 'webp', 'avif'].every(isFormat)).toBe(true);
    for (const id of ['save', 'toString', 'constructor', 'gif', 'PNG', 1, undefined]) {
      expect(isFormat(id)).toBe(false);
    }
  });
});

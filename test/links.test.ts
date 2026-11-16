import { describe, expect, it } from 'vitest';
import { browserName, reportUrl, reviewUrl, shouldAskForReview } from '../src/lib/links';

describe('reportUrl', () => {
  it('carries only version, browser and language, cut to 40 characters', () => {
    const url = new URL(
      reportUrl({ version: '1.2.3', browser: 'Chrome 142', language: 'x'.repeat(100) }),
    );
    expect(url.origin + url.pathname).toBe('https://github.com/GrantTotinov/PixelSave/issues/new');
    expect([...url.searchParams.keys()]).toEqual(['template', 'version', 'browser', 'language']);
    expect(url.searchParams.get('language')).toHaveLength(40);
  });
});

describe('browserName', () => {
  const edgeUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0';
  it.each([
    ['chrome', edgeUa, 'Chrome 142'],
    ['edge', edgeUa, 'Edge 142'],
    [
      'firefox',
      'Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0',
      'Firefox 145',
    ],
    ['firefox', 'nothing useful', 'Firefox'],
  ] as const)('%s', (target, ua, expected) => {
    expect(browserName(target, ua)).toBe(expected);
  });
});

describe('reviewUrl', () => {
  it.each([
    ['chrome', 'https://chromewebstore.google.com/detail/abc/reviews'],
    ['edge', 'https://microsoftedge.microsoft.com/addons/detail/abc'],
    ['firefox', 'https://addons.mozilla.org/firefox/addon/pixelsave/reviews/'],
  ] as const)('%s', (target, expected) => {
    expect(reviewUrl(target, 'abc')).toBe(expected);
  });
});

describe('shouldAskForReview', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 100 * day;
  it.each([
    [{ savedCount: 10, installedAt: now - 7 * day, reviewPromptDismissed: false }, true],
    [{ savedCount: 9, installedAt: now - 30 * day, reviewPromptDismissed: false }, false],
    [{ savedCount: 50, installedAt: now - 6 * day, reviewPromptDismissed: false }, false],
    [{ savedCount: 50, installedAt: now - 30 * day, reviewPromptDismissed: true }, false],
  ])('%j -> %s', (stats, expected) => {
    expect(shouldAskForReview(stats, now)).toBe(expected);
  });
});

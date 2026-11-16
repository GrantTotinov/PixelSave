export const REPO_URL = 'https://github.com/GrantTotinov/PixelSave';
export const SPONSORS_URL = 'https://github.com/sponsors/GrantTotinov';
// Same pages as in AI Exporter and PlainSight.
export const COFFEE_URL = 'https://buymeacoffee.com/granttotinov';
export const AI_EXPORTER_URL = 'https://granttotinov.github.io/AIExporter/';
export const PLAINSIGHT_URL = 'https://github.com/GrantTotinov/PlainSight';
// TODO(verify): AMO slug once the listing exists.
const AMO_SLUG = 'pixelsave';

export type TargetBrowser = 'chrome' | 'edge' | 'firefox';

/** The store page of the browser PixelSave runs in. */
export function storeUrl(target: TargetBrowser, extensionId: string): string {
  switch (target) {
    case 'firefox':
      return `https://addons.mozilla.org/firefox/addon/${AMO_SLUG}/`;
    case 'edge':
      return `https://microsoftedge.microsoft.com/addons/detail/${extensionId}`;
    default:
      return `https://chromewebstore.google.com/detail/${extensionId}`;
  }
}

export function reviewUrl(target: TargetBrowser, extensionId: string): string {
  const page = storeUrl(target, extensionId);
  switch (target) {
    case 'firefox':
      return `${page}reviews/`;
    case 'edge':
      return page; // Edge has no separate reviews page; ratings are on the main page
    default:
      return `${page}/reviews`;
  }
}

export interface ReportInfo {
  version: string;
  browser: string;
  language: string;
}

/**
 * Prefilled "An image does not save" issue. Only these three fields, never image URLs or sites:
 * the user reviews the form on GitHub and submits it themselves.
 */
export function reportUrl(info: ReportInfo): string {
  const url = new URL(`${REPO_URL}/issues/new`);
  url.searchParams.set('template', 'not-working.yml');
  for (const key of ['version', 'browser', 'language'] as const) {
    url.searchParams.set(key, info[key].slice(0, 40));
  }
  return url.href;
}

/** "Chrome 142" style name from the user agent, without anything identifying. */
export function browserName(target: TargetBrowser, userAgent: string): string {
  const pattern = { chrome: /Chrome\/(\d+)/, edge: /Edg\/(\d+)/, firefox: /Firefox\/(\d+)/ }[
    target
  ];
  const major = pattern.exec(userAgent)?.[1];
  const name = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' }[target];
  return major ? `${name} ${major}` : name;
}

// Ask for a review only after PixelSave has clearly been useful for a while.
const REVIEW_MIN_SAVED = 10;
const REVIEW_MIN_DAYS = 7;

export function shouldAskForReview(
  stats: { savedCount: number; installedAt: number; reviewPromptDismissed: boolean },
  now = Date.now(),
): boolean {
  return (
    !stats.reviewPromptDismissed &&
    stats.savedCount >= REVIEW_MIN_SAVED &&
    now - stats.installedAt >= REVIEW_MIN_DAYS * 24 * 60 * 60 * 1000
  );
}

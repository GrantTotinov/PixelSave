/**
 * The match pattern PixelSave asks permission for before reading an image:
 * "https://cdn.site:8080/a.png" -> "https://cdn.site/*" (patterns without a port cover all ports).
 * Undefined for data: URLs, which need no permission, and for URLs it cannot read anyway.
 */
export function sitePattern(src: string): string | undefined {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return undefined;
  }
  return /^https?:$/.test(url.protocol) && url.hostname
    ? `${url.protocol}//${url.hostname}/*`
    : undefined;
}

/** Asks for read access to the image's site. Call it first in a click handler: after an await
 * the click no longer counts as a user gesture. Rejects when the browser sees no user gesture. */
export function requestSite(src: string): Promise<boolean> {
  const origin = sitePattern(src);
  // new Promise: a synchronous throw from request() becomes a rejection too.
  return new Promise((resolve) =>
    resolve(origin ? browser.permissions.request({ origins: [origin] }) : true),
  );
}

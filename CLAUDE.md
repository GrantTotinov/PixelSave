# PixelSave: build brief

Cross-browser extension: right-click any image, "Save image as" > PNG / JPG / WebP (AVIF next). Converted on the device, open source, no tracking. Owner: Grant, solo developer (also ships AI Exporter and PlainSight). Positioning: the transparent replacement for "Save image as Type" (1M+ users, removed from the Chrome Web Store as malware in March 2026). Public product: reliability and trust over feature count.

## Working rules

- Work milestone by milestone. At the end of each one: everything builds, tests pass, short summary, list what is unverified, wait for Grant's review.
- Never give time estimates.
- Ask before adding a dependency not already in package.json.
- Never add network requests other than fetching the image the user picked, and no analytics, telemetry, remote config or remote code.
- If this brief is wrong (API behaves differently, store rule changed), say so and propose a fix.
- Check current official docs (Chrome extensions, MDN WebExtensions, WXT) before relying on API details from memory.

## Conventions

- TypeScript `strict`. Code, comments, commits, README and GitHub text in English.
- Commits: short, imperative, human. No AI attribution anywhere.
- Bug fixes: test commit first, fix commit second. Branches: `description-issuenumber`.
- No em dashes in user-facing copy (UI strings, store listing, README, release notes).
- Windows 11 + PowerShell: npm scripts must be cross-platform (Node scripts, no bash). Package manager: pnpm.
- Same stack and layout as PlainSight (`C:\Repos\PlainSight`): look there first before writing new tooling.

## Architecture (decided in M0/M1)

- WXT, MV3 for Chrome, Edge and Firefox (`--mv3`). Pages are vanilla TS (no UI framework yet).
- Permissions: `contextMenus`, `downloads`, `storage`, `offscreen` (Chrome/Edge only). **No host permissions at install.** `optional_host_permissions` for http/https; `requestSite()` asks for one site (`https://host/*`) the first time an image from it is saved. This is the trust pitch: never "read all your data on all websites".
- `permissions.request` must be the first call in the click handler (an await loses the user gesture). If the browser rejects it for lack of a gesture, `allow.html` opens with a real button.
- Conversion (`src/lib/convert.ts`): fetch -> `createImageBitmap` (fallback `<img>` for SVG) -> `OffscreenCanvas.convertToBlob` -> blob: URL -> `downloads.download`. Output type is checked: browsers silently return PNG for types they cannot encode.
- Chrome/Edge: conversion runs in the offscreen document (reason `BLOBS`), because the service worker has no `URL.createObjectURL` and data: URLs over 2 MB fail. Firefox: in the background page directly.
- Errors: red "!" badge on the toolbar button, reason in its tooltip. No notifications permission.
- Settings in `storage.sync` with schema version + `migrate()`.

## Testing

- `pnpm test`: Vitest unit tests (file names, settings migration, site patterns).
- `pnpm e2e`: builds `--mode e2e` (adds host access to 127.0.0.1 and exposes `globalThis.pixelsave.save`) and runs real saves in Playwright Chromium against a local server, checking the downloaded bytes and pixels. Playwright is pinned to the version whose Chromium is installed.
- Manual checks that automation cannot do (real right-click, permission prompt, Firefox): `docs/QA.md`.

## Milestones

- **M0 Scaffold + M1 TS MVP: done.** Context menu PNG/JPG/WebP, per-site permission, quality and Save As settings, error badge, unit + e2e tests, CI.
- **M2 Rust/WASM.** AVIF encoder (`ravif`/rav1e compiled to wasm32 with wasm-pack, `--target web`), "compress to X KB" (binary search on quality). Runs in a Worker started from the offscreen document (Chrome) or background page (Firefox). CSP `script-src 'self' 'wasm-unsafe-eval'`. Rust source in `wasm/`, built .wasm committed or built in CI (decide), readable source for AMO. Needs rustup + `wasm32-unknown-unknown` + wasm-pack on Grant's machine.
- **M3 UI.** Welcome page (explains per-site access), resize option, popup or richer options page, review prompt, report-a-problem link (version, browser, language only), support links.
- **M4 i18n.** Priority locales as in PlainSight. Menu label must match each browser's own wording for "Save image as" in that language: mark unverified with `TODO(verify)`.
- **M5 Cross-browser.** Firefox MV3 desktop (menus persistence, blob URL lifetime with Save As dialog, user gesture), Edge. Fill `docs/QA.md` per browser.
- **M6 Store packaging.** Release workflow zips + Firefox sources zip, listing files per locale, privacy page, icon brief, screenshots plan.

## Open decisions for Grant

1. Final name (working name: PixelSave) and whether the GitHub repo is public from day one.
2. Chrome Web Store publisher limit is 2 extensions: request an increase in the Developer Dashboard before M6, or launch on Edge and Firefox first.
3. Commit the built .wasm or build it in CI (M2).

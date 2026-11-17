# PixelSave: build brief

Cross-browser extension: right-click any image, "Save image as" > PNG / JPG / WebP / AVIF. Converted on the device, open source, no tracking. Owner: Grant, solo developer (also ships AI Exporter and PlainSight). Positioning: the transparent replacement for "Save image as Type" (1M+ users, removed from the Chrome Web Store as malware in March 2026). Public product: reliability and trust over feature count.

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
- **M2 Rust/WASM: done.** `wasm/`: ravif 0.13 (rav1e, no asm/threading features), plain C ABI (`alloc`, `encode`, `dealloc`), no wasm-bindgen or wasm-pack: only rustup + `wasm32-unknown-unknown`. v_frame tags one enum with `#[wasm_bindgen]`, so the module lists 4 placeholder imports; the worker passes throwing stubs. Built .wasm is committed at `public/avif.wasm` (`pnpm wasm` rebuilds; CI rebuilds from source). One Worker per encode (frees memory). Speed 10: ~1.5 s for 1200x1200, ~13 s for 12 MP. Max file size = binary search on quality (`fit.ts`). Max width/height resize. Grant's machine: Rust 1.100 with the `x86_64-pc-windows-gnu` host (no Visual Studio needed).
- **M3 UI: done.** Welcome page on install, settings page (quality, max KB, max width/height, Save As, last error from `storage.session`, local save counter, review prompt after 10 saves + 7 days, report link with version/browser/language only, coffee/Sponsors, AI Exporter and PlainSight links). Toolbar button opens settings. Issue templates. `pnpm e2e --screenshots` writes light/dark screenshots to `.output/screenshots`.
- **M4 i18n: done.** 19 locales (`test/i18n.test.ts` checks keys, placeholders, store limits, no em dashes). Shared strings copied from PlainSight. `menuSaveAs` (and `welcomeStep2`, which quotes it) is `TODO(verify)` in every locale: it should match the browser's own "Save image as" wording.
- **M5 Cross-browser: done.** `pnpm e2e` (Playwright Chromium), `pnpm e2e:edge` (installed Edge, found automatically), `pnpm e2e:firefox` (installed Firefox over WebDriver BiDi with Node's WebSocket; needs `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1`, set by the script). Firefox drives saves through the welcome tab, the same 'save' message path as the allow window. The wasm ships as `public/avif.wasm` (a Vite `?url` import was inlined as base64 in Firefox's IIFE background build).
- **M6 Store packaging: done.** `store/icon.svg` -> `public/icon/*.png` and `store/assets/*` via `pnpm store:assets`. `store/listing/en.md`, `store/privacy.md` (permission justifications, AMO reviewer notes), `store/assets.md`, `docs/RELEASING.md`, release and submit workflows. `pnpm wasm` remaps local paths out of the binary (`CARGO_ENCODED_RUSTFLAGS`).
- **Next.** Native review of translations (UI and `store/listing/<locale>.md`, checked by `test/listing.test.ts`), real right-click checks in `docs/QA.md`, GitHub repo and first release.

## Open decisions for Grant

1. Final name (working name: PixelSave) and whether the GitHub repo is public from day one.
2. Chrome Web Store publisher limit is 2 extensions: request an increase in the Developer Dashboard before M6, or launch on Edge and Firefox first.

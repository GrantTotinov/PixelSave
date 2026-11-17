# Privacy answers and reviewer notes

The policy text lives in [PRIVACY.md](../PRIVACY.md), so there is only one copy to keep up to date.

Publishing it for the store forms: enable GitHub Pages for the repository (Settings, Pages, "Deploy from a branch", `main`, folder `/ (root)`). The policy is then at https://granttotinov.github.io/PixelSave/PRIVACY.html. Until then, use https://github.com/GrantTotinov/PixelSave/blob/main/PRIVACY.md.

## Chrome Web Store "Privacy practices" tab

Single purpose: "Save images from web pages in a format the user chooses (PNG, JPG, WebP or AVIF), converted locally in the browser."

Data usage: tick nothing. No data is collected or transmitted.

Permission justifications:

- `contextMenus`: adds "Save image as" with PNG, JPG, WebP and AVIF to the right-click menu on images. This is the only way to use the extension.
- `downloads`: saves the converted image through the browser's downloads, with the Save As dialog if the user wants it.
- `storage`: saves the user's settings (quality, size limits, Save As dialog) and a local count of saved images used for a one-time review prompt.
- `offscreen`: converts the image in an offscreen document, because the service worker has no `URL.createObjectURL` and the downloads API cannot take data: URLs over 2 MB.
- Optional host permissions (`http://*/*`, `https://*/*`): never granted at install. When the user saves an image from a site for the first time, PixelSave asks for that one site (for example `https://images.example.com/*`) with `permissions.request`, then reads only the image the user right-clicked. Needed because images usually come from other origins (CDNs) whose CORS rules block reading them otherwise.
- Remote code: none. The AVIF encoder is WebAssembly compiled from the Rust source in `wasm/` and shipped inside the package (`avif.wasm`). The CSP adds `'wasm-unsafe-eval'` only so extension pages can compile that bundled module; it does not allow `eval`.

## AMO

- Data collection: `{"required": ["none"]}`. Nothing about the user is collected or sent.
- Compatibility: Firefox desktop only. Firefox for Android has no context menus API.
- Source code: upload `pixelsave-<version>-sources.zip`.

Reviewer notes (paste into the submission):

> Build: Node 22.18+ and pnpm 12. Run `pnpm install --frozen-lockfile && pnpm build:firefox`; the output is `.output/firefox-mv3`. The bundle is minified by Vite, not obfuscated.
>
> `avif.wasm` is an AVIF encoder (ravif 0.13 / rav1e) compiled from the Rust source in `wasm/src/lib.rs`. To rebuild it: install Rust (1.100) with `rustup target add wasm32-unknown-unknown`, then run `pnpm wasm`, which writes `public/avif.wasm`. The module imports nothing from JavaScript except four wasm-bindgen placeholder functions that a dependency (v_frame) declares; they are never called (see `src/lib/avif.worker.ts`).
>
> The only network request is `fetch` of the image the user right-clicked, after the user granted access to that site.

## Listing wording

The listing does not name the removed "Save image as Type" extension: naming other extensions can count as keyword spam in the Chrome Web Store. The README may mention it.

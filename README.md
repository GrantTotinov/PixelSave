# PixelSave

Right-click any image and save it as PNG, JPG, WebP or AVIF. The image is converted on your device: nothing is uploaded, nothing is tracked.

A transparent, open source replacement for "Save image as Type", which was removed from the Chrome Web Store in 2026.

![Right-click an image, Save image as, then PNG, JPG, WebP or AVIF](store/assets/1-menu.png)

## Install

Not in the stores yet. To try it:

```powershell
pnpm install
pnpm build:chrome
```

Then open `chrome://extensions`, turn on Developer mode and load `.output/chrome-mv3`.

## How it works

1. Right-click an image and pick **Save image as > PNG, JPG, WebP or AVIF**.
2. The first time you save from a site, your browser asks you to allow PixelSave on that one site. PixelSave never asks for access to all websites.
3. PixelSave loads the image, converts it in your browser and hands it to your downloads.

In the settings you can choose the quality, a maximum file size (quality goes down until the file fits) and a maximum width or height.

Converting also removes metadata such as EXIF and GPS location. Transparent areas become white in JPG.

Browsers cannot create AVIF files on their own, so PixelSave includes an AVIF encoder written in Rust ([rav1e](https://github.com/xiph/rav1e) via [ravif](https://github.com/kornelski/cavif-rs)) and compiled to WebAssembly. Its source is in [wasm/](wasm/).

## Privacy

- No analytics, no tracking, no remote code.
- The only network request is loading the image you picked, from the site it came from.
- Settings (quality, size limits, Save As dialog) stay in your browser's extension storage.

See [PRIVACY.md](PRIVACY.md).

## Permissions

- `contextMenus`: the "Save image as" menu on images.
- `downloads`: save the converted file.
- `storage`: your settings.
- `offscreen` (Chrome and Edge): convert images in a hidden extension page.
- Access to a site: only when you save an image from it, and only after you allow it. You can remove sites in your browser's extension settings.

## Known limitations

- Animated GIF and WebP: only the first frame is saved.
- Images created by the page itself (`blob:` URLs) cannot be read yet.
- Sites that block images without their own page as the referrer may refuse the download.
- AVIF takes a moment: about 1-2 seconds for a typical web image, longer for large photos. A "…" on the toolbar button shows that PixelSave is working.
- Chrome on Android and Firefox for Android do not support this kind of extension menu.

## Development

```powershell
pnpm dev          # Chrome with live reload
pnpm test         # unit tests
pnpm e2e          # real saves in Playwright Chromium against a local server
pnpm build        # Chrome, Edge and Firefox
pnpm e2e:edge     # the same in the installed Microsoft Edge
pnpm e2e:firefox  # real saves in the installed Firefox (WebDriver BiDi)
pnpm store:assets # icons and store images from store/icon.svg
pnpm wasm         # rebuild public/avif.wasm from wasm/ (needs Rust + wasm32-unknown-unknown)
```

## License

MIT

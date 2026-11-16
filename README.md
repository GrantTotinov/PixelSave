# PixelSave

Right-click any image and save it as PNG, JPG or WebP. The image is converted on your device: nothing is uploaded, nothing is tracked.

A transparent, open source replacement for "Save image as Type", which was removed from the Chrome Web Store in 2026.

> Screenshots: coming with the first store release.

## Install

Not in the stores yet. To try it:

```powershell
pnpm install
pnpm build:chrome
```

Then open `chrome://extensions`, turn on Developer mode and load `.output/chrome-mv3`.

## How it works

1. Right-click an image and pick **Save image as > PNG, JPG or WebP**.
2. The first time you save from a site, your browser asks you to allow PixelSave on that one site. PixelSave never asks for access to all websites.
3. PixelSave loads the image, converts it in your browser and hands it to your downloads.

Converting also removes metadata such as EXIF and GPS location. Transparent areas become white in JPG.

## Privacy

- No analytics, no tracking, no remote code.
- The only network request is loading the image you picked, from the site it came from.
- Settings (quality, Save As dialog) stay in your browser's extension storage.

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
- AVIF output is planned (Rust/WebAssembly encoder): browsers cannot encode AVIF on their own.
- Chrome on Android and Firefox for Android do not support this kind of extension menu.

## Development

```powershell
pnpm dev          # Chrome with live reload
pnpm test         # unit tests
pnpm e2e          # real saves in Playwright Chromium against a local server
pnpm build        # Chrome, Edge and Firefox
```

## License

MIT

# Contributing

Thanks for helping. PixelSave has one job: saving images in the format you want, on your device. Features outside that scope will likely be declined to keep the extension simple and easy to review.

## Code

- TypeScript with `strict`. Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` before opening a pull request.
- No network requests besides loading the image the user picked. No analytics, remote config or remote code.
- No new dependencies without discussing them in an issue first.
- Bug fixes come as two commits: a test that fails first, then the fix.
- Branch names: `description-issuenumber`, for example `fix-svg-size-12`.
- User-facing text: no em dashes. Use a colon, comma or hyphen.

## Translations

UI strings live in `public/_locales/<locale>/messages.json`. Store limits: name 75 characters, description 132.

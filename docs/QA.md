# Manual QA

Things the e2e script cannot do: a real right-click, the browser's permission prompt, Firefox.
Load the production build (`pnpm build`), not the e2e build.

| Check                                                                                                     | Chrome | Edge | Firefox |
| --------------------------------------------------------------------------------------------------------- | ------ | ---- | ------- |
| Right-click an image: "Save image as" with PNG, JPG, WebP submenu                                         |        |      |         |
| First save from a new site: the browser's permission prompt names only that site                          |        |      |         |
| Prompt appears directly from the menu click (if not: the "Allow and save" window opens instead and works) |        |      |         |
| Denying the prompt: nothing saved, red "!" with a clear tooltip                                           |        |      |         |
| Second save from the same site: no prompt                                                                 |        |      |         |
| Save As dialog shows the suggested name with the new extension                                            |        |      |         |
| Cancelling the Save As dialog: no error badge                                                             |        |      |         |
| "Ask where to save" off: file goes straight to Downloads                                                  |        |      |         |
| Quality slider changes JPG/WebP file size                                                                 |        |      |         |
| WebP image from a CDN to JPG and PNG                                                                      |        |      |         |
| SVG logo to PNG                                                                                           |        |      |         |
| Large photo (10 MB+)                                                                                      |        |      |         |
| Image behind a login (cookies)                                                                            |        |      |         |
| Save As dialog left open for a minute, then saved: file is complete                                       |        |      |         |
| Menu still there after browser restart and after an extension update                                      |        |      |         |
| Clicking the toolbar button opens settings, clears the "!" and settings shows the reason                  |        |      |         |
| Welcome page opens on first install only (not on update)                                                  |        |      |         |
| Settings: "Report a problem" opens a GitHub form with version, browser and language only                  |        |      |         |
| Dark mode settings page                                                                                   |        |      |         |

import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  publicDir: 'public',
  manifest: ({ browser, mode }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // Chrome and Edge convert in an offscreen document: their service worker has no
    // URL.createObjectURL, and data: URLs over 2 MB do not download. Firefox has a background page.
    permissions: [
      'contextMenus',
      'downloads',
      'storage',
      ...(browser === 'firefox' ? [] : ['offscreen']),
    ],
    // Never granted at install: PixelSave asks for one site at a time, the first time
    // the user saves an image from it.
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    // e2e builds read images from the local test server without a permission prompt.
    ...(mode === 'e2e' && { host_permissions: ['http://127.0.0.1/*'] }),
    action: { default_title: '__MSG_extName__' },
    // 'wasm-unsafe-eval' lets extension pages compile the bundled AVIF encoder. It allows
    // WebAssembly only, not eval, and only code shipped inside the extension.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'pixelsave@granttotinov',
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
        // No gecko_android: Firefox for Android has no context menus API.
      },
    }),
  }),
  zip: {
    // AMO rebuilds from the sources zip: it needs the Rust source but not build output.
    excludeSources: ['wasm/target/**', 'store/**', '.playwright-mcp/**'],
  },
});

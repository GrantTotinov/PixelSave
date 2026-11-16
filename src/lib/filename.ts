import type { Format } from './formats';

const FALLBACK = 'image';
const IMAGE_EXTENSION = /\.(png|jpe?g|jfif|pjpeg|webp|avif|gif|bmp|svg|ico|tiff?|heic|heif)$/i;
// Characters Windows, macOS or Linux refuse in a file name, plus control characters.
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u001f\u007f<>:"/\\|?*]+/g;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

function lastSegment(srcUrl: string): string {
  let url: URL;
  try {
    url = new URL(srcUrl);
  } catch {
    return '';
  }
  // data: and blob: URLs carry no file name.
  if (!/^(https?|file):$/.test(url.protocol)) return '';
  const last = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(last);
  } catch {
    return last; // malformed % escape: keep it as it is
  }
}

/** "https://cdn.site/a/photo%201.webp?w=800" + jpg -> "photo 1.jpg". Never empty or unsafe. */
export function fileName(srcUrl: string, format: Format): string {
  let base = lastSegment(srcUrl)
    .replace(IMAGE_EXTENSION, '')
    .replace(UNSAFE, '_')
    .slice(0, 100)
    // Leading or trailing dots and spaces are refused by the downloads API or by Windows.
    .replace(/^[\s.]+|[\s.]+$/g, '');
  if (WINDOWS_RESERVED.test(base)) base = `_${base}`;
  return `${base || FALLBACK}.${format}`;
}

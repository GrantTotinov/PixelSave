import { describe, expect, it } from 'vitest';
import { fileName } from '../src/lib/filename';

describe('fileName', () => {
  it.each([
    ['https://cdn.site/a/photo.webp', 'jpg', 'photo.jpg'],
    ['https://cdn.site/a/photo.WEBP?w=800&h=600#x', 'png', 'photo.png'],
    ['https://cdn.site/a/my%20photo%201.avif', 'webp', 'my photo 1.webp'],
    ['https://cdn.site/a/archive.tar', 'png', 'archive.tar.png'], // only image extensions go
    ['https://cdn.site/a/v1.2.final.jpeg', 'jpg', 'v1.2.final.jpg'],
    ['https://cdn.site/a/', 'png', 'image.png'],
    ['https://cdn.site', 'png', 'image.png'],
    ['data:image/png;base64,iVBORw0KGgo=', 'jpg', 'image.jpg'],
    ['blob:https://site/1234-5678', 'png', 'image.png'],
    ['not a url', 'png', 'image.png'],
    ['https://cdn.site/a%2Fb%5Cc%3A%3F%2A%22%3C%3E%7C.png', 'jpg', 'a_b_c_.jpg'],
    ['https://cdn.site/%00%1Fname.png', 'png', '_name.png'],
    ['https://cdn.site/...hidden...png', 'png', 'hidden.png'],
    ['https://cdn.site/%20%20.png', 'png', 'image.png'],
    ['https://cdn.site/CON.png', 'png', '_CON.png'],
    ['https://cdn.site/lpt1.jpg', 'jpg', '_lpt1.jpg'],
    ['https://cdn.site/console.png', 'png', 'console.png'],
    ['https://cdn.site/bad%E0%A4%A.png', 'png', 'bad%E0%A4%A.png'], // malformed escape stays
    ['https://cdn.site/%E5%86%99%E7%9C%9F.png', 'webp', '写真.webp'],
  ] as const)('%s as %s -> %s', (src, format, expected) => {
    expect(fileName(src, format)).toBe(expected);
  });

  it('cuts long names to 100 characters plus the extension', () => {
    const name = fileName(`https://cdn.site/${'a'.repeat(300)}.png`, 'png');
    expect(name).toBe(`${'a'.repeat(100)}.png`);
  });

  it('never ends the base name with a dot or space after cutting', () => {
    const name = fileName(`https://cdn.site/${'a'.repeat(99)}.%20b.png`, 'jpg');
    expect(name).toBe(`${'a'.repeat(99)}.jpg`);
  });
});

import { encodeAvif } from './avif';
import { fitSize } from './fit';
import { FORMATS, type Format } from './formats';
import type { EncodeOptions } from './settings';

export type ErrorKey =
  'errorPermission' | 'errorFetch' | 'errorDecode' | 'errorEncode' | 'errorGeneric';

/** A failure the user can understand: `key` is the message shown on the toolbar button. */
export class SaveError extends Error {
  constructor(
    readonly key: ErrorKey,
    detail?: string,
  ) {
    super(detail ? `${key}: ${detail}` : key);
  }
}

async function download(src: string): Promise<Blob> {
  let res: Response;
  try {
    // With the cookies the page had, so images behind a login load the same way.
    res = await fetch(src, { credentials: 'include' });
  } catch (err) {
    throw new SaveError('errorFetch', String(err));
  }
  if (!res.ok) throw new SaveError('errorFetch', `HTTP ${res.status}`);
  return res.blob();
}

/** SVG and anything else createImageBitmap refuses, decoded by an <img>. Needs a DOM. */
async function decodeWithImg(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('no size');
    return img;
  } catch (err) {
    throw new SaveError('errorDecode', `${blob.type}: ${String(err)}`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Scale factor so the longest side is at most maxSide (never enlarges). */
export const scaleFor = (width: number, height: number, maxSide: number): number =>
  maxSide > 0 ? Math.min(1, maxSide / Math.max(width, height)) : 1;

/**
 * Downloads `src` and encodes it again as `format`. Runs in a page with a DOM: the offscreen
 * document in Chrome and Edge, the background page in Firefox. Re-encoding drops all metadata
 * (EXIF, GPS); createImageBitmap applies the EXIF orientation first.
 */
export async function convertImage(
  src: string,
  format: Format,
  { quality, maxKB, maxSide }: EncodeOptions,
): Promise<Blob> {
  const blob = await download(src);
  const image = await createImageBitmap(blob).catch(() => decodeWithImg(blob));
  const [w, h] =
    image instanceof ImageBitmap
      ? [image.width, image.height]
      : [image.naturalWidth, image.naturalHeight];
  const scale = scaleFor(w, h, maxSide);
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  let canvas: OffscreenCanvas;
  let ctx: OffscreenCanvasRenderingContext2D;
  try {
    canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2d context');
    ctx = context;
    if (format === 'jpg') {
      // JPG has no transparency. Without this, transparent pixels turn black.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, width, height);
  } catch (err) {
    throw new SaveError('errorEncode', `${width}x${height}: ${String(err)}`);
  } finally {
    if (image instanceof ImageBitmap) image.close();
  }

  const type = FORMATS[format];
  const encode = async (q: number): Promise<Blob> => {
    let out: Blob;
    try {
      out =
        format === 'avif'
          ? await encodeAvif(ctx.getImageData(0, 0, width, height), q)
          : await canvas.convertToBlob({ type, quality: q / 100 });
    } catch (err) {
      throw new SaveError('errorEncode', `${type} ${width}x${height}: ${String(err)}`);
    }
    // Browsers quietly return PNG for types they cannot encode (Chrome does this for AVIF).
    if (out.type !== type) throw new SaveError('errorEncode', `asked for ${type}, got ${out.type}`);
    return out;
  };
  return format !== 'png' && maxKB > 0 ? fitSize(encode, quality, maxKB * 1024) : encode(quality);
}

/** A blob: URL the downloads API can read. Freed after a while so memory does not pile up. */
export function objectUrl(blob: Blob): string {
  const url = URL.createObjectURL(blob);
  // ponytail: fixed delay. A Save As dialog left open longer than this loses the file in
  // Firefox (it reads the URL after the dialog). Revoke on downloads.onChanged if that shows up.
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
  return url;
}

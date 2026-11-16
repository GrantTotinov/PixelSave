/**
 * The highest quality (up to `max`) whose file fits in `limit` bytes, by binary search over
 * 1..max: about 8 encodes. If even quality 1 is too big, returns the smallest file it made.
 */
export async function fitSize(
  encode: (quality: number) => Promise<Blob>,
  max: number,
  limit: number,
): Promise<Blob> {
  const first = await encode(max);
  if (first.size <= limit) return first;
  let best: Blob | undefined;
  let smallest = first;
  let lo = 1;
  let hi = max - 1;
  while (lo <= hi) {
    const quality = (lo + hi) >> 1;
    const blob = await encode(quality);
    if (blob.size <= limit) {
      best = blob;
      lo = quality + 1;
    } else {
      if (blob.size < smallest.size) smallest = blob;
      hi = quality - 1;
    }
  }
  return best ?? smallest;
}

export const FORMATS = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;
export type Format = keyof typeof FORMATS;

/** Menu labels. Format names are the same in every language. */
export const LABELS: Record<Format, string> = { png: 'PNG', jpg: 'JPG', webp: 'WebP' };

// Object.hasOwn, not `in`: "toString" in FORMATS is true.
export const isFormat = (value: unknown): value is Format =>
  typeof value === 'string' && Object.hasOwn(FORMATS, value);

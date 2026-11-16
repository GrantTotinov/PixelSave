import type { ErrorKey } from './convert';
import type { Format } from './formats';
import type { EncodeOptions } from './settings';

export type Message =
  /** Allow window -> background, after the user granted access to the site. */
  | { type: 'save'; src: string; format: Format }
  /** Background -> offscreen document (Chrome and Edge only). */
  | { type: 'convert'; src: string; format: Format; options: EncodeOptions };

export type ConvertReply = { url: string } | { error: ErrorKey };

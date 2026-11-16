import type { ErrorKey } from './convert';
import type { Format } from './formats';

export type Message =
  /** Allow window -> background, after the user granted access to the site. */
  | { type: 'save'; src: string; format: Format }
  /** Background -> offscreen document (Chrome and Edge only). */
  | { type: 'convert'; src: string; format: Format; quality: number };

export type ConvertReply = { url: string } | { error: ErrorKey };

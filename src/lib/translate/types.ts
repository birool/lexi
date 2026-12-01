export type Kind = 'word' | 'phrase' | 'sentence';

/** Shape consumed by the reader's dictionary card. */
export interface LookupResult {
  lemma?: string;
  ipa?: string;
  pos?: string;
  form?: string;
  tr: string;
  context?: string;
  meanings?: { pos: string; tr: string }[];
  example?: string;
  words?: { w: string; tr: string }[];
  source: 'dict' | 'google' | 'ai';
  cached?: boolean;
}

export class LookupError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

// src\lib\translate\text.ts
import { createHash } from 'node:crypto';
import type { Kind } from './types';

export const hash = (...parts: string[]) => createHash('sha256').update(parts.join('\u0000')).digest('hex');

export const kindOf = (t: string): Kind => {
  const n = t.trim().split(/\s+/).length;
  return n === 1 ? 'word' : n <= 6 ? 'phrase' : 'sentence';
};

/** Words and phrases are cached case-insensitively and without edge punctuation; sentences are kept as written. */
export function normalize(text: string): { text: string; kind: Kind } {
  const t = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (kindOf(t) === 'sentence') return { text: t, kind: 'sentence' };
  const cleaned = t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
  return { text: cleaned, kind: kindOf(cleaned || t) };
}

export function normalizeLocale(l: string): string {
  const s = l.trim().replace('_', '-');
  if (!s || s.toLowerCase() === 'auto') return 'auto';
  const [lang, region] = s.split('-');
  return region ? `${lang.toLowerCase()}-${region.toUpperCase()}` : lang.toLowerCase();
}

/** Plain-English suffix stripping, used only when the dictionary has no form table entry. */
export function candidates(w: string): string[] {
  const c = new Set<string>([w]);
  const last = (s: string) => s[s.length - 1];
  const dbl = (b: string) => b.length > 2 && last(b) === b[b.length - 2];
  if (w.length > 3) {
    if (w.endsWith('ies')) c.add(w.slice(0, -3) + 'y');
    if (w.endsWith('es')) c.add(w.slice(0, -2));
    if (w.endsWith('s')) c.add(w.slice(0, -1));
    if (w.endsWith('ied')) c.add(w.slice(0, -3) + 'y');
    if (w.endsWith('ed')) {
      const b = w.slice(0, -2);
      c.add(b); c.add(w.slice(0, -1));
      if (dbl(b)) c.add(b.slice(0, -1));
    }
    if (w.endsWith('ing')) {
      const b = w.slice(0, -3);
      c.add(b); c.add(b + 'e');
      if (dbl(b)) c.add(b.slice(0, -1));
    }
    if (w.endsWith('ly')) c.add(w.slice(0, -2));
  }
  return [...c];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Turkish is agglutinative, so we match a stem prefix: does this candidate translation
 * (e.g. "hızlandırmak") appear, inflected, in the Turkish sentence ("... hızlandı")?
 */
export function inSentence(candidate: string, sentence: string): boolean {
  const w = candidate.toLowerCase().replace(/(mak|mek)$/, '').trim();
  if (w.length < 3) return false;
  const prefix = w.slice(0, Math.max(4, Math.ceil(w.length * 0.6)));
  return new RegExp('(^|[^\\p{L}])' + escapeRe(prefix), 'iu').test(sentence);
}

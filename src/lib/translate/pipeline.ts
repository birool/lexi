// src\lib\translate\pipeline.ts
import { getPrisma } from '@/lib/db';
import { getProvider } from '@/lib/ai';
import { dictLookup } from './dictionary';
import { googleTranslate } from './google';
import { buildPrompt } from './prompts';
import { hash, inSentence, normalize, normalizeLocale } from './text';
import { Kind, LookupError, LookupResult } from './types';

export interface LookupInput {
  text: string;
  ctx?: string;
  mode?: 'auto' | 'ai';
}

const inflight = new Map<string, Promise<LookupResult>>();

/**
 * 1. saved copy in the database  ->  2. offline dictionary  ->  3. Google (then saved).
 * The base result is context-free, so it is cached per text; the sentence-aware step runs on top of it.
 * mode "ai" skips all of that and asks the AI provider for a meaning that fits the sentence.
 */
export async function lookup(i: LookupInput): Promise<LookupResult> {
  const src = normalizeLocale(process.env.TRANSLATE_SRC || 'en');
  const dst = normalizeLocale(process.env.TRANSLATE_DST || 'tr');
  const { text, kind } = normalize(i.text);
  if (!text) throw new LookupError('Nothing to translate', 400);
  if (text.length > (kind === 'sentence' ? 1000 : 120)) throw new LookupError('Text is too long', 413);
  const ctx = (i.ctx ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);

  if (i.mode === 'ai') return aiLookup(text, kind, ctx, src, dst);

  return baseLookup(text, kind, src, dst);

  // let result = await baseLookup(text, kind, src, dst);
  // if (kind !== 'sentence' && ctx && ctx.toLowerCase() !== text) {
  //   result = await withContext(result, ctx, src, dst).catch(() => result); // context is a bonus, never a failure
  // }
  // return result;
}

async function readSaved(src: string, dst: string, h: string): Promise<LookupResult | null> {
  const prisma = await getPrisma();
  const hit = await prisma.translation.findUnique({ where: { srcLang_dstLang_textHash: { srcLang: src, dstLang: dst, textHash: h } } });
  if (!hit) return null;
  void prisma.translation.update({ where: { id: hit.id }, data: { hits: { increment: 1 } } }).catch(() => undefined);
  return { ...(hit.data as unknown as LookupResult), cached: true };
}

async function save(src: string, dst: string, kind: Kind, h: string, text: string, r: LookupResult) {
  const prisma = await getPrisma();
  await prisma.translation
    .create({ data: { srcLang: src, dstLang: dst, kind, textHash: h, text: text.slice(0, 500), data: r as object, source: r.source } })
    .catch(() => undefined); // a concurrent request may already have saved it
}



async function baseLookup(
  text: string,
  kind: Kind,
  src: string,
  dst: string
): Promise<LookupResult> {
  const h = hash(src, dst, text);

  // 1. Offline dictionary first for individual English words.
  if (kind === 'word' && src === 'en' && dst === 'tr') {
    const dictionaryResult = await dictLookup(text).catch((error) => {
      console.error('[DICTIONARY LOOKUP ERROR]', error);
      return null;
    });

    if (dictionaryResult) return dictionaryResult;
  }

  // 2. Previously saved translations.
  const saved = await readSaved(src, dst, h);
  if (saved) return saved;

  // 3. Google Translate fallback.
  let p = inflight.get(h);

  if (!p) {
    p = fromGoogle(text, kind, src, dst, h).finally(() =>
      inflight.delete(h)
    );

    inflight.set(h, p);
  }

  return p;
}


async function fromGoogle(text: string, kind: Kind, src: string, dst: string, h: string): Promise<LookupResult> {
  const g = await googleTranslate(text, src, dst, kind === 'word');
  const r: LookupResult = { lemma: kind === 'sentence' ? undefined : text, tr: g.tr, source: 'google' };
  if (kind === 'word' && g.alts.length) {
    const seen = new Set<string>();
    const all = [g.tr, ...g.alts[0].tr].filter((t) => !seen.has(t.toLowerCase()) && (seen.add(t.toLowerCase()), true));
    r.tr = all.slice(0, 4).join(', ');
    r.pos = g.alts[0].pos;
    r.meanings = g.alts.slice(1).map((a) => ({ pos: a.pos, tr: a.tr.slice(0, 3).join(', ') }));
  }
  if (kind === 'sentence') r.pos = 'sentence';
  await save(src, dst, kind, h, text, r);
  return r;
}

/** Translate the whole sentence (cached) and use it to put the fitting meaning first. */
async function withContext(r: LookupResult, ctx: string, src: string, dst: string): Promise<LookupResult> {
  const sent = await baseLookup(ctx, 'sentence', src, dst);
  const out: LookupResult = { ...r, context: `In this sentence: ${sent.tr}` };
  const cand = r.tr.split(/\s*[,;]\s*/).filter(Boolean);
  if (dst === 'tr' && cand.length > 1) {
    const hits = cand.filter((c) => inSentence(c, sent.tr));
    if (hits.length) out.tr = [...hits, ...cand.filter((c) => !hits.includes(c))].join(', ');
  }
  return out;
}

async function aiLookup(text: string, kind: Kind, ctx: string, src: string, dst: string): Promise<LookupResult> {
  const h = hash('ai', src, dst, text, ctx);
  const saved = await readSaved(src, dst, h);
  if (saved) return saved;
  const raw = (await getProvider().json(buildPrompt(kind, text, ctx), { tier: kind === 'sentence' ? 'default' : 'quick' })) as Partial<LookupResult>;
  if (typeof raw.tr !== 'string' || !raw.tr) throw new LookupError('The AI response was incomplete');
  const r: LookupResult = { ...raw, tr: raw.tr, source: 'ai' };
  await save(src, dst, kind, h, text, r);
  return r;
}

// src\lib\translate\dictionary.ts
import { getPrisma } from '@/lib/db';
import { candidates } from './text';
import type { LookupResult } from './types';

type Sense = { gloss: string; tr: string[] };
const NOISE = new Set(['table-tags', 'inflection-template', 'canonical']);



const entriesFor = (prisma: Awaited<ReturnType<typeof getPrisma>>, word: string) =>
  prisma.dictEntry.findMany({
    where: { word },
    orderBy: { id: 'asc' },
    take: 20,
  });

/** Offline English->Turkish lookup. Returns null when the word (or its lemma) isn't in the dictionary. */
export async function dictLookup(word: string): Promise<LookupResult | null> {
  const prisma = await getPrisma();
  let rows = await entriesFor(prisma, word);
  let lemma = word;
  let form = '';

  
  if (!rows.length) {
    // 1) the imported inflection table ("accelerated" -> "accelerate", past participle)
    for (const f of await prisma.dictForm.findMany({ where: { form: word }, take: 5 })) {
      rows = await entriesFor(prisma, f.lemma);
      if (rows.length) {
        lemma = f.lemma;
        form = (f.tags ?? '').split(' ').filter((t) => t && !NOISE.has(t)).join(' ').slice(0, 40);
        break;
      }
    }
  }
  if (!rows.length) {
    // 2) suffix-stripping fallback
    for (const c of candidates(word).slice(1)) {
      rows = await entriesFor(prisma, c);
      if (rows.length) { lemma = c; break; }
    }
  }
  if (!rows.length) return null;

  const groups = new Map<string, { tr: Set<string>; ipa?: string; example?: string }>();
  for (const r of rows) {
    const g = groups.get(r.pos) ?? { tr: new Set<string>() };
    for (const s of (r.senses as unknown as Sense[]) ?? []) for (const t of s.tr ?? []) g.tr.add(t);
    g.ipa ??= r.ipa ?? undefined;
    g.example ??= r.example ?? undefined;
    groups.set(r.pos, g);
  }
  const list = [...groups]
    .map(([pos, g]) => ({ pos, tr: [...g.tr].slice(0, 6), ipa: g.ipa, example: g.example }))
    .filter((x) => x.tr.length);
  if (!list.length) return null;

  const [main, ...rest] = list;
  return {
    lemma,
    ipa: list.find((x) => x.ipa)?.ipa,
    pos: main.pos,
    form,
    tr: main.tr.slice(0, 4).join(', '),
    meanings: rest.map((x) => ({ pos: x.pos, tr: x.tr.slice(0, 3).join(', ') })),
    example: list.find((x) => x.example)?.example,
    source: 'dict',
  };
}

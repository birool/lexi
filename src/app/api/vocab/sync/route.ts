// src\app\api\vocab\sync\route.ts

import { getPrisma } from '@/lib/db';
import { json, unauthorized, userId } from '@/lib/session';

type Item = {
  word?: unknown;
  tr?: unknown;
  ipa?: unknown;
  pos?: unknown;
  example?: unknown;
  doc?: unknown;
  page?: unknown;
  date?: unknown;
  learned?: unknown;
  note?: unknown;
  due?: unknown;
  interval?: unknown;
};

const str = (v: unknown, n: number) =>
  typeof v === 'string' ? v.slice(0, n) : null;

const date = (v: unknown) => {
  const d = new Date(Number(v));
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

export async function POST(req: Request) {
  const uid = await userId();
  if (!uid) return unauthorized();

  const body = await req.json().catch(() => null) as { items?: Item[] } | null;

  if (!body || !Array.isArray(body.items) || body.items.length > 5000) {
    return json({ error: 'Bad input' }, 400);
  }

  const prisma = await getPrisma();

  const rows = body.items
    .map((i) => ({
      i,
      word: str(i.word, 255)?.trim().toLowerCase(),
    }))
    .filter((r): r is { i: Item; word: string } => !!r.word);

  const unique = [...new Map(rows.map((r) => [r.word, r])).values()];
  const incomingWords = unique.map((r) => r.word);

  const existing = await prisma.vocabItem.findMany({
    where: { userId: uid },
  });

  const existingByWord = new Map(existing.map((v) => [v.word, v]));

  const toCreate: Array<{
    userId: string;
    word: string;
    createdAt: Date;
    translation: string;
    ipa: string | null;
    pos: string | null;
    example: string | null;
    docTitle: string | null;
    page: number | null;
    note: string | null;
    learned: boolean;
    dueAt: Date;
    intervalDays: number;
  }> = [];

  const toUpdate: Array<{
    id: string;
    data: {
      translation: string;
      ipa: string | null;
      pos: string | null;
      example: string | null;
      docTitle: string | null;
      page: number | null;
      note: string | null;
      learned: boolean;
      dueAt: Date;
      intervalDays: number;
    };
  }> = [];

  for (const { i, word } of unique) {
    const data = {
      translation: str(i.tr, 4000) ?? '',
      ipa: str(i.ipa, 255),
      pos: str(i.pos, 64),
      example: str(i.example, 4000),
      docTitle: str(i.doc, 500),
      page: Number.isFinite(Number(i.page))
        ? Math.floor(Number(i.page))
        : null,
      note: str(i.note, 4000),
      learned: i.learned === true,
      dueAt: date(i.due),
      intervalDays: Math.max(0, Math.floor(Number(i.interval) || 0)),
    };

    const previous = existingByWord.get(word);

    if (!previous) {
      toCreate.push({
        userId: uid,
        word,
        createdAt: date(i.date),
        ...data,
      });
      continue;
    }

    const changed =
      previous.translation !== data.translation ||
      previous.ipa !== data.ipa ||
      previous.pos !== data.pos ||
      previous.example !== data.example ||
      previous.docTitle !== data.docTitle ||
      previous.page !== data.page ||
      previous.note !== data.note ||
      previous.learned !== data.learned ||
      previous.dueAt.getTime() !== data.dueAt.getTime() ||
      previous.intervalDays !== data.intervalDays;

    if (changed) {
      toUpdate.push({ id: previous.id, data });
    }
  }

  const incomingSet = new Set(incomingWords);
  const toDelete = existing.filter((v) => !incomingSet.has(v.word));

  // D1 batch writes are deliberately kept in small groups.
  const BATCH_SIZE = 50;

  for (let i = 0; i < toCreate.length; i += BATCH_SIZE) {
    const batch = toCreate.slice(i, i + BATCH_SIZE);
    for (const item of batch) {
      await prisma.vocabItem.create({ data: item });
    }
  }

  for (let i = 0; i < toUpdate.length; i += BATCH_SIZE) {
    const batch = toUpdate.slice(i, i + BATCH_SIZE);
    for (const item of batch) {
      await prisma.vocabItem.update({
        where: { id: item.id },
        data: item.data,
      });
    }
  }

  for (let i = 0; i < toDelete.length; i += BATCH_SIZE) {
    const batch = toDelete.slice(i, i + BATCH_SIZE);
    for (const item of batch) {
      await prisma.vocabItem.delete({
        where: { id: item.id },
      });
    }
  }

  return json({
    ok: true,
    count: unique.length,
    created: toCreate.length,
    updated: toUpdate.length,
    deleted: toDelete.length,
  });
}

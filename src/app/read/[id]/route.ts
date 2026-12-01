
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getPrisma } from '@/lib/db';
import { readerHtml } from '@/lib/readerHtml';
import { userId } from '@/lib/session';

export const dynamic = 'force-dynamic';

const html = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'private, no-store',
    },
  });

type DocRow = {
  id: string;
  title: string;
  pageCount: number;
  progressPage: number | null;
  progressFrac: number | null;
};

type VocabRow = {
  word: string;
  translation: string;
  ipa: string | null;
  pos: string | null;
  example: string | null;
  docTitle: string | null;
  page: number | null;
  createdAt: string | number;
  learned: number | boolean;
  note: string | null;
  dueAt: string | number;
  intervalDays: number;
};

function toTimestamp(value: string | number): number {
  if (typeof value === 'number') return value;
  const numeric = Number(value);
  return Number.isFinite(numeric) && value.trim() !== ''
    ? numeric
    : Date.parse(value);
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const uid = await userId();
  const { id } = await params;

  if (!uid) {
    return Response.redirect(new URL('/login', req.url), 302);
  }

  let doc: {
    id: string;
    title: string;
    pageCount: number;
    progress: { page: number; frac: number }[];
  } | null;

  let vocab: {
    word: string;
    translation: string;
    ipa: string | null;
    pos: string | null;
    example: string | null;
    docTitle: string | null;
    page: number | null;
    createdAt: number;
    learned: boolean;
    note: string | null;
    dueAt: number;
    intervalDays: number;
  }[];

  if (
    process.env.NODE_ENV === 'development' ||
    process.env.USE_MYSQL === 'true'
  ) {
    const prisma = await getPrisma();

    const [mysqlDoc, mysqlVocab] = await Promise.all([
      prisma.document.findFirst({
        where: { id, userId: uid },
        include: {
          progress: { where: { userId: uid } },
        },
      }),
      prisma.vocabItem.findMany({
        where: { userId: uid },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    doc = mysqlDoc;
    vocab = mysqlVocab.map((v) => ({
      ...v,
      createdAt: v.createdAt.getTime(),
      dueAt: v.dueAt.getTime(),
    }));
  } else {
    const { env } = await getCloudflareContext({ async: true });

    const [docResult, vocabResult] = await Promise.all([
      env.DB.prepare(`
        SELECT
          d.id,
          d.title,
          d.pageCount,
          p.page AS progressPage,
          p.frac AS progressFrac
        FROM Document d
        LEFT JOIN ReadingProgress p
          ON p.documentId = d.id
          AND p.userId = d.userId
        WHERE d.id = ? AND d.userId = ?
        LIMIT 1
      `)
        .bind(id, uid)
        .first<DocRow>(),

      env.DB.prepare(`
        SELECT
          word, translation, ipa, pos, example,
          docTitle, page, createdAt, learned,
          note, dueAt, intervalDays
        FROM VocabItem
        WHERE userId = ?
        ORDER BY createdAt DESC
      `)
        .bind(uid)
        .all<VocabRow>(),
    ]);

    doc = docResult
      ? {
          id: docResult.id,
          title: docResult.title,
          pageCount: docResult.pageCount,
          progress:
            docResult.progressPage !== null
              ? [{
                  page: docResult.progressPage,
                  frac: docResult.progressFrac ?? 0,
                }]
              : [],
        }
      : null;

    vocab = vocabResult.results.map((v) => ({
      word: v.word,
      translation: v.translation,
      ipa: v.ipa,
      pos: v.pos,
      example: v.example,
      docTitle: v.docTitle,
      page: v.page,
      createdAt: toTimestamp(v.createdAt),
      learned: Boolean(v.learned),
      note: v.note,
      dueAt: toTimestamp(v.dueAt),
      intervalDays: v.intervalDays,
    }));
  }

  if (!doc) {
    return html(
      '<!DOCTYPE html><meta charset="utf-8"><p style="font-family:system-ui;padding:2rem">Document not found. <a href="/">Back to library</a></p>',
      404
    );
  }

  const pr = doc.progress[0];

  return html(
    readerHtml(
      {
        docId: doc.id,
        docs: {
          [doc.id]: {
            title: doc.title,
            pages: doc.pageCount,
            page: pr?.page ?? 1,
            frac: pr?.frac ?? 0,
            ts: Date.now(),
          },
        },
        vocab: vocab.map((v) => ({
          word: v.word,
          tr: v.translation,
          ipa: v.ipa ?? '',
          pos: v.pos ?? '',
          example: v.example ?? '',
          doc: v.docTitle ?? '',
          page: v.page ?? 1,
          date: v.createdAt,
          learned: v.learned,
          note: v.note ?? '',
          due: v.dueAt,
          interval: v.intervalDays,
        })),
      },
      doc.title
    )
  );
}

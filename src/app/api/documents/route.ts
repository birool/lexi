// src\app\api\documents\route.ts

import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getPrisma } from '@/lib/db';
import { json, unauthorized, userId } from '@/lib/session';

export const dynamic = 'force-dynamic';

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 50);

const useMySQL =
  process.env.NODE_ENV === 'development' ||
  process.env.USE_MYSQL === 'true';

function clean(value: unknown, maxLength: number): string {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, maxLength)
    : '';
}

type DocumentRow = {
  id: string;
  title: string;
  author: string | null;
  pageCount: number;
  sizeBytes: number;
  page: number | null;
  frac: number | null;
};

export async function GET() {
  const uid = await userId();
  if (!uid) return unauthorized();

  if (useMySQL) {
    const prisma = await getPrisma();

    const docs = await prisma.document.findMany({
      where: { userId: uid },
      orderBy: { updatedAt: 'desc' },
      include: {
        progress: { where: { userId: uid } },
      },
    });

    return json(docs.map((d) => ({
      id: d.id,
      title: d.title,
      author: d.author,
      pageCount: d.pageCount,
      sizeBytes: d.sizeBytes,
      page: d.progress[0]?.page ?? 1,
      frac: d.progress[0]?.frac ?? 0,
    })));
  }

  const { env } = await getCloudflareContext({ async: true });

  const result = await env.DB.prepare(`
    SELECT
      d.id,
      d.title,
      d.author,
      d.pageCount,
      d.sizeBytes,
      p.page,
      p.frac
    FROM Document d
    LEFT JOIN ReadingProgress p
      ON p.documentId = d.id
      AND p.userId = d.userId
    WHERE d.userId = ?
    ORDER BY d.updatedAt DESC
  `)
    .bind(uid)
    .all<DocumentRow>();

  return json(result.results.map((d) => ({
    id: d.id,
    title: d.title,
    author: d.author,
    pageCount: d.pageCount,
    sizeBytes: d.sizeBytes,
    page: d.page ?? 1,
    frac: d.frac ?? 0,
  })));
}

export async function POST(req: Request) {
  const uid = await userId();
  if (!uid) return unauthorized();

  const body = await req.json().catch(() => null);

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'Invalid document data' }, 400);
  }

  const data = body as Record<string, unknown>;

  const id = clean(data.id, 36);
  const title = clean(data.title, 500) || 'Untitled';
  const author = clean(data.author, 500) || null;
  const pages = Number(data.pages);
  const sizeBytes = Number(data.sizeBytes);
  const sha256 = clean(data.sha256, 64).toLowerCase();

  if (
    !/^[0-9a-f-]{36}$/i.test(id) ||
    !Number.isInteger(pages) ||
    pages < 1 ||
    pages > 20000 ||
    !Number.isSafeInteger(sizeBytes) ||
    sizeBytes < 1 ||
    sizeBytes > MAX_UPLOAD_MB * 1024 * 1024 ||
    !/^[0-9a-f]{64}$/.test(sha256)
  ) {
    return json({ error: 'Invalid document metadata' }, 400);
  }

  if (useMySQL) {
    const prisma = await getPrisma();

    const duplicate = await prisma.document.findFirst({
      where: { userId: uid, sha256 },
      select: { id: true },
    });

    if (duplicate) {
      return json({
        error: 'That PDF is already in your library',
        id: duplicate.id,
      }, 409);
    }

    await prisma.document.create({
      data: {
        id,
        userId: uid,
        title,
        author,
        pageCount: pages,
        sizeBytes,
        sha256,
      },
    });

    return json({ id }, 201);
  }

  const { env } = await getCloudflareContext({ async: true });

  const duplicate = await env.DB.prepare(`
    SELECT id FROM Document
    WHERE userId = ? AND sha256 = ?
    LIMIT 1
  `)
    .bind(uid, sha256)
    .first<{ id: string }>();

  if (duplicate) {
    return json({
      error: 'That PDF is already in your library',
      id: duplicate.id,
    }, 409);
  }

  const now = new Date().toISOString();

  try {
    await env.DB.prepare(`
      INSERT INTO Document (
        id, userId, title, author, pageCount, sizeBytes,
        sha256, language, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'en', ?, ?)
    `)
      .bind(
        id,
        uid,
        title,
        author,
        pages,
        sizeBytes,
        sha256,
        now,
        now
      )
      .run();
  } catch (error) {
    console.error('[DOCUMENT CREATE ERROR]', error);

    // Handle a duplicate created by a simultaneous request.
    const existing = await env.DB.prepare(`
      SELECT id FROM Document
      WHERE userId = ? AND sha256 = ?
      LIMIT 1
    `)
      .bind(uid, sha256)
      .first<{ id: string }>();

    if (existing) {
      return json({
        error: 'That PDF is already in your library',
        id: existing.id,
      }, 409);
    }

    return json({ error: 'Could not save document metadata' }, 500);
  }

  return json({ id }, 201);
}

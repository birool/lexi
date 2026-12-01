
import { getPrisma } from '@/lib/db';
import { json, unauthorized, userId } from '@/lib/session';

export const dynamic = 'force-dynamic';

async function save(req: Request, id: string) {
  const uid = await userId();
  if (!uid) return unauthorized();

  const b = await req.json().catch(() => null) as {
    page?: number;
    frac?: number;
  } | null;

  if (
    !b ||
    !Number.isInteger(b.page) ||
    b.page! < 1 ||
    b.page! > 20000 ||
    typeof b.frac !== 'number' ||
    !Number.isFinite(b.frac)
  ) {
    return json({ error: 'Invalid progress' }, 400);
  }

  const prisma = await getPrisma();

  const doc = await prisma.document.findFirst({
    where: { id, userId: uid },
    select: { id: true },
  });

  if (!doc) return json({ error: 'Not found' }, 404);

  const data = {
    page: b.page!,
    frac: Math.max(0, Math.min(1, b.frac)),
  };

  await prisma.readingProgress.upsert({
    where: {
      userId_documentId: {
        userId: uid,
        documentId: id,
      },
    },
    create: {
      userId: uid,
      documentId: id,
      ...data,
    },
    update: data,
  });

  await prisma.document.update({
    where: { id },
    data: { updatedAt: new Date() },
  });

  return json({ ok: true });
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return save(req, id);
}

export const POST = PUT;

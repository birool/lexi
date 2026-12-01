// src\app\api\documents\[id]\route.ts


import { getPrisma } from '@/lib/db';
import { json, unauthorized, userId } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const uid = await userId();

  if (!uid) return unauthorized();

  const prisma = await getPrisma();

  const doc = await prisma.document.findFirst({
    where: { id, userId: uid },
    select: { id: true },
  });

  if (!doc) return json({ error: 'Not found' }, 404);

  await prisma.document.delete({
    where: { id: doc.id },
  });

  return json({ ok: true });
}

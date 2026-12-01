// src\app\api\vocab\[id]\route.ts
import { getPrisma } from '@/lib/db';
import { json, unauthorized, userId } from '@/lib/session';

export const runtime = 'nodejs';

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const uid = await userId();
  if (!uid) return unauthorized();
  const prisma = await getPrisma();
  const b = (await req.json().catch(() => null)) as { learned?: boolean; note?: string } | null;
  const data: { learned?: boolean; note?: string } = {};
  if (typeof b?.learned === 'boolean') data.learned = b.learned;
  if (typeof b?.note === 'string') data.note = b.note.slice(0, 4000);
  const r = await prisma.vocabItem.updateMany({ where: { id, userId: uid }, data });
  return r.count ? json({ ok: true }) : json({ error: 'Not found' }, 404);
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const uid = await userId();
  if (!uid) return unauthorized();
  const prisma = await getPrisma();
  await prisma.vocabItem.deleteMany({ where: { id, userId: uid } });
  return json({ ok: true });
}

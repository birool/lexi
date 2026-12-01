// src\app\api\vocab\route.ts
// import { prisma } from '@/lib/db';
import { getPrisma } from '@/lib/db';
import { json, unauthorized, userId } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const uid = await userId();
  if (!uid) return unauthorized();
  const prisma = await getPrisma();
  const items = await prisma.vocabItem.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' } });
  return json(items);
}

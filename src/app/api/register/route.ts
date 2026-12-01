// src\app\api\register\route.ts

import bcrypt from 'bcryptjs';
import { getPrisma } from '@/lib/db';
import { json } from '@/lib/session';
import { rateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

  if (!rateLimit(`register:${ip}`, 10, 3_600_000)) {
    return json({ error: 'Too many attempts, try later' }, 429);
  }

  const body = (await req.json().catch(() => null)) as {
    email?: string;
    password?: string;
    name?: string;
  } | null;

  const email = body?.email?.trim().toLowerCase() ?? '';
  const password = body?.password ?? '';
  const name = body?.name?.trim().slice(0, 100) || null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
    return json({ error: 'Enter a valid email' }, 400);
  }

  if (password.length < 8 || password.length > 200) {
    return json(
      { error: 'Password must be at least 8 characters' },
      400
    );
  }

  const prisma = await getPrisma();

  if (await prisma.user.findUnique({ where: { email } })) {
    return json({ error: 'That email is already registered' }, 409);
  }

  const passwordHash = await bcrypt.hash(password, 11);

  await prisma.user.create({
    data: { email, name, passwordHash },
  });

  return json({ ok: true }, 201);
}

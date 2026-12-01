import { getServerSession } from 'next-auth';
import { authOptions } from './auth';

export async function userId(): Promise<string | null> {
  const s = await getServerSession(authOptions);
  return s?.user?.id ?? null;
}

export function json(body: unknown, status = 200, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

export const unauthorized = () => json({ error: 'Unauthorized' }, 401);

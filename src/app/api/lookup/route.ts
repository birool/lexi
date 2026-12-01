// src\app\api\lookup\route.ts
import { AIError } from '@/lib/ai';
import { json, unauthorized, userId } from '@/lib/session';
import { rateLimit } from '@/lib/rateLimit';
import { lookup } from '@/lib/translate/pipeline';
import { LookupError } from '@/lib/translate/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const uid = await userId();
  if (!uid) return unauthorized();
  const debugBody = await req.clone().json().catch(() => null) as { text?: unknown } | null;

  console.log('[LOOKUP REQUEST]', { user: uid.slice(0, 8) }, {
    text: typeof debugBody?.text === 'string' ? debugBody.text : undefined,
  });
  
  if (!rateLimit(`lookup:${uid}`, Number(process.env.LOOKUP_RATE_LIMIT_PER_MINUTE || 120))) {
  console.warn('[429 SOURCE] Application lookup rate limit', {
    user: uid.slice(0, 8),
    limit: Number(process.env.LOOKUP_RATE_LIMIT_PER_MINUTE || 120),
  });

  return json({ error: 'Application rate limit exceeded' }, 429);
}
  const b = (await req.json().catch(() => null)) as { text?: unknown; ctx?: unknown; mode?: unknown } | null;
  if (typeof b?.text !== 'string') return json({ error: 'Bad input' }, 400);
  const mode = b.mode === 'ai' ? 'ai' : 'auto';
  if (mode === 'ai' && !rateLimit(`lookup-ai:${uid}`, Number(process.env.AI_RATE_LIMIT_PER_MINUTE || 40))) {
    return json({ error: 'Too many AI requests' }, 429);
  }
  try {
    const result = await lookup({ text: b.text, ctx: typeof b.ctx === 'string' ? b.ctx : '', mode });
    return json({ result });
  } catch (e) {
  if (e instanceof LookupError || e instanceof AIError) {
    console.error('[LOOKUP ERROR]', {
      status: e.status,
      message: e.message,
    });

    return json({ error: e.message }, e.status);
  }

  console.error('[LOOKUP UNEXPECTED ERROR]', e);
  return json({ error: 'Lookup failed' }, 500);
}
}

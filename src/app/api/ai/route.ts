import { AIError, getProvider } from '@/lib/ai';
import { json, unauthorized, userId } from '@/lib/session';
import { rateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Used only to read text inside images (reader "Read text in image"). Translation goes through /api/lookup.
// Other prompts are refused so this can't be used as a general-purpose LLM proxy.
const OCR_PREFIX = 'Transcribe every line of readable text';

export async function POST(req: Request) {
  const uid = await userId();
  if (!uid) return unauthorized();
  if (!rateLimit(`ai:${uid}`, Number(process.env.AI_RATE_LIMIT_PER_MINUTE || 40))) return json({ error: 'Too many requests' }, 429);

  const b = (await req.json().catch(() => null)) as { prompt?: unknown; images?: unknown } | null;
  const prompt = typeof b?.prompt === 'string' ? b.prompt : '';
  const images = Array.isArray(b?.images) ? (b.images as unknown[]).filter((x): x is string => typeof x === 'string') : [];

  if (!prompt || prompt.length > 3000 || !prompt.startsWith(OCR_PREFIX)) return json({ error: 'Unsupported request' }, 400);
  if (!images.length || images.length > 2 || images.some((i) => i.length > 6_000_000)) return json({ error: 'Bad image' }, 400);

  try {
    return json({ data: await getProvider().json(prompt, { images, tier: 'default' }) });
  } catch (e) {
    if (e instanceof AIError) return json({ error: e.message }, e.status);
    console.error('ai failed', e);
    return json({ error: 'AI request failed' }, 502);
  }
}

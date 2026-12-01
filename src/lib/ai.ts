/**
 * AI provider abstraction. Swap the implementation in getProvider() to use another vendor.
 * Every call returns parsed JSON.
 */
export class AIError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

export interface AIProvider {
  json(prompt: string, opts: { images?: string[]; tier: 'quick' | 'default' }): Promise<unknown>;
}

function parseJson(text: string): unknown {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e < s) throw new AIError('The AI response was not valid JSON');
  try {
    return JSON.parse(text.slice(s, e + 1));
  } catch {
    throw new AIError('The AI response was not valid JSON');
  }
}

class AnthropicProvider implements AIProvider {
  async json(prompt: string, opts: { images?: string[]; tier: 'quick' | 'default' }) {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw new AIError('AI provider is not configured (set ANTHROPIC_API_KEY)', 503);
    const model =
      opts.tier === 'quick'
        ? process.env.ANTHROPIC_MODEL_QUICK || 'claude-haiku-5-5'
        : process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
    const content: unknown[] = (opts.images ?? []).map((data) => ({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data },
    }));
    content.push({ type: 'text', text: prompt });
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 1500, messages: [{ role: 'user', content }] }),
      signal: AbortSignal.timeout(45_000),
    });
    if (res.status === 429) throw new AIError('The AI provider is busy', 429);
    if (!res.ok) throw new AIError('The AI request failed', 502);
    const body = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = (body.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
    return parseJson(text);
  }
}

export function getProvider(): AIProvider {
  return new AnthropicProvider();
}

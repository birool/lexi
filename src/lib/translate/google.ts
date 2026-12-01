
import * as impers from 'impers';
import { LookupError } from './types';

export interface GoogleResult {
  tr: string;
  alts: { pos: string; tr: string[] }[];
  detected?: string;
}

const endpoint = () =>
  process.env.GOOGLE_TRANSLATE_URL ||
  'https://translate.googleapis.com/translate_a/single';

const arr = (v: unknown): unknown[] =>
  Array.isArray(v) ? v : [];

export function parseGoogle(d: unknown): GoogleResult {
  const root = arr(d);

  const tr = arr(root[0])
    .map((seg) =>
      typeof arr(seg)[0] === 'string'
        ? (arr(seg)[0] as string)
        : ''
    )
    .join('')
    .trim();

  const alts = arr(root[1])
    .map((e) => ({
      pos:
        typeof arr(e)[0] === 'string'
          ? (arr(e)[0] as string)
          : '',
      tr: arr(arr(e)[1]).filter(
        (x): x is string => typeof x === 'string'
      ),
    }))
    .filter((a) => a.tr.length);

  return {
    tr,
    alts,
    detected:
      typeof root[2] === 'string'
        ? (root[2] as string)
        : undefined,
  };
}

const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

function randomDelay(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

// Shared by requests in this server process.
let nextRequestAt = 0;
let downUntil = 0;

async function throttle() {
  const now = Date.now();
  const wait = Math.max(0, nextRequestAt - now);

  // Reserve the next slot before waiting.
  nextRequestAt =
    Math.max(now, nextRequestAt) + randomDelay(150, 350);

  if (wait > 0) {
    await sleep(wait);
  }
}

export async function googleTranslate(
  text: string,
  sl: string,
  tl: string,
  _withDict: boolean
): Promise<GoogleResult> {
  if (Date.now() < downUntil) {
    throw new LookupError(
      'Translation service is temporarily unavailable',
      503
    );
  }

  const p = new URLSearchParams({
    client: 'gtx',
    sl,
    tl,
    q: text,
  });

  // Translation only; no dictionary lookup.
  p.append('dt', 't');

  const url = `${endpoint()}?${p}`;

  let lastError: LookupError | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    await throttle();

    try {
      console.log('[GOOGLE REQUEST]', {
        method: 'GET',
        provider: 'Google Translate',
        attempt: attempt + 1,
        timestamp: new Date().toISOString(),
      });

      const res = await impers.get(url, {
        impersonate: 'chrome',
      });

      console.log('[GOOGLE RESPONSE]', {
        status: res.status,
        attempt: attempt + 1,
      });

      if (res.status === 429) {
        downUntil = Date.now() + 120_000;

        console.log(
          '[GOOGLE 429] Rate limit exceeded; backing off for 2 minutes'
        );

        console.log(
          '[GOOGLE ERROR BODY]',
          res.text.slice(0, 300)
        );

        throw new LookupError(
          'Translation provider rate limit exceeded',
          429
        );
      }

      if (res.status === 403) {
        downUntil = Date.now() + 60_000;

        throw new LookupError(
          'Translation provider rejected the request',
          502
        );
      }

      if (res.status >= 500) {
        throw new LookupError(
          'Translation provider temporarily unavailable',
          502
        );
      }

      if (res.status < 200 || res.status >= 300) {
        throw new LookupError(
          'Translation provider returned an error',
          502
        );
      }

      let data: unknown;

      try {
        data = JSON.parse(res.text);
      } catch {
        throw new LookupError(
          'Translation provider returned invalid data',
          502
        );
      }

      const out = parseGoogle(data);

      if (!out.tr) {
        throw new LookupError(
          'No translation was returned',
          502
        );
      }

      downUntil = 0;

      return out;
    } catch (error) {
      if (error instanceof LookupError) {
        lastError = error;

        // Do not retry rate limits or access restrictions.
        if (
          error.status === 429 ||
          downUntil > Date.now()
        ) {
          throw error;
        }
      } else {
        console.error('[GOOGLE TRANSPORT ERROR]', error);

        lastError = new LookupError(
          'Translation service did not respond',
          503
        );
      }

      if (attempt < 2) {
        await sleep(500 * (attempt + 1));
      }
    }
  }

  downUntil = Date.now() + 30_000;

  throw lastError ??
    new LookupError('Translation service failed', 503);
}

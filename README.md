# Lexi: read PDFs, tap any word

A Next.js 14 app: upload a PDF, read it with the original page untouched, tap any word (or long-press and drag for a phrase or sentence) and get a contextual Turkish translation. Your books, reading position and saved words follow your account.

**Stack:** Next.js 14 (App Router) · TypeScript · Prisma 5 + MySQL 8 · Auth.js (next-auth v4, email + password) · pdf.js 3.11 (self-hosted) · Anthropic API for translation and for reading text inside images.

> **Status: first scaffold.** It was assembled without being able to run `npm install` or the app, so treat the first run as a test pass (see "First run checklist").

## Quick start

```bash
cp .env.example .env            # then fill in NEXTAUTH_SECRET and ANTHROPIC_API_KEY
docker compose up -d            # local MySQL (or point DATABASE_URL at your own server)
npm install                     # also copies pdf.js into public/vendor and runs prisma generate
npx prisma db push              # creates the tables (use `npm run db:migrate` for tracked migrations)
npm run dict:import -- ./kaikki.org-dictionary-English.jsonl   # optional offline dictionary, see below
npm run dev                     # http://localhost:3000
```

Create an account at `/register`, add a PDF in the library, and open it.

## How it works

| Piece | Where |
|---|---|
| Library, login, register, words pages | `src/app/*` (React) |
| **Reader** (page view, reader mode, word/range selection, dictionary sheet) | `public/reader/engine.js`, served as a standalone page by `src/app/read/[id]/route.ts` |
| Adapter between the reader and the server (AI calls, progress sync, vocabulary sync) | `public/reader/shim.js` |
| PDF storage (disk now, swappable) | `src/lib/storage.ts` (`FileStorage` interface, `LocalDiskStorage`) |
| AI provider (swappable) | `src/lib/ai.ts` |
| Upload (streamed to disk) / download with HTTP Range | `src/app/api/documents/**` |
| Lookup pipeline (saved copy → offline dictionary → Google) | `src/lib/translate/*`, `src/app/api/lookup/route.ts` |
| Image text reading (AI vision only) | `src/app/api/ai/route.ts` |
| Database schema | `prisma/schema.prisma` |

**Files:** PDFs are stored under `STORAGE_DIR/docs/<userId>/<documentId>.pdf`. MySQL keeps only the pointer (`storageKey`). Files are never in `public/` and are served only by `/api/documents/:id/file`, which checks ownership and supports Range requests so pdf.js can load big books in chunks.

**Why the reader is a plain HTML page:** the reader engine is the tested prototype code and manages its own DOM. Serving it outside React avoids hydration conflicts. The cost is that it is not yet idiomatic React/TypeScript (see roadmap).

## Deployment notes

- Needs a **persistent disk** for `STORAGE_DIR` (VPS, Docker volume, etc.). Serverless hosts such as Vercel have no persistent disk; implement `FileStorage` for S3/R2 instead.
- Behind nginx, raise `client_max_body_size` to at least `MAX_UPLOAD_MB` and keep `proxy_request_buffering off;` on `/api/documents` for streaming.
- Set `NEXTAUTH_URL` to your public URL and `NEXTAUTH_SECRET` to a long random value. Serve over HTTPS (required for the service worker and installability).
- Create the MySQL database with `utf8mb4` (Turkish characters).
- `/api/lookup` and `/api/ai` are rate limited per user (in memory; use Redis if you run several servers). `/api/ai` only accepts the image-reading prompt.

## First run checklist

1. `npm run typecheck` and fix anything it reports.
2. Register, upload a text-based PDF, open it: pages render, words are tappable, a lookup returns a translation.
3. Scroll, close the tab, reopen: you land where you stopped (also check on a second device).
4. Save a word, reload: it is still saved (`/words` shows it too).
5. Upload a scanned PDF: use "Read text in image" on a page.
6. Lighthouse / "Install app" on mobile to check the PWA.

## Known limitations

- Reading progress and vocabulary use **last write wins**. Two devices editing offline at once can overwrite each other.
- The service worker caches only the app shell. **PDFs are not available offline yet.**
- Text inside images is read by the AI vision model (positions are estimates); there is no Tesseract/OCR queue yet.
- Reader mode orders text by PDF order and handles single-column layouts best. Vector charts are not detected as figures.
- Registration has a basic IP rate limit but no email verification or password reset. Login has no brute-force lockout yet.

## Roadmap

1. Move the reader into typed React components (replace `engine.js`).
2. Store PDFs + extracted pages in IndexedDB for offline reading; per-item sync with timestamps.
3. Server OCR queue (`ProcessingJob`) with Tesseract; extracted page text stored per page.
4. Bookmarks, highlights, reading history/stats.
5. Spaced-repetition review screen (the `VocabItem` table already has the fields).
6. Per-user language pair (the pipeline already takes src/dst from `TRANSLATE_SRC` / `TRANSLATE_DST`).

## Lookup pipeline (word / phrase / sentence)

`POST /api/lookup { text, ctx }` runs, in order:

1. **Saved copy** (`Translation` table, keyed by language pair + normalised text). Words and phrases are normalised (trimmed, edge punctuation removed, lower-cased), so "Accelerated," and "accelerated" share one entry.
2. **Offline dictionary** (`DictEntry` / `DictForm`, words and phrases up to 5 words, English→Turkish only). Inflected forms resolve to their lemma through the imported form table, with a small suffix-stripping fallback. Dictionary hits are *not* copied into the saved table.
3. **Google** (`src/lib/translate/google.ts`). Words ask for alternative translations by part of speech (`dt=bd`) in addition to the translation. The result is saved. Identical simultaneous requests share one Google call, and after a 429/5xx/timeout Google is skipped for a while (circuit breaker).

When the reader sends the sentence the word came from, the sentence is translated too (saved per sentence) and the candidate meaning that appears in the Turkish sentence is moved to the front ("In this sentence: …"). This is a heuristic (stem match), not understanding; the card's **In context** button asks the AI provider for a sentence-aware answer instead (`mode: "ai"`, saved separately).

### Offline dictionary data

Recommended source: **Wiktionary via kaikki.org** (machine-readable English Wiktionary). It gives Turkish translations grouped by sense, part of speech, IPA, examples and inflected forms, and it is free to use locally.

1. Download the English JSONL from https://kaikki.org/dictionary/English/index.html (it is large; several GB uncompressed).
2. `npm run dict:import -- ./kaikki.org-dictionary-English.jsonl --reset` (streams the file; works with `.jsonl.gz` too).

Notes:
- **Licence:** Wiktionary content is CC BY-SA 4.0. Keep the "Source: Wiktionary" attribution (the card shows it) and check the share-alike terms for your use.
- **Coverage:** English Wiktionary does not have a Turkish translation for every word. Missing words fall through to Google, which is the point of the pipeline. Only entries with at least one Turkish translation are imported.
- **Context:** a dictionary is context-free; it lists senses but cannot choose between them. The sentence step above is what orders them.
- Other sources worth considering: Open Multilingual Wordnet (sense-structured, smaller coverage), FreeDict (check whether an eng→tur package exists; usually small), CMU Pronouncing Dictionary (IPA only).

### About the Google endpoint

`translate.googleapis.com/translate_a/single?client=gtx` is an undocumented endpoint: it has no SLA or quota guarantees, can change format, and can start returning 429/403 without warning. Google's terms do not cover it for automated product use. It works well behind the cache for a personal or early-stage app, but for a public product plan to switch to the official **Cloud Translation API**. That is one function in `google.ts` (same inputs and outputs); everything else stays the same. Override the URL with `GOOGLE_TRANSLATE_URL`.

// src\lib\readerHtml.ts
/**
 * The reader is served as a plain HTML document (no React hydration) because the reader engine
 * (public/reader/engine.js) manages its own DOM. Everything dynamic is passed in the #boot JSON.
 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export interface ReaderBoot {
  docId: string;
  docs: Record<string, { title: string; pages: number; page: number; frac: number; ts: number }>;
  vocab: unknown[];
}

export function readerHtml(boot: ReaderBoot, title: string): string {
  const data = JSON.stringify(boot).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#faf6ef">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icons/icon-192.png">
<title>${esc(title)} – Lexi</title>
<link rel="stylesheet" href="/reader/reader.css">
</head>
<body data-mode="page">
<main>
 <section class="view" id="v-lib" hidden><div id="drop"><button id="pick"></button><input type="file" id="file" hidden></div><div id="recent"></div></section>
 <section class="view on" id="v-read"><div id="top"><button id="back" aria-label="Back to library">\u2039</button><span class="t" id="ttl"></span><span id="pn"></span><button id="fm" class="rdm" aria-label="Smaller text">A\u2212</button><button id="fp" class="rdm" aria-label="Larger text">A+</button><button id="zm" class="pgm" aria-label="Fit width">Fit</button><button id="mode" aria-label="Switch reading mode">Aa</button></div><div id="pages"></div><div id="rd"></div></section>
 <section class="view" id="v-vocab"><div class="wrap"><h1>Words</h1><p class="sub" id="vcount"></p>
  <input class="s" id="vq" placeholder="Search saved words"><div id="vlist"></div>
  <div class="row"><button class="btn ghost" id="vexp">Export CSV</button><button class="btn ghost" id="theme">Toggle theme</button><button class="btn ghost" id="autob"></button></div></div></section>
</main>
<div id="sheet" role="dialog" aria-live="polite"></div><div id="toast"></div>
<nav><a href="/">Library</a><button data-v="read" class="on">Reading</button><button data-v="vocab">Words</button></nav>
<script id="boot" type="application/json">${data}</script>
<script src="/vendor/pdf.min.js"></script>
<script src="/reader/shim.js"></script>
<script src="/reader/engine.js"></script>
</body></html>`;
}

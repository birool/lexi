// Copies the pdf.js build into /public/vendor so everything is self-hosted (no CDN).
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const src = resolve('node_modules/pdfjs-dist/build');
const dst = resolve('public/vendor');
mkdirSync(dst, { recursive: true });
for (const f of ['pdf.min.js', 'pdf.worker.min.js']) {
  const from = resolve(src, f);
  if (!existsSync(from)) {
    console.warn(`[copy-pdfjs] ${f} not found in pdfjs-dist, skipping`);
    continue;
  }
  copyFileSync(from, resolve(dst, f));
}
console.log('[copy-pdfjs] pdf.js copied to public/vendor');

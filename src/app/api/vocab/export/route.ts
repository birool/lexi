// src\app\api\vocab\export\route.ts
import { getPrisma } from '@/lib/db';
import { unauthorized, userId } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // neutralise spreadsheet formulas
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET() {
  const uid = await userId();
  if (!uid) return unauthorized();
  const prisma = await getPrisma();
  const items = await prisma.vocabItem.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' } });
  const rows = ['word,turkish,ipa,pos,example,document,page,learned'].concat(
    items.map((v) => [v.word, v.translation, v.ipa, v.pos, v.example, v.docTitle, v.page, v.learned].map(cell).join(',')),
  );
  return new Response('\ufeff' + rows.join('\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="lexi-words.csv"' },
  });
}

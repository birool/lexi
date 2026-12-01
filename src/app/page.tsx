
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { authOptions } from '@/lib/auth';
import { getPrisma } from '@/lib/db';
import UploadBox from '@/components/UploadBox';
import DeleteButton from '@/components/DeleteButton';
import SignOutButton from '@/components/SignOutButton';

export const dynamic = 'force-dynamic';

type LibraryDoc = {
  id: string;
  title: string;
  author: string | null;
  pageCount: number;
  sizeBytes: number;
  progress: {
    page: number;
    frac: number;
  }[];
};

type D1DocumentRow = {
  id: string;
  title: string;
  author: string | null;
  pageCount: number;
  sizeBytes: number;
  progressPage: number | null;
  progressFrac: number | null;
};

export default async function Library() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');

  const uid = session.user.id;

  let docs: LibraryDoc[];

  if (
    process.env.NODE_ENV === 'development' ||
    process.env.USE_MYSQL === 'true'
  ) {
    // Local development: keep using MySQL and Prisma.
    const prisma = await getPrisma();

    docs = await prisma.document.findMany({
      where: { userId: uid },
      orderBy: { updatedAt: 'desc' },
      include: {
        progress: {
          where: { userId: uid },
        },
      },
    });
  } else {
    // Cloudflare production: use D1 directly, without Prisma.
    const { env } = await getCloudflareContext({ async: true });

    const result = await env.DB.prepare(`
      SELECT
        d.id,
        d.title,
        d.author,
        d.pageCount,
        d.sizeBytes,
        p.page AS progressPage,
        p.frac AS progressFrac
      FROM Document d
      LEFT JOIN ReadingProgress p
        ON p.documentId = d.id
        AND p.userId = d.userId
      WHERE d.userId = ?
      ORDER BY d.updatedAt DESC
    `)
      .bind(uid)
      .all<D1DocumentRow>();

    docs = result.results.map((row) => ({
      id: row.id,
      title: row.title,
      author: row.author,
      pageCount: row.pageCount,
      sizeBytes: row.sizeBytes,
      progress:
        row.progressPage !== null && row.progressFrac !== null
          ? [{ page: row.progressPage, frac: row.progressFrac }]
          : [],
    }));
  }

  return (
    <div className="wrap">
      <header className="head">
        <h1>Library</h1>
        <nav className="links">
          <a href="/words">Words</a>
          <SignOutButton />
        </nav>
      </header>

      <p className="sub">Tap any word in a PDF to see it in Turkish.</p>
      <UploadBox />
      <h2 style={{ fontSize: 18 }}>Your books</h2>

      {!docs.length && (
        <p className="empty">
          Nothing here yet. Add your first PDF above.
        </p>
      )}

      {docs.map((d) => {
        const pr = d.progress[0];
        const pct = pr
          ? Math.min(
              100,
              Math.round(100 * ((pr.page - 1 + pr.frac) / d.pageCount))
            )
          : 0;

        return (
          <div className="doc" key={d.id}>
            <a href={`/read/${d.id}`} className="docl">
              <b>{d.title}</b>
              <small>
                {d.author ? `${d.author} · ` : ''}
                {d.pageCount} pages · {(d.sizeBytes / 1048576).toFixed(1)} MB
                {pr ? ` · page ${pr.page}, ${pct}% read` : ' · not started'}
              </small>
              <div className="bar">
                <i style={{ width: `${pct}%` }} />
              </div>
            </a>
            <DeleteButton id={d.id} title={d.title} />
          </div>
        );
      })}
    </div>
  );
}

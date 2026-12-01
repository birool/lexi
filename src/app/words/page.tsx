import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import WordsClient from '@/components/WordsClient';

export default async function Words() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');
  return (
    <div className="wrap">
      <header className="head">
        <h1>Words</h1>
        <nav className="links"><a href="/">Library</a></nav>
      </header>
      <WordsClient />
    </div>
  );
}

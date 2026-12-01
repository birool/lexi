// src\components\WordsClient.tsx
'use client';
import { useEffect, useMemo, useState } from 'react';

type Item = { id: string; word: string; translation: string; ipa: string | null; docTitle: string | null; page: number | null; learned: boolean };

export default function WordsClient() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    fetch('/api/vocab')
      .then((r) => r.json() as Promise<Item[]>)
      .then(setItems)
      .catch(() => setItems([]));
  }, []);
  const list = useMemo(() => (items ?? []).filter((v) => !q || v.word.includes(q.toLowerCase()) || v.translation.toLowerCase().includes(q.toLowerCase())), [items, q]);

  async function toggle(v: Item) {
    setItems((s) => s!.map((x) => (x.id === v.id ? { ...x, learned: !x.learned } : x)));
    await fetch(`/api/vocab/${v.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ learned: !v.learned }) });
  }
  async function remove(v: Item) {
    setItems((s) => s!.filter((x) => x.id !== v.id));
    await fetch(`/api/vocab/${v.id}`, { method: 'DELETE' });
  }

  return (
    <>
      <p className="sub">{items ? `${items.length} saved · ${items.filter((v) => v.learned).length} learned` : 'Loading…'}</p>
      <input className="s" placeholder="Search saved words" value={q} onChange={(e) => setQ(e.target.value)} />
      {items && !list.length && <p className="empty">No words yet. Tap a word while reading and choose “Save”.</p>}
      {list.map((v) => (
        <div key={v.id} className={`vw${v.learned ? ' ln' : ''}`}>
          <div className="m">
            <b className="serif">{v.word}</b> <span className="ipa">{v.ipa}</span>
            <div>{v.translation}</div>
            <small>{v.docTitle}{v.page ? ` · p.${v.page}` : ''}</small>
          </div>
          <button onClick={() => toggle(v)}>{v.learned ? 'Undo' : 'Learned'}</button>
          <button onClick={() => remove(v)}>Remove</button>
        </div>
      ))}
      <div className="row"><a className="btn ghost" href="/api/vocab/export">Export CSV</a></div>
    </>
  );
}

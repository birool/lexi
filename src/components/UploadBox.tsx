// src\components\UploadBox.tsx
'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loadPdfjs } from '@/lib/pdfClient';
import { savePdf, deletePdf } from '@/lib/pdfStorage';

export default function UploadBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);

  async function uploadOne(file: File) {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      throw new Error('Only PDF files are supported');
    }

    setBusy(file.name);
    setPct(0);

    const pdfjs = await loadPdfjs();
    const url = URL.createObjectURL(file);

    let title = file.name.replace(/\.pdf$/i, '');
    let author = '';
    let pages = 1;

    try {
      const doc = await pdfjs.getDocument({ url }).promise;
      pages = doc.numPages;

      const meta = await doc.getMetadata().catch(() => null);
      title = meta?.info?.Title || title;
      author = meta?.info?.Author || '';

      await doc.destroy();
    } finally {
      URL.revokeObjectURL(url);
    }

    // Generate a stable document ID and calculate the file hash.
    const id = crypto.randomUUID();
    const hashBuffer = await crypto.subtle.digest(
      'SHA-256',
      await file.arrayBuffer()
    );

    const sha256 = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    // Save the actual PDF on this device.
    await savePdf(id, file);
    setPct(70);

    try {
      // Only metadata is sent to the server.
      const response = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id,
          title,
          author,
          pages,
          sizeBytes: file.size,
          sha256,
        }),
      });

      const result = await response.json().catch(() => null) as {
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(result?.error || 'Could not save document metadata');
      }

      setPct(100);
    } catch (error) {
      // Avoid leaving a local PDF without a corresponding document record.
      await deletePdf(id).catch(() => undefined);
      throw error;
    }
  }

  async function handle(files: FileList | null) {
    if (!files?.length) return;

    setErr('');

    for (const file of Array.from(files)) {
      try {
        await uploadOne(file);
      } catch (error) {
        setErr(`${file.name}: ${(error as Error).message}`);
      }
    }

    setBusy(null);
    setPct(0);

    if (input.current) input.current.value = '';

    router.refresh();
  }

  return (
    <div
      className={`drop${over ? ' over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        handle(e.dataTransfer.files);
      }}
    >
      <p className="serif" style={{ fontSize: 20, margin: '0 0 6px' }}>
        {busy ? `Saving ${busy}` : 'Add a PDF'}
      </p>

      {busy ? (
        <div className="bar" style={{ maxWidth: 320, margin: '14px auto 0' }}>
          <i style={{ width: `${pct}%` }} />
        </div>
      ) : (
        <>
          <p className="sub" style={{ marginBottom: 16 }}>
            Drop files here, or choose them. The original stays untouched.
          </p>
          <button className="btn" onClick={() => input.current?.click()}>
            Choose PDFs
          </button>
        </>
      )}

      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => handle(e.target.files)}
      />

      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}

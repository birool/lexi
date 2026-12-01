// src\components\DeleteButton.tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { deletePdf } from '@/lib/pdfStorage';

export default function DeleteButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      className="link"
      disabled={busy}
      aria-label={`Delete ${title}`}
      onClick={async () => {
        if (!confirm(`Delete “${title}”? Your reading progress for it will be removed too.`)) return;

        setBusy(true);

        try {
          const response = await fetch(`/api/documents/${id}`, {
            method: 'DELETE',
          });

          if (!response.ok) {
            throw new Error('Could not delete this document');
          }

          await deletePdf(id);
          router.refresh();
        } catch (error) {
          console.error('Document deletion failed:', error);
          alert('Could not completely delete this document. Please try again.');
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? 'Deleting…' : 'Delete'}
    </button>
  );
}

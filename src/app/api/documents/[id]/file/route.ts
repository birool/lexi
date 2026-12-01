// src\app\api\documents\[id]\file\route.ts
import { json } from '@/lib/session';

export async function GET() {
  return json(
    { error: 'PDF files are now stored locally in your browser.' },
    410
  );
}
import { withAuth } from 'next-auth/middleware';

export default withAuth({ pages: { signIn: '/login' } });

// Pages that need a signed-in user. API routes check the session themselves.
export const config = { matcher: ['/', '/words', '/read/:path*'] };

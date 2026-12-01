
import type { NextAuthOptions } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { getPrisma } from './db';
import { getCloudflareContext } from '@opennextjs/cloudflare';

export const authOptions: NextAuthOptions = {
  session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      name: 'Email',
      credentials: {
        email: { type: 'email' },
        password: { type: 'password' },
      },
     async authorize(c) {
  try {
    const email = c?.email?.trim().toLowerCase();
    const password = c?.password;

    if (!email || !password) return null;

    let user: {
      id: string;
      email: string;
      name: string | null;
      passwordHash: string;
    } | null;

    if (
      process.env.NODE_ENV === 'development' ||
      process.env.USE_MYSQL === 'true'
    ) {
      const prisma = await getPrisma();
      user = await prisma.user.findUnique({ where: { email } });
    } else {
      const { env } = await getCloudflareContext({ async: true });

      user = await env.DB
        .prepare(
          'SELECT id, email, name, passwordHash FROM User WHERE email = ? LIMIT 1'
        )
        .bind(email)
        .first<{
          id: string;
          email: string;
          name: string | null;
          passwordHash: string;
        }>();
    }

    console.log('[AUTH DEBUG] User found:', !!user);

    if (!user) return null;

    console.log('[AUTH DEBUG] Hash length:', user.passwordHash?.length);

    const ok = await bcrypt.compare(password, user.passwordHash);

    console.log('[AUTH DEBUG] Password match:', ok);

    return ok
      ? { id: user.id, email: user.email, name: user.name }
      : null;
  } catch (error) {
    console.error('[AUTH DEBUG] Authentication error:', error);
    return null;
  }
},
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.uid = (user as { id: string }).id;
      return token;
    },
    session({ session, token }) {
      if (session.user && token.uid) {
        session.user.id = token.uid;
      }
      return session;
    },
  },
};

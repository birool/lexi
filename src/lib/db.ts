// src\lib\db.ts


import type { PrismaClient as D1PrismaClient } from '@/generated/prisma-d1/client';

export async function getPrisma(): Promise<D1PrismaClient> {
  if (
    process.env.NODE_ENV === 'development' ||
    process.env.USE_MYSQL === 'true'
  ) {
    const { mysqlPrisma } = await import('./db-mysql');
    return mysqlPrisma as unknown as D1PrismaClient;
  }

  const { getCloudflarePrisma } = await import('./db-cloudflare');
  return getCloudflarePrisma();
}

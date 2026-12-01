
import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "@/generated/prisma-d1/client";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function getCloudflarePrisma() {
  const { env } = await getCloudflareContext({ async: true });

  if (!env.DB) {
    throw new Error("Cloudflare D1 binding DB is not configured");
  }

  const adapter = new PrismaD1(env.DB);

  return new PrismaClient({ adapter });
}

import "dotenv/config";
import { mysqlPrisma as prisma } from '@/lib/db-mysql';

async function main() {
  try {
    const result = await prisma.$queryRaw`
      SELECT VERSION() AS version, DATABASE() AS db
    `;

    console.log("MYSQL CONNECTION SUCCESS:", result);
  } catch (error: any) {
    console.log("\nMYSQL CONNECTION FAILED");
    console.log("Prisma code:", error.code);
    console.log("Prisma message:", error.message);

    const cause = error.meta?.driverAdapterError?.cause;

    console.log("\nUNDERLYING DRIVER ERROR:");

    if (cause) {
      console.log("Name:", cause.name);
      console.log("Code:", cause.code);
      console.log("Errno:", cause.errno);
      console.log("SQL State:", cause.sqlState);
      console.log("Message:", cause.message);
      console.log("Fatal:", cause.fatal);

      if (cause.cause) {
        console.log("\nNested cause:");
        console.log("Code:", cause.cause.code);
        console.log("Message:", cause.cause.message);
      }
    } else {
      console.log("No underlying cause exposed.");
    }
  }
}

main().finally(async () => {
  await prisma.$disconnect();
});
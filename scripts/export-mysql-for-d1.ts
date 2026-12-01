import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { mysqlPrisma as prisma } from '@/lib/db-mysql';



const outputDir = "migration-data";

async function exportTable(name: string, rows: unknown[]) {
  const content = rows.map((row) => JSON.stringify(row)).join("\n");
  const file = `${outputDir}/${name}.jsonl`;

  await writeFile(file, content + (content ? "\n" : ""), "utf8");

  console.log(`${name}: ${rows.length} rows exported`);
}

async function main() {
  await mkdir(outputDir, { recursive: true });

  console.log("Reading records from the original MySQL database...");

  await exportTable("User", await prisma.user.findMany());
  await exportTable("Document", await prisma.document.findMany());
  await exportTable("ReadingProgress", await prisma.readingProgress.findMany());
  await exportTable("VocabItem", await prisma.vocabItem.findMany());
  await exportTable("Translation", await prisma.translation.findMany());
  await exportTable("DictEntry", await prisma.dictEntry.findMany());
  await exportTable("DictForm", await prisma.dictForm.findMany());

  console.log("\nMySQL export completed.");
}

main()
  .catch((error) => {
    console.error("Export failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

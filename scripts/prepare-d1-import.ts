
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const inputDir = "migration-data";
const outputDir = path.join(inputDir, "d1-sql");

const tables = [
  {
    name: "User",
    columns: ["id", "email", "name", "passwordHash", "createdAt"],
    jsonColumns: [],
  },
  {
    name: "Document",
    columns: [
      "id", "userId", "title", "author", "pageCount",
      "sizeBytes", "sha256", "language", "createdAt", "updatedAt",
    ],
    jsonColumns: [],
  },
  {
    name: "ReadingProgress",
    columns: ["userId", "documentId", "page", "frac", "updatedAt"],
    jsonColumns: [],
  },
  {
    name: "VocabItem",
    columns: [
      "id", "userId", "word", "translation", "ipa", "pos",
      "example", "docTitle", "page", "note", "learned",
      "dueAt", "intervalDays", "ease", "reps", "lapses",
      "createdAt", "updatedAt",
    ],
    jsonColumns: [],
  },
  {
    name: "Translation",
    columns: [
      "id", "srcLang", "dstLang", "kind", "textHash",
      "text", "data", "source", "hits", "createdAt",
    ],
    jsonColumns: ["data"],
  },
  {
    name: "DictEntry",
    columns: ["id", "word", "pos", "ipa", "senses", "example"],
    jsonColumns: ["senses"],
  },
  {
    name: "DictForm",
    columns: ["id", "form", "lemma", "tags"],
    jsonColumns: [],
  },
];

function sqlValue(value: unknown): string {
  if (value === null || value === undefined) return "NULL";

  if (typeof value === "boolean") {
    return value ? "1" : "0";
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid numeric value: ${value}`);
    }
    return String(value);
  }

  const text =
    typeof value === "object"
      ? JSON.stringify(value)
      : String(value);

  return `'${text.replace(/'/g, "''")}'`;
}

async function main() {
  await mkdir(outputDir, { recursive: true });

  let totalRows = 0;
  let totalFiles = 0;

  for (const table of tables) {
    const inputFile = path.join(
      inputDir,
      `${table.name}.jsonl`
    );

    const content = await readFile(inputFile, "utf8");

    const rows = content
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line));

    console.log(`${table.name}: ${rows.length} source rows`);

    if (rows.length === 0) continue;

    const statements: string[] = [];

    for (let i = 0; i < rows.length; i += 50) {
      const batch = rows.slice(i, i + 50);

      const values = batch.map((row: Record<string, unknown>) => {
        const parts = table.columns.map((column) => {
          const value = row[column];

          if (
            table.jsonColumns.includes(column) &&
            value !== null &&
            value !== undefined
          ) {
            return sqlValue(value);
          }

          return sqlValue(value);
        });

        return `(${parts.join(", ")})`;
      });

      statements.push(
        `INSERT INTO "${table.name}" (${table.columns
          .map((column) => `"${column}"`)
          .join(", ")}) VALUES\n${values.join(",\n")};`
      );
    }

    // Keep each SQL file to at most 10 INSERT statements.
    for (let i = 0; i < statements.length; i += 10) {
      const fileStatements = statements.slice(i, i + 10);

      const fileNumber = String(
        Math.floor(i / 10) + 1
      ).padStart(3, "0");

      const fileName =
        `${table.name}-${fileNumber}.sql`;

      await writeFile(
        path.join(outputDir, fileName),
        fileStatements.join("\n\n") + "\n",
        "utf8"
      );

      totalFiles++;
    }

    totalRows += rows.length;
    console.log(`  Prepared ${rows.length} rows`);
  }

  console.log("\nD1 SQL preparation completed.");
  console.log(`Total rows: ${totalRows}`);
  console.log(`SQL files: ${totalFiles}`);
  console.log(`Output: ${outputDir}`);
}

main().catch((error) => {
  console.error("Preparation failed:", error);
  process.exitCode = 1;
});

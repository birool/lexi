
// scripts/import-kaikki.mjs
// Imports the English Wiktionary extract from kaikki.org into DictEntry / DictForm.
//
// Usage:
// npm run dict:import -- path/to/kaikki.org-dictionary-English.jsonl [--reset]
//
// Supports .jsonl and .jsonl.gz files.
// Only entries with at least one Turkish translation are imported.
//
// Wiktionary data: CC BY-SA 4.0.
// Keep appropriate attribution in the application.

import "dotenv/config";

import fs from "node:fs";
import zlib from "node:zlib";
import readline from "node:readline";

import { PrismaClient } from "../src/generated/prisma/client.ts";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const file = process.argv[2];
const reset = process.argv.includes("--reset");

if (!file) {
  console.error(
    "Usage: npm run dict:import -- <kaikki-english.jsonl[.gz]> [--reset]"
  );
  process.exit(1);
}

if (!fs.existsSync(file)) {
  console.error(`File not found: ${file}`);
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not configured");
}

const url = new URL(databaseUrl);

const adapter = new PrismaMariaDb({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.replace(/^\/+/, "")),
  connectionLimit: 5,
});

const prisma = new PrismaClient({ adapter });

// --------------------------------------------------
// Dictionary configuration
// --------------------------------------------------

const POS = {
  noun: "noun",
  verb: "verb",
  adj: "adjective",
  adv: "adverb",
  prep: "preposition",
  conj: "conjunction",
  pron: "pronoun",
  intj: "interjection",
  det: "determiner",
  num: "numeral",
  particle: "particle",
  phrase: "phrase",
  prep_phrase: "phrase",
  proverb: "proverb",
  contraction: "contraction",
  name: "proper noun",
};

const SKIP_TAGS = new Set([
  "table-tags",
  "inflection-template",
  "romanization",
  "class",
]);

// --------------------------------------------------
// Import
// --------------------------------------------------

let entries = [];
let forms = [];

let nE = 0;
let nF = 0;
let lines = 0;

const seenForm = new Set();

async function flush() {
  if (entries.length) {
    await prisma.dictEntry.createMany({
      data: entries,
    });

    nE += entries.length;
    entries = [];
  }

  if (forms.length) {
    await prisma.dictForm.createMany({
      data: forms,
      skipDuplicates: true,
    });

    nF += forms.length;
    forms = [];
  }
}

async function main() {
  if (reset) {
    console.log("Clearing existing dictionary data...");

    await prisma.dictForm.deleteMany();
    await prisma.dictEntry.deleteMany();
  }

  console.log(`Reading: ${file}`);

  const raw = fs.createReadStream(file);

  const input = file.endsWith(".gz")
    ? raw.pipe(zlib.createGunzip())
    : raw;

  const rl = readline.createInterface({
    input,
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    lines++;

    if (!line.trim()) continue;

    let e;

    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }

    if ((e.lang_code || "") !== "en" && e.lang !== "English") {
      continue;
    }

    const word = String(e.word || "")
      .trim()
      .toLowerCase();

    if (
      !word ||
      word.length > 100 ||
      word.split(/\s+/).length > 5
    ) {
      continue;
    }

    // Turkish translations, grouped by their sense.
    const trs = (e.translations || []).filter(
      (t) => (t.code || t.lang_code) === "tr" && t.word
    );

    if (!trs.length) continue;

    const bySense = new Map();

    for (const t of trs) {
      const key = String(t.sense || "")
        .trim()
        .slice(0, 300);

      if (!bySense.has(key)) {
        bySense.set(key, new Set());
      }

      bySense.get(key).add(
        String(t.word).trim().slice(0, 100)
      );
    }

    const senses = [...bySense]
      .slice(0, 12)
      .map(([gloss, set]) => ({
        gloss,
        tr: [...set].slice(0, 8),
      }));

    const ipa =
      (e.sounds || []).map((s) => s.ipa).find(Boolean) || null;

    const example =
      (e.senses || [])
        .flatMap((s) => s.examples || [])
        .map((x) => x.text)
        .find(Boolean) || null;

    entries.push({
      word,
      pos: POS[e.pos] || String(e.pos || "").slice(0, 32),
      ipa: ipa ? String(ipa).slice(0, 128) : null,
      senses,
      example: example ? String(example).slice(0, 500) : null,
    });

    // Inflected forms: accelerated -> accelerate.
    for (const f of e.forms || []) {
      const form = String(f.form || "")
        .trim()
        .toLowerCase();

      const tags = f.tags || [];

      if (
        !form ||
        form === word ||
        form.length > 100 ||
        form === "no-table-tags" ||
        tags.some((t) => SKIP_TAGS.has(t))
      ) {
        continue;
      }

      const key = `${form}|${word}`;

      if (seenForm.has(key)) continue;

      seenForm.add(key);

      forms.push({
        form,
        lemma: word,
        tags: tags.join(" ").slice(0, 120) || null,
      });
    }

    if (entries.length >= 1000 || forms.length >= 3000) {
      await flush();
    }

    if (lines % 250000 === 0) {
      console.log(
        `${lines.toLocaleString()} lines read, ` +
        `${nE.toLocaleString()} entries, ` +
        `${nF.toLocaleString()} forms`
      );
    }
  }

  await flush();

  console.log("");
  console.log("Import completed successfully.");
  console.log(`${nE.toLocaleString()} dictionary entries imported.`);
  console.log(`${nF.toLocaleString()} inflected forms imported.`);
  console.log(`${lines.toLocaleString()} lines processed.`);
}

try {
  await main();
} catch (error) {
  console.error("Dictionary import failed:", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

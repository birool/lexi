
// scripts/import-english-turkish.mjs
// Imports the filtered English–Turkish dictionary into DictEntry / DictForm.
//
// Usage:
// npm run dict:import -- ./data/dictionary/english-turkish-filtered.jsonl
// npm run dict:import -- ./data/dictionary/english-turkish-filtered.jsonl --reset

import "dotenv/config";

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import readline from "node:readline";

import { PrismaClient } from "../src/generated/prisma/client.ts";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const args = process.argv.slice(2);
const fileArg = args.find((arg) => !arg.startsWith("--"));
const reset = args.includes("--reset");

if (!fileArg) {
  console.error(
    "Usage: npm run dict:import -- <dictionary.jsonl[.gz]> [--reset]"
  );
  process.exit(1);
}

const file = path.resolve(fileArg);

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

const BATCH_SIZE = 500;

// --------------------------------------------------
// Statistics
// --------------------------------------------------

const stats = {
  lines: 0,
  validRecords: 0,
  entries: 0,
  translations: 0,
  forms: 0,
  skippedLanguage: 0,
  skippedWord: 0,
  skippedTranslations: 0,
  malformed: 0,
};

let entriesBatch = [];
let formsBatch = [];

const seenForms = new Set();

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function normalizeWord(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getTranslations(record) {
  return (record.translations || []).filter((translation) => {
    if (!translation.word) return false;

    // The filtered dataset already contains Turkish translations.
    // If a language code exists, verify that it is Turkish.
    const language =
      translation.languageCode ||
      translation.lang_code ||
      translation.code;

    return !language || language === "tr";
  });
}

function getExamples(record) {
  return (record.senses || [])
    .flatMap((sense) => sense.examples || [])
    .map((example) =>
      typeof example === "string" ? example : example.text
    )
    .filter(Boolean);
}

function buildSenses(translations) {
  const grouped = new Map();

  for (const translation of translations) {
    const gloss = String(translation.sense || "")
      .trim()
      .slice(0, 300);

    const turkish = String(translation.word || "").trim();

    if (!turkish) continue;

    if (!grouped.has(gloss)) {
      grouped.set(gloss, new Set());
    }

    grouped.get(gloss).add(turkish);
  }

  return [...grouped.entries()].map(([gloss, words]) => ({
    gloss,
    tr: [...words],
  }));
}

// --------------------------------------------------
// Batch insertion
// --------------------------------------------------

async function flush() {
  if (entriesBatch.length > 0) {
    const batch = entriesBatch;
    entriesBatch = [];

    await prisma.dictEntry.createMany({
      data: batch,
    });

    stats.entries += batch.length;
  }

  if (formsBatch.length > 0) {
    const batch = formsBatch;
    formsBatch = [];

    const result = await prisma.dictForm.createMany({
        data: batch,
        skipDuplicates: true,
    });

    stats.forms += result.count;
    }
}

// --------------------------------------------------
// Main importer
// --------------------------------------------------

async function main() {
  console.log("");
  console.log("ENGLISH–TURKISH DICTIONARY IMPORT");
  console.log("--------------------------------");
  console.log(`File: ${file}`);

  if (reset) {
    console.log("Reset requested: clearing dictionary tables...");

    await prisma.dictForm.deleteMany();
    await prisma.dictEntry.deleteMany();
  } else {
    const existingEntries = await prisma.dictEntry.count();
    const existingForms = await prisma.dictForm.count();

    if (existingEntries > 0 || existingForms > 0) {
      throw new Error(
        `Dictionary tables are not empty (${existingEntries} entries, ${existingForms} forms). ` +
        "Import cancelled to prevent duplicates. Use --reset only if you intend to replace the existing dictionary."
      );
    }
  }

  const raw = fs.createReadStream(file);

  const input = file.endsWith(".gz")
    ? raw.pipe(zlib.createGunzip())
    : raw;

  const reader = readline.createInterface({
    input,
    crlfDelay: Infinity,
  });

  for await (const line of reader) {
    stats.lines++;

    if (!line.trim()) continue;

    let record;

    try {
      record = JSON.parse(line);
    } catch {
      stats.malformed++;
      continue;
    }

    // Accept the filtered dataset and the original English extract.
    const languageCode =
      record.languageCode || record.lang_code || "";

    const isEnglish =
      languageCode === "en" ||
      record.language === "English" ||
      record.lang === "English";

    if (!isEnglish) {
      stats.skippedLanguage++;
      continue;
    }

    const word = normalizeWord(record.word);

    if (
      !word ||
      word.length > 120 ||
      word.split(/\s+/).length > 5
    ) {
      stats.skippedWord++;
      continue;
    }

    const translations = getTranslations(record);

    if (translations.length === 0) {
      stats.skippedTranslations++;
      continue;
    }

    stats.validRecords++;

    const senses = buildSenses(translations);

    stats.translations += senses.reduce(
      (total, sense) => total + sense.tr.length,
      0
    );

    const ipa =
      (record.sounds || [])
        .map((sound) => sound.ipa)
        .find(Boolean) || null;

    const example = getExamples(record)[0] || null;

    const rawPos = record.partOfSpeech || record.pos || "";

    entriesBatch.push({
      word,
      pos: POS[rawPos] || String(rawPos).slice(0, 32),
      ipa: ipa ? String(ipa).slice(0, 128) : null,
      senses,
      example: example ? String(example).slice(0, 500) : null,
    });

    // Import inflected forms.
    for (const item of record.forms || []) {
      const form = normalizeWord(item.form);

      const tags = Array.isArray(item.tags)
        ? item.tags
        : [];

      if (
        !form ||
        form === word ||
        form.length > 120 ||
        form === "no-table-tags" ||
        tags.some((tag) => SKIP_TAGS.has(tag))
      ) {
        continue;
      }

      const key = `${form}|${word}`;

      if (seenForms.has(key)) continue;

      seenForms.add(key);

      formsBatch.push({
        form,
        lemma: word,
        tags: tags.join(" ").slice(0, 120) || null,
      });
    }

    if (
      entriesBatch.length >= BATCH_SIZE ||
      formsBatch.length >= BATCH_SIZE
    ) {
      await flush();
    }

    if (stats.lines % 5000 === 0) {
      console.log(
        `${stats.lines.toLocaleString()} lines processed | ` +
        `${stats.entries.toLocaleString()} entries | ` +
        `${stats.forms.toLocaleString()} forms`
      );
    }
  }

  await flush();

  // ------------------------------------------------
  // Final report
  // ------------------------------------------------

  console.log("");
  console.log("IMPORT COMPLETED");
  console.log("--------------------------------");
  console.log(`Lines processed:          ${stats.lines.toLocaleString()}`);
  console.log(`Valid English records:    ${stats.validRecords.toLocaleString()}`);
  console.log(`Dictionary entries:       ${stats.entries.toLocaleString()}`);
  console.log(`Turkish translations:     ${stats.translations.toLocaleString()}`);
  console.log(`Inflected forms:          ${stats.forms.toLocaleString()}`);
  console.log(`Skipped language:         ${stats.skippedLanguage.toLocaleString()}`);
  console.log(`Skipped invalid words:    ${stats.skippedWord.toLocaleString()}`);
  console.log(`Skipped without Turkish:  ${stats.skippedTranslations.toLocaleString()}`);
  console.log(`Malformed JSON lines:     ${stats.malformed.toLocaleString()}`);
  console.log("--------------------------------");
}

try {
  await main();
} catch (error) {
  console.error("");
  console.error("DICTIONARY IMPORT FAILED");
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

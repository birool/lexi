
const fs = require('fs');
const readline = require('readline');

const INPUT =
  './data/dictionary/english-turkish-filtered.jsonl';

async function analyze() {
  const input = fs.createReadStream(INPUT, {
    encoding: 'utf8'
  });

  const rl = readline.createInterface({
    input,
    crlfDelay: Infinity
  });

  let totalRecords = 0;
  let totalTranslations = 0;
  let totalSenses = 0;
  let totalExamples = 0;

  let recordsWithTranslations = 0;
  let recordsWithDefinitions = 0;
  let recordsWithExamples = 0;

  const uniqueWords = new Set();
  const uniqueTranslations = new Set();

  const wordCounts = new Map();
  const partOfSpeechCounts = new Map();
  const translationCounts = new Map();

  let parsingErrors = 0;

  for await (const line of rl) {
    if (!line.trim()) continue;

    try {
      const entry = JSON.parse(line);

      totalRecords++;

      const word = (entry.word || '').trim();
      const normalizedWord = word.toLowerCase();

      if (normalizedWord) {
        uniqueWords.add(normalizedWord);

        wordCounts.set(
          normalizedWord,
          (wordCounts.get(normalizedWord) || 0) + 1
        );
      }

      // Part of speech
      const pos = entry.partOfSpeech || 'unknown';

      partOfSpeechCounts.set(
        pos,
        (partOfSpeechCounts.get(pos) || 0) + 1
      );

      // Turkish translations
      const translations = entry.translations || [];
      const translationCount = translations.length;

      totalTranslations += translationCount;

      if (translationCount > 0) {
        recordsWithTranslations++;
      }

      translationCounts.set(
        translationCount,
        (translationCounts.get(translationCount) || 0) + 1
      );

      for (const translation of translations) {
        if (translation.word) {
          uniqueTranslations.add(
            translation.word.trim().toLowerCase()
          );
        }
      }

      // Definitions and examples
      const senses = entry.senses || [];

      let hasDefinition = false;
      let hasExample = false;

      for (const sense of senses) {
        totalSenses++;

        if (
          (sense.glosses || []).length > 0 ||
          (sense.raw_glosses || []).length > 0
        ) {
          hasDefinition = true;
        }

        const examples = sense.examples || [];

        if (examples.length > 0) {
          hasExample = true;
          totalExamples += examples.length;
        }
      }

      if (hasDefinition) recordsWithDefinitions++;
      if (hasExample) recordsWithExamples++;

    } catch (error) {
      parsingErrors++;
    }
  }

  // Find words that have multiple records
  const duplicateWords = [...wordCounts.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1]);

  console.log('\n========== DICTIONARY ANALYSIS ==========\n');

  console.log('Total records:', totalRecords);
  console.log('Unique English headwords:', uniqueWords.size);
  console.log('Words with multiple records:', duplicateWords.length);

  console.log('\n---------- TRANSLATIONS ----------\n');

  console.log('Total Turkish translations:', totalTranslations);
  console.log('Unique Turkish translation forms:', uniqueTranslations.size);
  console.log('Records with translations:', recordsWithTranslations);

  console.log('\n---------- DEFINITIONS & EXAMPLES ----------\n');

  console.log('Records with English definitions:', recordsWithDefinitions);
  console.log('Records with example sentences:', recordsWithExamples);
  console.log('Total senses:', totalSenses);
  console.log('Total example sentences:', totalExamples);

  console.log('\n---------- PARTS OF SPEECH ----------\n');

  for (const [pos, count] of [...partOfSpeechCounts.entries()]
    .sort((a, b) => b[1] - a[1])) {
    console.log(`${pos}: ${count}`);
  }

  console.log('\n---------- TRANSLATIONS PER RECORD ----------\n');

  for (const [count, records] of [...translationCounts.entries()]
    .sort((a, b) => a[0] - b[0])) {
    console.log(`${count} translations: ${records} records`);
  }

  console.log('\n---------- MOST REPEATED HEADWORDS ----------\n');

  for (const [word, count] of duplicateWords.slice(0, 25)) {
    console.log(`${word}: ${count} records`);
  }

  console.log('\n---------- ERRORS ----------\n');

  console.log('Parsing errors:', parsingErrors);

  console.log('\n=========================================\n');
}

analyze().catch(console.error);

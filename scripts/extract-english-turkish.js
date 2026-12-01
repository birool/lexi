
const fs = require('node:fs');
const zlib = require('node:zlib');
const readline = require('node:readline');
const path = require('node:path');
const { once } = require('node:events');

const INPUT = path.resolve(
  'data/dictionary/english-wiktionary.jsonl.gz'
);

const OUTPUT = path.resolve(
  'data/dictionary/english-turkish-filtered.jsonl'
);

function isTurkish(item) {
  return (
    item.lang_code === 'tr' ||
    item.code === 'tr' ||
    item.lang === 'Turkish'
  );
}


function extractEntry(entry) {
  // Only English headwords
  if (entry.lang_code !== 'en') {
    return null;
  }

  // In this dataset, translations are at entry level.
  const translations = (entry.translations || [])
    .filter(isTurkish)
    .map(item => ({
      word: item.word,
      sense: item.sense,
      tags: item.tags,
      roman: item.roman
    }));

  if (translations.length === 0) {
    return null;
  }

  return {
    word: entry.word,
    language: 'English',
    languageCode: 'en',
    partOfSpeech: entry.pos || null,
    sounds: entry.sounds || [],
    forms: entry.forms || [],
    translations,
    senses: (entry.senses || []).map(sense => ({
      glosses: sense.glosses || [],
      raw_glosses: sense.raw_glosses || [],
      tags: sense.tags || [],
      examples: (sense.examples || []).map(example => ({
        text: example.text,
        ref: example.ref
      }))
    }))
  };
}

async function main() {
  if (!fs.existsSync(INPUT)) {
    throw new Error(`Input file not found: ${INPUT}`);
  }

  const input = fs.createReadStream(INPUT).pipe(
    zlib.createGunzip()
  );

  const reader = readline.createInterface({
    input,
    crlfDelay: Infinity
  });

  const output = fs.createWriteStream(OUTPUT, {
    encoding: 'utf8'
  });

  let processed = 0;
  let matched = 0;
  let errors = 0;

  console.log('Starting English → Turkish extraction...');
  console.log('Input:', INPUT);
  console.log('Output:', OUTPUT);

  try {
    for await (const line of reader) {
      if (!line.trim()) continue;

      processed++;

      try {
        const entry = JSON.parse(line);
        const result = extractEntry(entry);

        if (result) {
          if (!output.write(JSON.stringify(result) + '\n')) {
            await once(output, 'drain');
          }

          matched++;
        }
      } catch (error) {
        errors++;
      }

      if (processed % 100000 === 0) {
        console.log(
          `Processed: ${processed.toLocaleString()} | ` +
          `Matched: ${matched.toLocaleString()} | ` +
          `Errors: ${errors}`
        );
      }
    }

    output.end();
    await once(output, 'finish');

    console.log('\nExtraction completed!');
    console.log('Total entries:', processed.toLocaleString());
    console.log('English entries with Turkish translations:', matched.toLocaleString());
    console.log('Parsing errors:', errors);
    console.log('Output:', OUTPUT);
  } catch (error) {
    input.destroy();
    output.destroy();
    throw error;
  }
}

main().catch(error => {
  console.error('\nExtraction failed:', error);
  process.exitCode = 1;
});

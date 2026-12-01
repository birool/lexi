
const fs = require('fs');
const readline = require('readline');

const TARGETS = new Set([
  'light',
  'run',
  'book',
  'dictionary',
  'set'
]);

async function main() {
  const rl = readline.createInterface({
    input: fs.createReadStream(
      './data/dictionary/english-turkish-filtered.jsonl',
      { encoding: 'utf8' }
    ),
    crlfDelay: Infinity
  });

  for await (const line of rl) {
    const entry = JSON.parse(line);

    if (!TARGETS.has(entry.word?.toLowerCase())) {
      continue;
    }

    console.log('\n================================');
    console.log('WORD:', entry.word);
    console.log('PART OF SPEECH:', entry.partOfSpeech);

    console.log('\nTRANSLATIONS:');
    for (const item of entry.translations || []) {
      console.log('-', item.word, '|', item.sense || '');
    }

    console.log('\nDEFINITIONS AND EXAMPLES:');

    for (const sense of entry.senses || []) {
      console.log('Definition:', (sense.glosses || []).join('; '));

      for (const example of sense.examples || []) {
        console.log('Example:', example.text);
      }
    }
  }
}

main().catch(console.error);

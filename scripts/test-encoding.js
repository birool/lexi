const fs = require('fs');
const zlib = require('zlib');
const readline = require('readline');

const input = fs.createReadStream(
  './data/dictionary/english-wiktionary.jsonl.gz'
);

const rl = readline.createInterface({
  input: input.pipe(zlib.createGunzip())
});

rl.on('line', (line) => {
  try {
    const entry = JSON.parse(line);

    if (entry.word === 'dictionary' && entry.lang_code === 'en') {
      const translations = (entry.translations || [])
        .filter(t => t.lang_code === 'tr');

      console.log('English word:', entry.word);
      console.log('Turkish translations:');
      console.log(JSON.stringify(translations, null, 2));

      rl.close();
    }
  } catch (error) {
    console.error('Parsing error:', error.message);
  }
});
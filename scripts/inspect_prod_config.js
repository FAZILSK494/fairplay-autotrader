const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

const prodConfigIdx = text.indexOf('cbe={');
if (prodConfigIdx !== -1) {
  console.log(text.substring(prodConfigIdx, prodConfigIdx + 700));
}

// Also check `aq` (the brand config map)
const aqIdx = text.indexOf('aq(e)');
if (aqIdx !== -1) {
  console.log('--- BRAND MAP ---');
  console.log(text.substring(aqIdx - 500, aqIdx + 500));
} else {
  // search for function aq
  const match = text.match(/function aq\([a-zA-Z0-9, ]+\)\{/);
  if (match) {
    const idx = match.index;
    console.log('--- FUNCTION AQ ---');
    console.log(text.substring(idx, idx + 800));
  }
}

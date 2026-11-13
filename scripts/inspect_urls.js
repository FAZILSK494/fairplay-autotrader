const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

// Find all occurrences of king18.co and print surrounding context
let pos = 0;
while ((pos = text.indexOf('king18.co', pos)) !== -1) {
  console.log('--- KING18 OCCURRENCE ---');
  console.log(text.substring(Math.max(0, pos - 200), Math.min(text.length, pos + 300)));
  pos += 'king18.co'.length;
}

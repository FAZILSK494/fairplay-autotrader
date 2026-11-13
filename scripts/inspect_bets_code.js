const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

console.log('--- Search for "/bets" in bundle ---');
let pos = 0;
while ((pos = text.indexOf('/bets', pos)) !== -1) {
  console.log('--- OCCURRENCE OF /bets ---');
  console.log(text.substring(Math.max(0, pos - 250), Math.min(text.length, pos + 350)));
  pos += '/bets'.length;
}

console.log('\n--- Search for "/balance" in bundle ---');
pos = 0;
while ((pos = text.indexOf('/balance', pos)) !== -1) {
  console.log('--- OCCURRENCE OF /balance ---');
  console.log(text.substring(Math.max(0, pos - 150), Math.min(text.length, pos + 250)));
  pos += '/balance'.length;
}

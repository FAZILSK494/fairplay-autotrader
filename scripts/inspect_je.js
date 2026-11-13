const fs = require('fs');
const text = fs.readFileSync('ExchangeAllMarkets.js', 'utf8');

console.log('--- Search for je( calls ---');
let pos = 0;
while ((pos = text.indexOf('je(', pos)) !== -1) {
  console.log(text.substring(Math.max(0, pos - 150), Math.min(text.length, pos + 300)));
  console.log('---------------------------------');
  pos += 3;
}

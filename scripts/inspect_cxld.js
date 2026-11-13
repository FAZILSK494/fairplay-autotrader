const fs = require('fs');
const text = fs.readFileSync('ExchangeAllMarkets-CXLDxfBo.js', 'utf8');

let idx = 0;
while ((idx = text.toLowerCase().indexOf('cashout', idx)) !== -1) {
  console.log(`Pos ${idx}:`, text.substring(Math.max(0, idx - 60), Math.min(text.length, idx + 200)).replace(/\n/g, ' '));
  idx += 7;
}

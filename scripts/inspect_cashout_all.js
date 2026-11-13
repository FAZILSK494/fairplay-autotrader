const fs = require('fs');
const text = fs.readFileSync('ExchangeAllMarkets.js', 'utf8');

let idx = 0;
while ((idx = text.toLowerCase().indexOf('cashout', idx)) !== -1) {
  console.log(`Pos ${idx}:`, text.substring(Math.max(0, idx - 80), Math.min(text.length, idx + 180)).replace(/\n/g, ' '));
  idx += 7;
}

// Also check for 'Cash Out' with a space
idx = 0;
while ((idx = text.toLowerCase().indexOf('cash out', idx)) !== -1) {
  console.log(`[Cash out space] Pos ${idx}:`, text.substring(Math.max(0, idx - 80), Math.min(text.length, idx + 180)).replace(/\n/g, ' '));
  idx += 8;
}

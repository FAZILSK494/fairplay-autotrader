const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

const match = text.match(/(?:const|let|var|function)\s*Kge\s*=?/);
if (match) {
  const idx = match.index;
  console.log('--- Kge definition ---');
  console.log(text.substring(idx, idx + 1000));
}

// Let's also search for 'triggerBetStatus' or 'triggerFetchOrders'
console.log('\n--- triggerFetchOrders context ---');
let idx = 0;
while ((idx = text.indexOf('triggerFetchOrders', idx)) !== -1) {
  console.log(text.substring(Math.max(0, idx - 100), Math.min(text.length, idx + 250)));
  idx += 'triggerFetchOrders'.length;
}

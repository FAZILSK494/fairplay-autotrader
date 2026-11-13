const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

console.log('--- Search for triggerFetchOrders occurrences ---');
let idx = 0;
while ((idx = text.indexOf('triggerFetchOrders', idx)) !== -1) {
  console.log(text.substring(Math.max(0, idx - 80), Math.min(text.length, idx + 250)));
  console.log('---');
  idx += 'triggerFetchOrders'.length;
}

console.log('--- Search for WebSocket messages / emit / send ---');
let wsIdx = 0;
while ((wsIdx = text.indexOf('.send(', wsIdx)) !== -1) {
  console.log('[send]:', text.substring(Math.max(0, wsIdx - 80), Math.min(text.length, wsIdx + 200)));
  console.log('---');
  wsIdx += '.send('.length;
  if (wsIdx > 1000000) break;
}

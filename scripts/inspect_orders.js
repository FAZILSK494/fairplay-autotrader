const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

console.log('--- Find usages of triggerFetchOrders ---');
let idx = 0;
while ((idx = text.indexOf('.triggerFetchOrders', idx)) !== -1) {
  console.log(text.substring(Math.max(0, idx - 100), Math.min(text.length, idx + 400)));
  console.log('-----------------------------------');
  idx += '.triggerFetchOrders'.length;
}

console.log('--- Search for betting API call (e.g. /bet, /orders, /place-bet) ---');
// Search for URL strings with regex
const allPaths = [...text.matchAll(/["'`]([a-zA-Z0-9_\/.:-]+(?:order|bet|cashout|trade|market|stake|exchange)[a-zA-Z0-9_\/.:-]*)["'`]/gi)].map(m => m[1]);
const filtered = [...new Set(allPaths)].filter(p => (p.includes('/') || p.includes('http')) && !p.includes('node_modules') && !p.includes('react') && p.length < 80);
console.log(filtered.slice(0, 40));

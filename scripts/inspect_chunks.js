const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

const importRegex = /import\s*\(\s*["'](\.\/[^"']+)["']\s*\)/g;
const chunks = [...text.matchAll(importRegex)].map(m => m[1]);
console.log('Dynamic chunks found in bundle:');
console.log([...new Set(chunks)]);

// Also search for "/assets/" or ".js" strings
const assetRegex = /["']([a-zA-Z0-9_\/-]+\.js)["']/g;
const assets = [...text.matchAll(assetRegex)].map(m => m[1]);
console.log('Asset JS files:');
console.log([...new Set(assets)].filter(a => !a.includes('facebook') && !a.includes('cloudflare')));

const fs = require('fs');
const text = fs.readFileSync('UserRouter.js', 'utf8');

const importRegex = /import\s*\(\s*["'](\.\/[^"']+)["']\s*\)/g;
const chunks = [...text.matchAll(importRegex)].map(m => m[1]);
console.log('Dynamic chunks in UserRouter:');
console.log([...new Set(chunks)]);

// Also check for any .js references
const jsRefs = [...text.matchAll(/["']([a-zA-Z0-9_\/-]+\.js)["']/g)].map(m => m[1]);
console.log('JS references:', [...new Set(jsRefs)].slice(0, 30));

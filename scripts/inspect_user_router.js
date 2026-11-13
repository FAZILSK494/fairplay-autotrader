const fs = require('fs');
const text = fs.readFileSync('UserRouter.js', 'utf8');

console.log('--- Search for HTTP methods / endpoints in UserRouter.js ---');
const epMatches = [...text.matchAll(/(\/(?:api\/v\d\/|[a-zA-Z0-9_-]+\/v\d\/)[a-zA-Z0-9_\/-]+)/g)].map(m => m[1]);
console.log('Endpoints in UserRouter:', [...new Set(epMatches)]);

console.log('\n--- Search for cashout in UserRouter.js ---');
let cIdx = 0;
while ((cIdx = text.toLowerCase().indexOf('cashout', cIdx)) !== -1) {
  const snippet = text.substring(Math.max(0, cIdx - 100), Math.min(text.length, cIdx + 200));
  console.log('[CASHOUT]:', snippet.replace(/\n/g, ' '));
  console.log('---');
  cIdx += 7;
  if (cIdx > 100000) break;
}

console.log('\n--- Search for placeBet / bets in UserRouter.js ---');
const betKeywords = ['placebet', 'place_bet', '/bet', 'order', 'stake'];
for (const kw of betKeywords) {
  let bIdx = text.toLowerCase().indexOf(kw);
  if (bIdx !== -1) {
    console.log(`[KW: ${kw}]:`, text.substring(Math.max(0, bIdx - 100), Math.min(text.length, bIdx + 250)).replace(/\n/g, ' '));
    console.log('---');
  }
}

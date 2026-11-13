const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

console.log('--- Search for bet placement calls ---');
// Look for strings like "/bet" or "orders" or "place-bet" or "placeBet" or "cashout"
const matches = [...text.matchAll(/(\/(?:api\/v\d\/)?[a-zA-Z0-9_\/-]*(?:order|bet|cashout|stake|market|event|portfolio|balance|exposure|account|login)[a-zA-Z0-9_\/-]*)/gi)].map(m => m[1]);
const unique = [...new Set(matches)].filter(s => !s.includes('node_modules') && s.length > 2 && s.length < 60);
console.log('Endpoints found:', unique);

// Also search for axios / fetch / post / get request creators
console.log('\n--- Search for axios / post calls around bet placement ---');
const postKeywords = ['place_bet', 'placeBet', 'place-bet', 'betslip', 'cashout', 'order'];
for (const kw of postKeywords) {
  let idx = 0;
  while ((idx = text.toLowerCase().indexOf(kw.toLowerCase(), idx)) !== -1) {
    const snip = text.substring(Math.max(0, idx - 100), Math.min(text.length, idx + 200));
    if (snip.includes('post') || snip.includes('http') || snip.includes('url') || snip.includes('endpoint') || snip.includes('api')) {
      console.log(`[KW: ${kw}]:`, snip.replace(/\n/g, ' '));
      break;
    }
    idx += kw.length;
  }
}

const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

console.log('--- Search for API base URLs / config ---');
// Look for where king18 or mysportsfeed or hypex or api base url is set
const configIndex = text.indexOf('king18.co');
if (configIndex !== -1) {
  console.log(text.substring(Math.max(0, configIndex - 300), Math.min(text.length, configIndex + 500)));
}

console.log('\n--- Bet placement function / payload ---');
// Look for bet payload fields like "marketId", "selectionId", "stake", "price", "odds", "isBack"
const betPayloadRegex = /\{[^}]*(?:marketId|selectionId|runnerId|odds|price)[^}]*(?:stake|size)[^}]*\}/gi;
const betPayloads = [...text.matchAll(betPayloadRegex)].map(m => m[0]);
console.log('Bet payload patterns found:', betPayloads.slice(0, 5));

console.log('\n--- Cashout logic / endpoint ---');
let cIndex = 0;
while ((cIndex = text.toLowerCase().indexOf('cashout', cIndex)) !== -1) {
  const snippet = text.substring(Math.max(0, cIndex - 60), Math.min(text.length, cIndex + 140));
  if (snippet.includes('api') || snippet.includes('post') || snippet.includes('http') || snippet.includes('dispatch') || snippet.includes('payload') || snippet.includes('market')) {
    console.log('[CASHOUT SNIPPET]:', snippet.replace(/\n/g, ' '));
  }
  cIndex += 7;
}

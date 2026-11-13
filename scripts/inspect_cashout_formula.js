const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

console.log('--- Search for cashout calculation or formula in bundle ---');
// Search for functions that calculate cashout or profit/loss
const pnlMatches = [...text.matchAll(/([a-zA-Z0-9_$]+)\s*=\s*\([^)]*\)\s*=>\s*\{[^}]*(?:profit|exposure|cashout|hedge)[^}]*\}/gi)].map(m => m[0]);
console.log('PnL / Cashout functions found:', pnlMatches.length);
for (let i = 0; i < Math.min(5, pnlMatches.length); i++) {
  console.log(`[Func ${i}]:`, pnlMatches[i].substring(0, 200));
}

// Let's also search for 'cashout_confirm' or 'CASHOUT'
let idx = 0;
while ((idx = text.indexOf('cashout', idx)) !== -1) {
  const snip = text.substring(Math.max(0, idx - 40), Math.min(text.length, idx + 100));
  if (snip.includes('onClick') || snip.includes('button') || snip.includes('btn') || snip.includes('handle')) {
    console.log('[CASHOUT BTN]:', snip.replace(/\n/g, ' '));
  }
  idx += 7;
}

const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

const kgeIdx = text.indexOf('exchBetslip:Kge');
if (kgeIdx !== -1) {
  console.log('--- exchBetslip action creators / reducer ---');
  console.log(text.substring(Math.max(0, kgeIdx - 1500), Math.min(text.length, kgeIdx + 200)));
}

// Search for where triggerBetStatus or place bet thunk is defined
const placeBetThunkMatch = [...text.matchAll(/([a-zA-Z0-9_$]+)\s*=\s*(?:\([^)]*\)|[a-zA-Z0-9_$]+)\s*=>\s*async\s*([a-zA-Z0-9_$]+)\s*=>\s*\{[^}]*(?:betslip|place|odds|stake)[^}]*\}/gi)];
console.log('Async thunks matching betslip:', placeBetThunkMatch.length);

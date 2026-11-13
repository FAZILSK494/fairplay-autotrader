const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

console.log('--- URLs in bundle ---');
const urlRegex = /https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9_.~%-]*){0,4}/g;
const urls = [...text.matchAll(urlRegex)].map(m => m[0]);
const uniqueUrls = [...new Set(urls)].filter(u => !u.includes('w3.org') && !u.includes('google') && !u.includes('facebook'));
console.log(uniqueUrls.slice(0, 30));

console.log('\n--- API / Endpoints in bundle ---');
const endpointRegex = /["'`](\/api\/[a-zA-Z0-9_\/-]+|\/v\d\/[a-zA-Z0-9_\/-]+|[\/a-zA-Z0-9_-]*(?:bet|stake|cashout|odds|market|event|match|balance|user|login|auth)[\/a-zA-Z0-9_-]*)["'`]/gi;
const endpoints = [...text.matchAll(endpointRegex)].map(m => m[1]);
const uniqueEndpoints = [...new Set(endpoints)].filter(s => s.length > 3 && s.length < 50 && (s.startsWith('/') || s.includes('/')));
console.log(uniqueEndpoints.slice(0, 60));

console.log('\n--- WebSocket or Socket.io keywords ---');
const wsRegex = /wss?:\/\/[^\s"'`]+|socket\.io|WebSocket|stomp/gi;
const wsMatches = [...text.matchAll(wsRegex)].map(m => m[0]);
console.log([...new Set(wsMatches)]);

console.log('\n--- Keyword search around bet / cashout / order ---');
const sampleKeywords = ['placebet', 'cashout', 'cash-out', 'stake', 'unmatched', 'matched', 'exposure', 'bookmaker'];
for (const kw of sampleKeywords) {
  let idx = 0;
  let count = 0;
  while ((idx = text.toLowerCase().indexOf(kw, idx)) !== -1 && count < 3) {
    const snippet = text.substring(Math.max(0, idx - 80), Math.min(text.length, idx + 120));
    console.log(`[KW: ${kw}] -> ...${snippet.replace(/\n/g, ' ')}...`);
    idx += kw.length;
    count++;
  }
}

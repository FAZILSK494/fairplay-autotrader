const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

// Find where Qr is defined
const qrDefMatch = text.match(/[a-zA-Z0-9_$]+\.create\(\{[^}]*baseURL[^}]*\}\)/);
console.log('Axios instances:');
const axiosInstances = [...text.matchAll(/([a-zA-Z0-9_$]+)\s*=\s*([a-zA-Z0-9_$]+)\.create\(\s*\{([^}]+)\}\s*\)/g)].map(m => ({
  name: m[1],
  config: m[3]
}));
console.log('Axios instances found:', axiosInstances);

console.log('\n--- All calls on Qr (Qr.get, Qr.post, etc.) ---');
const qrCalls = [...text.matchAll(/Qr\.(get|post|put|delete|patch)\(([^)]+)\)/g)].map(m => `${m[1].toUpperCase()}: ${m[2].substring(0, 100)}`);
console.log('Qr calls:', qrCalls);

console.log('\n--- Other axios/http calls (look for .post( or .get( with backticks or quotes) ---');
const httpCalls = [...text.matchAll(/\.([a-z]+)\(\s*([`"'][^`"']*(?:bet|order|market|wallet|cashout|game|event|sport)[^`"']*[`"'])/gi)].map(m => `${m[1]}: ${m[2]}`);
console.log('HTTP calls found:', [...new Set(httpCalls)]);

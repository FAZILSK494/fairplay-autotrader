const fs = require('fs');
const text = fs.readFileSync('macbook_bundle.js', 'utf8');

const instances = ['ube', 'Ph', '_be', 'Ibe', 'Rbe'];
for (const inst of instances) {
  const calls = [...text.matchAll(new RegExp(`${inst}\\.(get|post|put|delete|patch)\\(([^)]+)\\)`, 'g'))].map(m => `${m[1].toUpperCase()}: ${m[2].substring(0, 120)}`);
  console.log(`\n--- Calls on ${inst} ---`);
  console.log(calls);
}

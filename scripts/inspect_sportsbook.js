const fs = require('fs');

for (const file of ['ExchangeSportsBook.js', 'MyBetsView.js', 'exchangeSportsSelectors.js']) {
  console.log(`\n================= ${file} =================`);
  const text = fs.readFileSync(file, 'utf8');
  
  // Search for endpoints or urls
  const endpoints = [...text.matchAll(/(\/(?:api\/v\d\/|[a-zA-Z0-9_-]+\/v\d\/)[a-zA-Z0-9_\/-]+)/g)].map(m => m[1]);
  console.log('Endpoints:', [...new Set(endpoints)]);
  
  // Search for cashout
  let cIdx = 0;
  while ((cIdx = text.toLowerCase().indexOf('cashout', cIdx)) !== -1) {
    console.log('[CASHOUT]:', text.substring(Math.max(0, cIdx - 60), Math.min(text.length, cIdx + 140)).replace(/\n/g, ' '));
    cIdx += 7;
  }
  
  // Search for dynamic imports or asset dependencies
  const imports = [...text.matchAll(/import\s*\(\s*["'](\.\/[^"']+)["']\s*\)|from\s*["'](\.[^"']+)["']/g)].map(m => m[1] || m[2]);
  if (imports.length) console.log('Imports:', [...new Set(imports)]);
}

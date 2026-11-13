const fs = require('fs');
const path = require('path');

const chunksDir = path.join(__dirname, 'fairplay_chunks');
const files = fs.readdirSync(chunksDir);

for (const f of files) {
  if (!f.endsWith('.js')) continue;
  const content = fs.readFileSync(path.join(chunksDir, f), 'utf8');
  let idx = 0;
  while ((idx = content.indexOf('cashout', idx)) !== -1) {
    const start = Math.max(0, idx - 150);
    const end = Math.min(content.length, idx + 250);
    const snippet = content.substring(start, end).replace(/\n/g, ' ');
    if (snippet.includes('/exchange/') || snippet.includes('marketId') || snippet.includes('market') || snippet.includes('order')) {
      console.log(`\n================== [${f}] ==================`);
      console.log(snippet);
    }
    idx += 'cashout'.length + 100;
  }
}


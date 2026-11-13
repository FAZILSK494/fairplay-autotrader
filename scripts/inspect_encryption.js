const fs = require('fs');
const path = require('path');

const chunksDir = path.join(__dirname, 'fairplay_chunks');
const files = fs.readdirSync(chunksDir);

for (const f of files) {
  if (!f.endsWith('.js')) continue;
  const content = fs.readFileSync(path.join(chunksDir, f), 'utf8');
  let idx = 0;
  while ((idx = content.indexOf('ENABLE_ENCRY_DECRYP', idx)) !== -1) {
    const start = Math.max(0, idx - 200);
    const end = Math.min(content.length, idx + 400);
    console.log(`\n================== [${f}] Match at ${idx} ==================`);
    console.log(content.substring(start, end));
    idx += 'ENABLE_ENCRY_DECRYP'.length + 100;
  }
}


const fs = require('fs');
const path = require('path');

const chunksDir = path.join(__dirname, 'fairplay_chunks');
const files = fs.readdirSync(chunksDir);

const target = '/exchange/order/cashout';
for (const f of files) {
  if (!f.endsWith('.js')) continue;
  const content = fs.readFileSync(path.join(chunksDir, f), 'utf8');
  let idx = 0;
  while ((idx = content.indexOf(target, idx)) !== -1) {
    const start = Math.max(0, idx - 500);
    const end = Math.min(content.length, idx + 800);
    console.log(`\n================== [${f}] Match at ${idx} ==================`);
    console.log(content.substring(start, end));
    idx += target.length + 100;
  }
}

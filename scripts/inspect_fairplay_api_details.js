const fs = require('fs');
const path = require('path');

const chunksDir = path.join(__dirname, 'fairplay_chunks');
const files = fs.readdirSync(chunksDir);

const patterns = [
  /\/auth\/login/,
  /\/exchange\/order/,
  /\/exchange\/odds/,
  /utr2-prod/,
  /max247/,
  /fawk\.app/,
  /token/,
  /cashout/
];

console.log('Analyzing Fairplay chunks in detail...');

for (const f of files) {
  if (!f.endsWith('.js')) continue;
  const content = fs.readFileSync(path.join(chunksDir, f), 'utf8');

  for (const ep of ['/auth/login', '/exchange/order', '/exchange/odds/inPlayAndPopularEvents', '/exchange/odds/market/', '/exchange/order/cashout', 'b89.max247.co', 'utr2-prod.apiback.cc']) {
    let idx = 0;
    while ((idx = content.indexOf(ep, idx)) !== -1) {
      const start = Math.max(0, idx - 200);
      const end = Math.min(content.length, idx + 400);
      console.log(`\n================== [${f}] Match: "${ep}" ==================`);
      console.log(content.substring(start, end).replace(/\n/g, ' '));
      idx += ep.length + 500;
    }
  }
}


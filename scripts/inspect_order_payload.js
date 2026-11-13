const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'fairplay_chunks', '952-ebd881724a8954d7.js');
const content = fs.readFileSync(file, 'utf8');

const target = '/exchange/order';
let idx = 0;
while ((idx = content.indexOf(target, idx)) !== -1) {
  const start = Math.max(0, idx - 1000);
  const end = Math.min(content.length, idx + 1500);
  console.log(`\n================== Match at ${idx} ==================`);
  console.log(content.substring(start, end));
  idx += target.length + 100;
}


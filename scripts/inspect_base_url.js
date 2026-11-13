const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'fairplay_chunks', '3214-8af84555bd3e7309.js');
const content = fs.readFileSync(file, 'utf8');

const target = 'b89.max247.co';
let idx = content.indexOf(target);
if (idx !== -1) {
  const start = Math.max(0, idx - 500);
  const end = Math.min(content.length, idx + 1000);
  console.log(content.substring(start, end));
}


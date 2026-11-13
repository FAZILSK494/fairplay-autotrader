const fs = require('fs');
const path = require('path');
const chunksDir = path.join(__dirname, 'fairplay_chunks');
const files = fs.readdirSync(chunksDir);

const urls = new Set();
for (const f of files) {
  if (!f.endsWith('.js')) continue;
  const content = fs.readFileSync(path.join(chunksDir, f), 'utf8');
  const regex = /(wss?:\/\/[^\s"'`]+)/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    urls.add(match[1]);
  }
}
console.log('Discovered WebSocket / MQTT URLs:');
for (const u of urls) {
  console.log(' ->', u);
}


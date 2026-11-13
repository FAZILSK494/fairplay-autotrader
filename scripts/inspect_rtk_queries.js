const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'fairplay_chunks', '838-243bd986ba0bac52.js');
const content = fs.readFileSync(file, 'utf8');

const regex = /([a-zA-Z0-9_]+):\s*e\.(query|mutation)\(\{[^}]+\}\)/g;
let match;
while ((match = regex.exec(content)) !== null) {
  console.log('API operation:', match[0].substring(0, 300));
}


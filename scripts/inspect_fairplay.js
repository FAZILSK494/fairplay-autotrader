const https = require('https');
const fs = require('fs');

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
    }).on('error', reject);
  });
}

async function run() {
  console.log('Fetching https://fairplay1.ws/ ...');
  const res = await fetch('https://fairplay1.ws/');
  console.log('Status:', res.statusCode);
  const html = res.body;

  // Save HTML for offline analysis if needed
  fs.writeFileSync('scripts/fairplay_home.html', html);
  console.log('Saved scripts/fairplay_home.html (length:', html.length, ')');

  // Find script tags
  const scriptRegex = /src="(\/_next\/static\/chunks\/[^"]+)"/g;
  let match;
  const scripts = [];
  while ((match = scriptRegex.exec(html)) !== null) {
    scripts.push(match[1]);
  }
  console.log('\nFound JS chunks:', scripts.length);
  scripts.forEach(s => console.log(' - ' + s));

  // Find all URLs mentioned in the HTML
  const urlRegex = /(https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}[^\s"'<>]*)/gi;
  const urls = new Set();
  while ((match = urlRegex.exec(html)) !== null) {
    urls.add(match[1]);
  }
  console.log('\nExternal URLs in HTML:');
  for (const u of urls) {
    if (u.includes('api') || u.includes('fairplay') || u.includes('socket') || u.includes('exchange') || u.includes('auth')) {
      console.log(' -> ' + u);
    }
  }

  // Check for Next.js buildId or runtime config
  const buildIdMatch = html.match(/"buildId":"([^"]+)"/);
  if (buildIdMatch) {
    console.log('\nNext.js buildId:', buildIdMatch[1]);
  }
}

run().catch(console.error);


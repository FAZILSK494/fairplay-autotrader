const https = require('https');
const fs = require('fs');
const path = require('path');

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

const chunksDir = path.join(__dirname, 'fairplay_chunks');
if (!fs.existsSync(chunksDir)) {
  fs.mkdirSync(chunksDir);
}

const chunkFiles = [
  'main-app-69108d573650badb.js',
  '273acdc0-b709b87c6b8ad50d.js',
  '9662-0374ec3d84c73162.js',
  '3207-4e9db71ab3135d60.js',
  '6439-29714f28c8fd3fb1.js',
  '3740-498f72792da6e03b.js',
  '5531-431549b028f82477.js',
  '6210-4fb48ace5f5415ef.js',
  '7287-bb6c8aac4e546934.js',
  '5696-5d2cc68bc513e5d9.js',
  '4859-eed52db616cc7324.js',
  '8203-4c2497d7b5a0662a.js',
  '838-243bd986ba0bac52.js',
  '8691-1f966a79901a15bd.js',
  '1391-015276ef8da2ff3a.js',
  '4704-02c8076bb5f9f441.js',
  '952-ebd881724a8954d7.js',
  '3214-8af84555bd3e7309.js',
  '3944-15a7f28c625d5ce4.js',
  '4809-b984171c6665703d.js',
  '5245-f035917c53eddde9.js',
  '722-20092f45cb40f07e.js',
  '9473-b3413250af4da88d.js',
  '5233-2d556e05de7420fe.js',
  'eef9e134-894050aabcfb752f.js',
  'de82efc7-ddae6ffcc16bbad4.js',
  '818-4bb46431ae33aad7.js',
  '6141-83f59eb29b60fb6f.js',
  '6055-910de3f61d963611.js',
  '8492-e63f21647a439b87.js',
  '2715-2e5a8f0e38f409b1.js',
  '8872-123d9aef896d6106.js',
  '6076-bf09e21c47e498bc.js',
  '3394-417cdd49b5e9b986.js',
  '6747-c0cc5c4cd3a88a32.js',
  '3606-2823c348e4304884.js',
  '2809-4d21b88f1b7abb79.js',
  'webpack-92916b17aa92e007.js'
];

async function run() {
  console.log('Downloading and scanning chunks for API endpoints...');
  
  const allEndpoints = new Set();
  const allDomains = new Set();
  const allInterestingSnippets = [];

  for (const file of chunkFiles) {
    const filePath = path.join(chunksDir, file);
    let content = '';
    if (fs.existsSync(filePath)) {
      content = fs.readFileSync(filePath, 'utf8');
    } else {
      try {
        content = await fetch(`https://fairplay1.ws/_next/static/chunks/${file}`);
        fs.writeFileSync(filePath, content);
      } catch (err) {
        console.error('Failed to fetch', file, err.message);
        continue;
      }
    }

    // Search for API paths
    const pathRegex = /["'](\/(?:api|v[0-9]|exchange|sports|bet|auth|order|market|user|wallet|socket|ws)\/[a-zA-Z0-9_\-\/]+)["']/g;
    let match;
    while ((match = pathRegex.exec(content)) !== null) {
      allEndpoints.add(match[1]);
    }

    // Search for URLs
    const urlRegex = /(https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?::[0-9]+)?(?:\/[^\s"']*)?)/gi;
    while ((match = urlRegex.exec(content)) !== null) {
      allDomains.add(match[1]);
    }

    // Search for keywords: placeBet, cashout, odds, bookmaker, session
    const keywords = ['placeBet', 'place-bet', 'place_bet', 'cashout', 'cash-out', 'order', 'stake', 'liability', 'token', 'Authorization', 'exchange'];
    for (const kw of keywords) {
      let idx = 0;
      while ((idx = content.indexOf(kw, idx)) !== -1) {
        const start = Math.max(0, idx - 80);
        const end = Math.min(content.length, idx + 120);
        allInterestingSnippets.push(`[${file}] ...${content.substring(start, end).replace(/\n/g, ' ')}...`);
        idx += kw.length + 500; // Skip ahead
      }
    }
  }

  console.log('\n--- DISCOVERED ENDPOINTS ---');
  for (const ep of allEndpoints) {
    console.log(ep);
  }

  console.log('\n--- DISCOVERED URLS & HOSTS ---');
  for (const d of allDomains) {
    if (d.includes('api') || d.includes('fairplay') || d.includes('ws') || d.includes('socket') || d.includes('sports')) {
      console.log(d);
    }
  }

  console.log('\n--- SAMPLE RELEVANT CODE SNIPPETS (first 25) ---');
  allInterestingSnippets.slice(0, 25).forEach(s => console.log(s));
}

run().catch(console.error);


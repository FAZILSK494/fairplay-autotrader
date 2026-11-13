const https = require('https');

function testApi(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Origin': 'https://fairplay1.ws',
        'Referer': 'https://fairplay1.ws/',
        'Accept': 'application/json, text/plain, */*'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data.substring(0, 500) });
        }
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('Testing https://b89.max247.co/api/exchange/odds/inPlayAndPopularEvents ...');
  try {
    const res = await testApi('https://b89.max247.co/api/exchange/odds/inPlayAndPopularEvents');
    console.log('Status:', res.status);
    if (res.data) {
      console.log('Success!', Object.keys(res.data));
      console.log('Sample data:', JSON.stringify(res.data).substring(0, 1000));
    } else {
      console.log('Raw output:', res.raw);
    }
  } catch (err) {
    console.error('Error:', err.message);
  }
}

run();


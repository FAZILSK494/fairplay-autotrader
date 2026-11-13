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
  console.log('Testing https://b89.max247.co/api/public/exchange/odds/inPlayAndPopularEvents ...');
  try {
    const res = await testApi('https://b89.max247.co/api/public/exchange/odds/inPlayAndPopularEvents');
    console.log('Status:', res.status);
    if (res.data) {
      console.log('Success! Result keys:', Object.keys(res.data));
      if (res.data.result) {
        console.log('Result keys:', Object.keys(res.data.result));
        const inPlay = res.data.result.inPlayEvents || [];
        console.log('In-play events count:', inPlay.length);
        if (inPlay.length > 0) {
          console.log('First in-play event:', JSON.stringify(inPlay[0], null, 2).substring(0, 800));
        }
      } else {
        console.log('Data:', JSON.stringify(res.data).substring(0, 500));
      }
    } else {
      console.log('Raw output:', res.raw);
    }
  } catch (err) {
    console.error('Error:', err.message);
  }
}

run();


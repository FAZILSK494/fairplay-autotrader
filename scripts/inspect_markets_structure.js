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
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    }).on('error', reject);
  });
}

async function run() {
  const inplayRes = await testApi('https://b89.max247.co/api/public/exchange/odds/inPlayAndPopularEvents');
  const events = inplayRes.data?.result?.inPlayEvents || [];
  
  // Find cricket, football, tennis
  const cricket = events.find(e => e.eventTypeId === '4');
  const football = events.find(e => e.eventTypeId === '1');
  const tennis = events.find(e => e.eventTypeId === '2');

  for (const item of [cricket, football, tennis].filter(Boolean)) {
    console.log(`\n=================== Event: ${item.event?.name} (${item.event?.id}) Sport: ${item.eventTypeId} ===================`);
    const url = `https://b89.max247.co/api/public/exchange/odds/sma-event/events/${item.eventTypeId}/${item.event?.id}`;
    const res = await testApi(url);
    if (res.data?.result) {
      console.log(`Markets count: ${res.data.result.length}`);
      for (const m of res.data.result) {
        console.log(` - Market: "${m.name}" ID: ${m.id} btype: ${m.btype} mtype: ${m.mtype} runners: ${m.runners?.length}`);
        if (m.runners && m.runners.length > 0) {
          console.log(`   Sample Runner 1: ${m.runners[0].name} (ID: ${m.runners[0].id})`);
          console.log(`   Back: ${JSON.stringify(m.runners[0].back)}`);
          console.log(`   Lay:  ${JSON.stringify(m.runners[0].lay)}`);
        }
      }
    }
  }
}

run();


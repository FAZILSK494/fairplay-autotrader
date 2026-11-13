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
  const inplayRes = await testApi('https://b89.max247.co/api/public/exchange/odds/inPlayAndPopularEvents');
  const events = inplayRes.data?.result?.inPlayEvents || [];
  
  // Find cricket (eventTypeId 4) or football (eventTypeId 1)
  const sportsEvents = events.filter(e => e.eventTypeId === '4' || e.eventTypeId === '1' || e.eventTypeId === '2');
  console.log(`Found ${sportsEvents.length} live sports in-play events.`);
  
  if (sportsEvents.length > 0) {
    const target = sportsEvents[0];
    console.log('Selected Event:', target.event?.name, 'EventType:', target.eventTypeId, 'MarketId:', target.market?.id);
    
    // Test fetching event market odds
    const eventId = target.event?.id;
    const eventTypeId = target.eventTypeId;
    const url1 = `https://b89.max247.co/api/public/exchange/odds/sma-event/events/${eventTypeId}/${eventId}`;
    console.log('\nFetching SMA event:', url1);
    const res1 = await testApi(url1);
    console.log('Status:', res1.status);
    if (res1.data) {
      console.log('Markets count:', res1.data?.result?.length || Object.keys(res1.data));
      console.log('Preview:', JSON.stringify(res1.data).substring(0, 800));
    }
  }
}

run();


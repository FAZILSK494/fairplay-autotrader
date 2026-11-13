const http = require('http');
const https = require('https');

const PORT = 3001;

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Handle Scorecard Widget Directly
  if (req.url.startsWith('/scorecard')) {
    const parsedUrl = new URL(req.url, 'http://localhost:3001');
    const eventId = parsedUrl.searchParams.get('eventId') || '';
    const sportId = parsedUrl.searchParams.get('sportId') || '1';
    const matchName = parsedUrl.searchParams.get('name') || 'Live Match';

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Live Scorecard</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background-color: #120e0b;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      overflow-x: hidden;
      min-height: 220px;
    }
    #scorecard-container { width: 100%; min-height: 220px; }
    .sc-loading-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 200px;
      padding: 20px;
      gap: 12px;
    }
    .sc-spinner {
      width: 32px;
      height: 32px;
      border: 3px solid rgba(255, 122, 89, 0.2);
      border-top-color: #ff7a59;
      border-radius: 50%;
      animation: scSpin 0.8s linear infinite;
    }
    @keyframes scSpin { to { transform: rotate(360deg); } }
    .sc-status-title {
      font-size: 13px;
      font-weight: 700;
      color: #ff7a59;
      letter-spacing: 0.5px;
    }
    .sc-match-title { font-size: 11px; color: #9ca3af; text-align: center; }
  </style>
  <script>
    (function (a, b, c, d, e, f) {
      a[e] = a[e] || function () { (a[e].q = a[e].q || []).push(arguments); };
      a[e].l = 1 * new Date(); a[e].o = f;
      var g = b.createElement(c); var h = b.getElementsByTagName(c)[0];
      g.async = 1; g.src = d; g.setAttribute("n", e); h.parentNode.insertBefore(g, h);
    })(window, document, "script", "https://ws-cdn001.akamaized.net/8ee45b574e2781d581b0b0a133803906/widgetloader", "SIR", { theme: false, language: "en" });
  </script>
</head>
<body>
  <div id="scorecard-container">
    <div id="loading" class="sc-loading-state">
      <div class="sc-spinner"></div>
      <div class="sc-status-title">LOADING REAL-TIME SCORECARD...</div>
      <div class="sc-match-title">${matchName}</div>
    </div>
  </div>
  <script>
    (async function() {
      const eventId = ${JSON.stringify(eventId)};
      const sportId = ${JSON.stringify(sportId)};
      let finalMatchId = '';

      if (eventId.startsWith('sr:match:')) {
        finalMatchId = eventId.replace('sr:match:', '');
      } else {
        try {
          const res = await fetch('https://api.mysportsfeed.io/api/v1/feed/get-sr-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eventId: eventId })
          });
          if (res.ok) {
            const data = await res.json();
            if (data && data.status === 'RS_OK' && data.srEventDetails && data.srEventDetails.srEventId) {
              finalMatchId = data.srEventDetails.srEventId.replace('sr:match:', '');
            }
          }
        } catch (e) {
          console.warn('SR resolve error:', e);
        }
      }

      const target = document.getElementById('scorecard-container');
      if (!finalMatchId) {
        finalMatchId = eventId;
      }

      target.innerHTML = '<div class="sr-widget-1" style="min-height:220px; width:100%;"></div>';
      const isCricket = (sportId === '4' || sportId === 'sr:sport:21');
      const widgetType = isCricket ? 'match.lmtlight' : 'match.lmtPlus';

      try {
        window.SIR('addWidget', '.sr-widget-1', widgetType, {
          matchId: finalMatchId,
          theme: 'dark'
        });
      } catch (err) {
        console.error('Widget render err:', err);
      }

      setInterval(function() {
        const el = document.querySelector('.sr-widget-1');
        if (el) {
          const h = el.scrollHeight || el.getBoundingClientRect().height;
          if (h > 50) {
            window.parent && window.parent.postMessage({ type: 'SCORECARD_HEIGHT', height: h }, '*');
          }
        }
      }, 1500);
    })();
  </script>
</body>
</html>`;

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }

  let targetHost = 'api.king18.co';
  let targetPath = req.url;

  if (req.url.startsWith('/catalog/')) {
    targetHost = 'catalog.king18.co';
  } else if (req.url.startsWith('/reports/') || req.url.startsWith('/reporting/')) {
    targetHost = 'reporting.king18.co';
  } else if (req.url.startsWith('/telegram/')) {
    targetHost = 'api.telegram.org';
    targetPath = req.url.replace('/telegram', '');
  }

  const forwardHeaders = { ...req.headers };
  delete forwardHeaders['host'];
  delete forwardHeaders['origin'];
  delete forwardHeaders['referer'];

  forwardHeaders['Host'] = targetHost;
  if (!req.url.startsWith('/telegram/')) {
    forwardHeaders['Origin'] = 'https://macbook365.live';
    forwardHeaders['Referer'] = 'https://macbook365.live/';
  }

  const options = {
    hostname: targetHost,
    port: 443,
    path: targetPath,
    method: req.method,
    headers: forwardHeaders,
  };

  const proxyReq = https.request(options, (proxyRes) => {
    console.log(`[PROXY] ${req.method} ${req.url} -> ${proxyRes.statusCode}`);
    let resBody = '';
    const headers = { ...proxyRes.headers, 'access-control-allow-origin': '*' };
    res.writeHead(proxyRes.statusCode, headers);
    proxyRes.on('data', chunk => { resBody += chunk; });
    proxyRes.on('end', () => {
      if (proxyRes.statusCode >= 400) {
        console.log(`[PROXY ERR BODY]`, resBody.substring(0, 200));
      }
    });
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    console.error(`[PROXY REQ ERROR]`, err.message);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: err.message }));
  });

  req.pipe(proxyReq);
});

server.listen(PORT, () => {
  console.log(`CORS Proxy running on http://localhost:${PORT}`);
});

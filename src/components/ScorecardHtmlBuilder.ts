export function buildScorecardHtml(params: {
  eventId: string;
  sportId: string;
  eventName: string;
  srEventId?: string;
}): string {
  const { eventId, sportId, eventName, srEventId } = params;
  const isCricket = sportId === '4' || sportId === 'sr:sport:21';
  const defaultWidget = isCricket ? 'match.lmtlight' : 'match.lmtPlus';
  const escapedName = (eventName || 'Live In-Play Match').replace(/["'<>]/g, '');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Live Scorecard</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      background-color: #120e0b;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      overflow-x: hidden;
      min-height: 220px;
      width: 100%;
    }
    #scorecard-container {
      width: 100%;
      min-height: 220px;
    }
    .sc-loading-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 200px;
      padding: 24px 16px;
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
    .sc-match-title {
      font-size: 11px;
      color: #9ca3af;
      text-align: center;
      font-weight: 500;
    }
    .sr-widget-1 {
      width: 100% !important;
      background: transparent !important;
    }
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
      <div class="sc-status-title">CONNECTING REAL-TIME LIVE SCORECARD...</div>
      <div class="sc-match-title">${escapedName}</div>
    </div>
  </div>

  <script>
    (function() {
      const matchName = ${JSON.stringify(escapedName)};
      const initialMatchId = ${JSON.stringify((srEventId || '').replace('sr:match:', ''))};
      const eventId = ${JSON.stringify(eventId)};
      const sportId = ${JSON.stringify(String(sportId || '1'))};
      const defaultWidget = ${JSON.stringify(defaultWidget)};

      async function bootScorecard() {
        let finalMatchId = initialMatchId;

        if (!finalMatchId) {
          if (eventId && eventId.startsWith('sr:match:')) {
            finalMatchId = eventId.replace('sr:match:', '');
          } else if (eventId) {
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
              console.warn('Sportradar resolution error:', e);
            }
          }
        }

        const target = document.getElementById('scorecard-container');
        if (!finalMatchId) {
          if (sportId === '4') {
            target.innerHTML = '<div id="crex-container" style="min-height:220px;"></div>';
            loadCrexCricket(eventId, target);
            return;
          }
          finalMatchId = eventId;
        }

        target.innerHTML = '<div class="sr-widget-1" style="min-height:220px; width:100%;"></div>';

        try {
          window.SIR('addWidget', '.sr-widget-1', defaultWidget, {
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
            if (h > 60) {
              const payload = JSON.stringify({ type: 'SCORECARD_HEIGHT', height: h });
              if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                window.ReactNativeWebView.postMessage(payload);
              }
              if (window.parent && window.parent.postMessage) {
                window.parent.postMessage({ type: 'SCORECARD_HEIGHT', height: h }, '*');
              }
            }
          }
        }, 1500);
      }

      function loadCrexCricket(evtId, el) {
        const script = document.createElement('script');
        script.src = 'https://sdk.indisports.live/v2/scorecard-sdk-v2.umd.js';
        script.async = true;
        script.onload = function() {
          if (window.ScorecardV2 && typeof window.ScorecardV2.loadScorecard === 'function') {
            window.ScorecardV2.loadScorecard({
              containerId: 'crex-container',
              eventId: evtId,
              baseUrl: 'https://cc-distributor.indisports.live',
              theme: 'dark',
              lang: 'en'
            });
          }
        };
        document.body.appendChild(script);
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootScorecard);
      } else {
        bootScorecard();
      }
    })();
  </script>
</body>
</html>`;
}


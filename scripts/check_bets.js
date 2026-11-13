/**
 * MacBook365 / King18 Live Bet Verification Script
 * 
 * Usage:
 *   node scripts/check_bets.js [JWT_TOKEN]
 * 
 * Or set environment variable:
 *   $env:MACBOOK_TOKEN="your_jwt_token_here"
 *   node scripts/check_bets.js
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// Try to read token from command line argument or environment variable
let token = process.argv[2] || process.env.MACBOOK_TOKEN || '';

// If no token passed, try to look for saved wallet/token in common local paths
if (!token) {
  try {
    // Check if proxy has captured any recent auth token or read from .env if present
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf8');
      const match = envContent.match(/MACBOOK_TOKEN=["']?([^"'\r\n]+)["']?/);
      if (match) token = match[1];
    }
  } catch (e) {
    // ignore
  }
}

function makeRequest(hostname, requestPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname,
      port: 443,
      path: requestPath,
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Origin': 'https://macbook365.live',
        'Referer': 'https://macbook365.live/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        ...headers,
      },
      timeout: 10000,
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out after 10s'));
    });
    req.end();
  });
}

async function verifyBets() {
  console.log('\n========================================================');
  console.log('  🔍 MACBOOK365 / KING18 REAL BET VERIFICATION SCRIPT   ');
  console.log('========================================================\n');

  if (!token) {
    console.log('⚠️  NO JWT AUTH TOKEN PROVIDED.');
    console.log('\nHow to run:');
    console.log('  node scripts/check_bets.js <YOUR_JWT_TOKEN>');
    console.log('\nWhere to find your JWT token:');
    console.log('  1. Open the app in Realtime Mode, tap 🔑 SYNC (or look in Settings).');
    console.log('  2. Or in your browser on macbook365.live:');
    console.log('     Press F12 -> Application -> Session Storage -> "jwt_token"\n');
    console.log('--------------------------------------------------------');
    console.log('Testing connection to MacBook365 reporting server...\n');

    try {
      // Test server reachability without token
      const ping = await makeRequest('reporting.king18.co', '/reports/v2/orders/:search');
      console.log(`📡 Reporting Server Reachable: HTTP ${ping.status} (Authentication required)`);
    } catch (e) {
      console.log(`❌ Network Error: ${e.message}`);
    }
    return;
  }

  const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;

  // 1. Fetch Real Balance & Exposure
  console.log('📡 [1/3] Checking Live Account Balance & Exposure...');
  try {
    const balRes = await makeRequest('api.king18.co', '/api/v1/user/balance', {
      'Authorization': authHeader,
    });

    if (balRes.status === 200 && balRes.data) {
      const b = balRes.data.data || balRes.data;
      console.log('--------------------------------------------------------');
      console.log(`👤 User AID:          ${b.aid || 'N/A'}`);
      console.log(`💰 Real Balance:       ₹${b.balance ?? 'N/A'}`);
      console.log(`⚠️ Active Exposure:    ₹${b.exposure ?? '0'}`);
      console.log(`💵 Available Balance:  ₹${b.availableBalance ?? 'N/A'}`);
      console.log('--------------------------------------------------------\n');

      if (Number(b.exposure) > 0) {
        console.log(`🟢 CONFIRMED: You currently have ₹${b.exposure} in ACTIVE BET EXPOSURE on the exchange!`);
      } else {
        console.log('ℹ️  Current exposure is ₹0. (No funds locked in unmatched/open bets)');
      }
    } else {
      console.log(`⚠️ Balance check returned HTTP ${balRes.status}:`, balRes.data?.message || balRes.raw || 'Session may be expired');
    }
  } catch (err) {
    console.log(`❌ Failed to check balance: ${err.message}`);
  }

  // 2. Fetch Open Bets from Reporting Server
  console.log('\n📡 [2/3] Fetching Live Open Bets (/reports/v2/orders/:search)...');
  try {
    const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const endDate = new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString();

    const ordersRes = await makeRequest(
      'reporting.king18.co',
      `/reports/v2/orders/:search?reportType=ORDER_LIST&status=Open&sortOrder=DESC&pageSize=25&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
      { 'Authorization': authHeader }
    );

    if (ordersRes.status === 200 && ordersRes.data) {
      const orders = ordersRes.data.orders || [];
      console.log(`\n📋 TOTAL OPEN BETS FOUND: ${orders.length}\n`);

      if (orders.length === 0) {
        console.log('ℹ️  No open bets currently pending.');
      } else {
        orders.forEach((ord, i) => {
          console.log(`--- [OPEN BET #${i + 1}] -----------------------------`);
          console.log(`  🆔 Bet/Order ID:   ${ord.id || ord.orderId}`);
          console.log(`  🏆 Match/Event:    ${ord.eventName || ord.marketName}`);
          console.log(`  🎯 Market:         ${ord.marketName} (${ord.marketType || 'EXCHANGE'})`);
          console.log(`  🏇 Selection:      ${ord.outcomeDesc || ord.runnerName}`);
          console.log(`  📊 Bet Type:       ${ord.betType} (Back/Lay)`);
          console.log(`  📈 Odds:           ${ord.oddValue || ord.odds}`);
          console.log(`  💵 Stake:          ₹${ord.stakeAmount || ord.stake}`);
          console.log(`  ⏰ Placed At:      ${ord.betPlacedTime ? new Date(ord.betPlacedTime).toLocaleString() : 'Recent'}`);
          console.log(`  📌 Status:         ${ord.outcomeResult || ord.status || 'OPEN'}`);
          console.log('--------------------------------------------------\n');
        });
      }
    } else {
      console.log(`⚠️ Open orders check returned HTTP ${ordersRes.status}:`, ordersRes.data?.message || ordersRes.raw);
    }
  } catch (err) {
    console.log(`❌ Failed to fetch open orders: ${err.message}`);
  }

  // 3. Fetch Recent Order History (Last 5 Bets Placed)
  console.log('\n📡 [3/3] Fetching Last 5 Placed Bets (History)...');
  try {
    const startDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const endDate = new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString();

    const historyRes = await makeRequest(
      'reporting.king18.co',
      `/reports/v2/orders/:search?reportType=ORDER_LIST&status=All&sortOrder=DESC&pageSize=5&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
      { 'Authorization': authHeader }
    );

    if (historyRes.status === 200 && historyRes.data) {
      const history = historyRes.data.orders || [];
      console.log(`\n📋 RECENT BET HISTORY (${history.length} bets):\n`);

      if (history.length === 0) {
        console.log('ℹ️  No recent bet history found in the last 3 days.');
      } else {
        history.forEach((h, i) => {
          const outcome = h.outcomeResult || 'Settled';
          const icon = outcome === 'Won' ? '🟢' : outcome === 'Lost' ? '🔴' : outcome === 'Open' ? '🟡' : '⚪';
          console.log(`  ${icon} #${h.id || h.orderId} | ${h.betType} @ ${h.oddValue} | Stake: ₹${h.stakeAmount} | PnL: ₹${h.payOutAmount ?? 0} | ${h.eventName} (${outcome})`);
        });
      }
    }
  } catch (err) {
    console.log(`❌ Failed to fetch history: ${err.message}`);
  }

  console.log('\n========================================================\n');
}

verifyBets();


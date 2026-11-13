# MacBook365 AutoTrader - Complete Project Handover & Context

**Last Updated**: October 27, 2026 (01:48 AM IST)  
**Project Path**: `D:\Philips\AGY Projects\macbook-autotrader`  
**Expo Account**: `fazilsk`  
**Package Identifier**: `com.macbook365.autotrader`

---

## 1. Project Overview & Architecture
This project is an automated staking and speed-cashout trading application built with **React Native / Expo** for mobile (Android APK) and Web. It connects directly to the **MacBook365 / King18** betting exchange platform (`macbook365.live` and `macbook365.com` pointing to `api.king18.co`).

### Key Capabilities:
1. **Match Odds Auto-Staking**:
   - Condition triggers: `Odds >= X`, `Odds <= X`, or `Odds BETWEEN X and Y`.
   - Supports both `BACK` and `LAY` sides across Cricket, Football, and Tennis.
2. **Cricket Runs / Session (Fancy) Auto-Staking**:
   - Condition triggers based on live runs line: `Runs <= Target`, `Runs >= Target`, or `Runs == Target`.
   - Supports `YES` (Over) and `NO` (Under) sides.
   - Session markets: 6-Over Runs, 10-Over Runs, Fall of 1st Wicket, 20-Over Total Runs.
3. **Football Goals Auto-Staking**:
   - Over/Under 0.5, 1.5, 2.5, 3.5 Goals, and Both Teams to Score (BTTS).
   - Trigger on price thresholds.
4. **Auto-Cashout Engine**:
   - Linked Take-Profit % (e.g. `+20%`) and Stop-Loss % (e.g. `-15%`).
   - Calculates exact Betfair counter-hedge math:
     $$\text{Hedge Stake} = \frac{\text{Entry Stake} \times \text{Entry Odds}}{\text{Current Counter Odds}}$$
   - Emergency 1-Click *"PANIC CASHOUT ALL"* closes all open positions across the exchange.
5. **Dual Mode**:
   - **Simulation Mode**: Virtual ₹25,000 bankroll for safe strategy testing.
   - **LIVE Exchange Mode**: Executes live real-money bets on MacBook365 backend.

---

## 2. API Reverse Engineering & Proxy Setup
MacBook365 is powered by King18 exchange services:
- **REST API**: `https://api.king18.co/api/v1`
- **Catalog Feed**: `https://catalog.king18.co`
- **Reporting**: `https://reporting.king18.co`

### CORS Proxy (`scripts/proxy.js`)
Because browser web requests to King18 are blocked by browser CORS and require specific headers (`Origin: https://macbook365.live` and `Referer: https://macbook365.live/`), a lightweight proxy runs locally on port 3001:
- Maps `/api/v1/` -> `https://api.king18.co/api/v1/`
- Maps `/catalog/` -> `https://catalog.king18.co/`
- Maps `/reporting/` -> `https://reporting.king18.co/`
- Adds full CORS allow headers (`*`).

### Verified Endpoints:
| Action | Method | Path |
| :--- | :--- | :--- |
| Login | `POST` | `/api/v1/auth/login` |
| Balance | `GET` | `/wallet/v2/wallets/{aid}/balance` |
| Live Events | `GET` | `/catalog/v2/sports-feed/sports/live-events?providerId=BetFair` |
| Match Odds Bet | `POST` | `/api/v1/bs/place-matchodds-bet` |
| Bookmaker Bet | `POST` | `/api/v1/bs/place-bookmaker-bet` |
| Fancy / Runs Bet | `POST` | `/api/v1/bs/place-fancy-bet` |
| Cashout | `POST` | `/api/v1/bs/cashout` |

---

## 3. Root Cause Analysis: "Auto Stake Got Failed" & Implemented Fixes

### The Problem:
When the user placed a real live rule (`BACK Mississauga Skyhawks @ >= 4`), the card showed `FAILED`.
Inspection of `task-455.log` (proxy log) revealed:
```
[PROXY] POST /api/v1/bs/place-matchodds-bet -> 400
[PROXY ERR BODY] {"message":"Another bet is already in progress. Please try again."}
[PROXY] POST /api/v1/bs/place-matchodds-bet -> 200
```

### The Root Cause:
1. In-play bets on Betfair / MacBook365 have an exchange delay (2 to 4 seconds) before confirmation.
2. The bot evaluation loop ticks every 1.5 seconds.
3. When odds hit `>= 4.00`, Tick 1 triggered `executeStakingRule`. While the first request was in-flight, Tick 2 ran 1.5 seconds later. Because the rule was still in status `'WATCHING'`, Tick 2 sent an identical request!
4. The exchange rejected the concurrent request with HTTP 400 (`"Another bet is already in progress. Please try again."`), causing the bot engine to flag the rule as `FAILED`.
5. The UI had no explanation and no way to re-arm the bot.

### The Complete Solution:
1. **Concurrency Lock (`isPlacingBet`)**:
   Added an in-flight execution lock in `botEngine.ts`. No new bet evaluation can start while one is being placed.
2. **Immediate `TRIGGERING` Status**:
   `rule.status = 'TRIGGERING'` is set immediately upon condition trigger before awaiting the exchange response, preventing any subsequent tick from picking it up.
3. **Auto-Retry on Exchange Lock**:
   In `macbookApi.ts`: If MacBook365 responds with `"Another bet is already in progress"`, the client waits 2.5 seconds and retries the order once automatically.
4. **`[ 🔄 RE-ARM BOT ]` UI Button**:
   In `AutoStakeRuleCard.tsx`:
   - If a rule is `FAILED`, it displays the exact error reason (e.g. `Exchange: Another bet is already in progress`).
   - Renders a prominent **`[ 🔄 RE-ARM BOT ]`** button.
   - Tapping it calls `botEngine.rearmRule(id)`, which resets the status to `WATCHING` and enables monitoring again.
5. **Cashout Error Loop Guard**:
   If cashout fails, `pos.autoCashoutEnabled = false; pos.cashoutFailed = true;` is set to prevent hammering the server every 1.5 seconds.

---

## 4. Standalone Android APK Build Details

- **Build Configuration**:
  - `app.json`: package `com.macbook365.autotrader`, versionCode `1`, permissions `INTERNET` and `ACCESS_NETWORK_STATE`.
  - `eas.json`: profile `preview` configured with `"buildType": "apk"`.
- **EAS Cloud Build**:
  - Build ID: `5d60a0cf-6990-4270-bfc7-eb7d73af3cfd`
  - URL: `https://expo.dev/accounts/fazilsk/projects/macbook-autotrader/builds/5d60a0cf-6990-4270-bfc7-eb7d73af3cfd`
  - Platform: Android (standalone APK)
  - Status: COMPLETED (Finished at 01:48 AM)
- **Local File**: D:\Philips\AGY Projects\macbook-autotrader\macbook-autotrader.apk (67.53 MB)
- **Direct Mobile Download URL**: https://expo.dev/artifacts/eas/eGQU1vBatfcVIxIN01sSPvsXxnKDW7yedooafhkIV9I.apk
- **EAS Build ID**: 18b1e534-6a09-4008-a140-4f6dbe7649fd

---

## 5. How to Resume Work Tomorrow

### Step 1: Start CORS Proxy (Terminal 1)
```powershell
cd "D:\Philips\AGY Projects\macbook-autotrader"
node scripts/proxy.js
```
*(Proxy listens on `http://localhost:3001`)*

### Step 2: Start Mobile / Web App (Terminal 2)
```powershell
cd "D:\Philips\AGY Projects\macbook-autotrader"
npm run web
```
*(Metro dev server runs on `http://localhost:8081`)*

### Step 3: Check EAS Android APK Build Status & Download
Run:
```powershell
npx eas-cli build:view 5d60a0cf-6990-4270-bfc7-eb7d73af3cfd --json
```
Once the status changes to `FINISHED`, download the `.apk` file using the `artifacts.buildUrl` and save it to:
`D:\Philips\AGY Projects\macbook-autotrader\macbook-autotrader.apk`.

### Step 4: Verify Code Health
```powershell
npx tsc --noEmit
```
*(Currently passes with 0 errors)*

---

## 6. Key Source Files
- `src/types/index.ts` - All data models (AutoStakeRule, ActivePosition, ExecutionLog, UserWallet).
- `src/services/macbookApi.ts` - Direct MacBook365 / King18 API client with retry and runs/goals market generator.
- `src/services/botEngine.ts` - Background trading loop, concurrency mutex, cashout hedging, and rule re-arming.
- `src/services/storage.ts` - AsyncStorage persistence layer.
- `src/components/AutoStakeRuleCard.tsx` - Bot card with Strategy badges, condition summaries, and RE-ARM action.
- `src/components/OddsLadder.tsx` - Match odds & Cricket Runs YES/NO session card.
- `src/screens/AutoStakeScreen.tsx` - Multi-strategy rule creation (Cricket Runs, Football Goals, Match Odds).
- `src/screens/LiveMarketsScreen.tsx` - Live feed with sport filtering and 1-tap prefill.
- `src/screens/DashboardScreen.tsx` - Portfolio overview, bot controls, and live execution logs.
- `scripts/proxy.js` - Node CORS proxy for web requests.

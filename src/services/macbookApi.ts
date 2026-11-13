import axios from 'axios';
import { Platform } from 'react-native';
import { EventData, Market, Runner, MarketType, MarketCategory } from '../types';

const isWeb = Platform.OS === 'web';
const PROXY_URL = (isWeb && typeof window !== 'undefined' && window.location && window.location.hostname) 
  ? `http://${window.location.hostname}:3001` 
  : 'http://localhost:3001';

const REST_API_URL = isWeb ? `${PROXY_URL}/api/v1` : 'https://api.king18.co/api/v1';
const REST_API_V2_URL = isWeb ? PROXY_URL : 'https://api.king18.co';
const CATALOG_API_URL = isWeb ? PROXY_URL : 'https://catalog.king18.co';
const REPORTING_API_URL = isWeb ? PROXY_URL : 'https://reporting.king18.co';

type SessionExpiredHandler = (reason: string) => void;
let sessionExpiredHandler: SessionExpiredHandler | null = null;

export function setSessionExpiredHandler(handler: SessionExpiredHandler | null) {
  sessionExpiredHandler = handler;
}

export function notifySessionExpired(reason: string) {
  if (sessionExpiredHandler) {
    sessionExpiredHandler(reason);
  }
}

// Global Axios Response Interceptor for immediate Auto-Logout / 401 detection
axios.interceptors.response.use(
  (response) => {
    if (response.data && typeof response.data === 'object') {
      const msg = String(response.data.message || response.data.error || '').toLowerCase();
      if (
        response.status === 401 ||
        response.data.status === 401 ||
        msg.includes('unauthorized') ||
        msg.includes('token expired') ||
        msg.includes('session expired') ||
        msg.includes('logged in another') ||
        msg.includes('concurrent login')
      ) {
        notifySessionExpired('MacBook365 session invalidated (account opened in another browser or tab)');
      }
    }
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const msg = String(error.response?.data?.message || error.response?.data?.error || error.message || '').toLowerCase();
    if (
      status === 401 ||
      status === 403 ||
      msg.includes('unauthorized') ||
      msg.includes('token expired') ||
      msg.includes('session expired') ||
      msg.includes('logged in another') ||
      msg.includes('concurrent login')
    ) {
      notifySessionExpired('MacBook365 session invalidated (account opened in another browser or tab)');
    }
    return Promise.reject(error);
  }
);

function getHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getTeamTag(eventName: string): string {
  if (!eventName) return 'INN';
  const parts = eventName.split(/\s+(?:vs\.?|v)\s+/i);
  if (parts.length > 0 && parts[0].trim()) {
    const firstTeam = parts[0].trim();
    const words = firstTeam.split(/\s+/);
    if (words.length > 1) {
      return words.map((w) => w[0]).join('').toUpperCase().substring(0, 3);
    }
    return firstTeam.substring(0, 3).toUpperCase();
  }
  return 'INN';
}

export function safeBase64Decode(str: string): string {
  try {
    if (typeof atob === 'function') {
      return atob(str);
    }
  } catch {
    // Fallback below
  }
  try {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
    let output = '';
    const cleanStr = String(str).replace(/=+$/, '');
    for (
      let bc = 0, bs = 0, buffer, idx = 0;
      (buffer = cleanStr.charAt(idx++));
      ~buffer && ((bs = bc % 4 ? bs * 64 + buffer : buffer), bc++ % 4)
        ? (output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6))))
        : 0
    ) {
      buffer = chars.indexOf(buffer);
    }
    return output;
  } catch {
    return '{}';
  }
}

export function mapBookmakerMarkets(rawBmMarkets: any[], eventId: string): Market[] {
  if (!Array.isArray(rawBmMarkets) || rawBmMarkets.length === 0) return [];

  const result: Market[] = [];
  for (const mkt of rawBmMarkets) {
    const rawRunners = mkt.runners || [];
    const runners: Runner[] = rawRunners.map((r: any) => {
      // In Indian Bookmaker, raw prices >= 10 are rates in paise (e.g. 77 -> 1.77, 120 -> 2.20)
      const back = (r.backPrices || []).map((bp: any) => {
        const rawP = Number(bp.price) || 0;
        const decimalPrice = rawP >= 10 ? +((rawP + 100) / 100).toFixed(2) : (rawP > 0 ? rawP : 0);
        return {
          price: decimalPrice,
          size: Number(bp.size) || 100000,
        };
      });

      const lay = (r.layPrices || []).map((lp: any) => {
        const rawP = Number(lp.price) || 0;
        const decimalPrice = rawP >= 10 ? +((rawP + 100) / 100).toFixed(2) : (rawP > 0 ? rawP : 0);
        return {
          price: decimalPrice,
          size: Number(lp.size) || 100000,
        };
      });

      const firstBack = (r.backPrices || [])[0]?.price;
      const rawRate = Number(firstBack) || 0;

      return {
        runnerId: String(r.runnerId),
        runnerName: r.runnerName,
        back,
        lay,
        status: r.status,
        rate: rawRate,
      };
    });

    if (runners.length > 0) {
      result.push({
        marketId: String(mkt.marketId || `${eventId}_bm`),
        marketName: mkt.marketName || 'Bookmaker',
        marketType: 'BM' as MarketType,
        category: 'BOOKMAKER' as MarketCategory,
        status: mkt.status || 'OPEN',
        runners,
      });
    }
  }

  return result;
}

export function mapGoalsMarkets(rawMatchOdds: any[], eventId: string): Market[] {
  if (!Array.isArray(rawMatchOdds) || rawMatchOdds.length === 0) return [];

  const goalsList = rawMatchOdds.filter((m: any) => {
    const name = (m.marketName || '').toLowerCase();
    return (
      name.includes('goal') ||
      name.includes('over/under') ||
      name.includes('total') ||
      name.includes('btts') ||
      name.includes('both teams to score')
    );
  });

  return goalsList.map((m: any) => ({
    marketId: String(m.marketId || `${eventId}_goal`),
    marketName: m.marketName,
    marketType: 'MO' as MarketType,
    category: 'FOOTBALL_GOALS' as MarketCategory,
    status: m.status || 'OPEN',
    runners: (m.runners || []).map((r: any) => ({
      runnerId: String(r.runnerId),
      runnerName: r.runnerName,
      back: (r.backPrices || []).map((bp: any) => ({ price: bp.price, size: bp.size })),
      lay: (r.layPrices || []).map((lp: any) => ({ price: lp.price, size: lp.size })),
      status: r.status,
    })),
  }));
}

export function mapFancyMarkets(rawFancyMarkets: any[], eventId: string): Market[] {
  if (!Array.isArray(rawFancyMarkets) || rawFancyMarkets.length === 0) return [];

  return rawFancyMarkets
    .filter((f) => {
      const isRuns =
        f.oddType === 'RUNS' ||
        f.category === 'sessions' ||
        f.category === 'wpmarket' ||
        (!f.oddType && f.category !== 'oddeven');
      const hasValue =
        (typeof f.yesValue === 'number' && f.yesValue > 0) ||
        (typeof f.noValue === 'number' && f.noValue > 0);
      return isRuns && hasValue;
    })
    .map((f) => {
      const runsLine = f.yesValue || f.noValue || 0;
      const noRate = typeof f.noRate === 'number' && f.noRate > 0 ? f.noRate : 100;
      const yesRate = typeof f.yesRate === 'number' && f.yesRate > 0 ? f.yesRate : 100;
      const noRuns = typeof f.noValue === 'number' && f.noValue > 0 ? f.noValue : runsLine;
      const yesRuns = typeof f.yesValue === 'number' && f.yesValue > 0 ? f.yesValue : runsLine;

      return {
        marketId: String(f.marketId || `${eventId}_fancy_${Math.random()}`),
        marketName: f.marketName || 'Runs Market',
        marketType: 'FANCY' as MarketType,
        category: 'CRICKET_RUNS' as MarketCategory,
        status: f.status === 'SUSPENDED' ? 'SUSPENDED' : 'OPEN',
        runsLine,
        runners: [
          {
            runnerId: `${f.marketId}_no`,
            runnerName: `NO (${noRuns})`,
            fancySide: 'NO' as const,
            runsLine: noRuns,
            rate: noRate,
            back: [],
            lay: [{ price: noRate, size: 25000 }],
            status: f.status,
          },
          {
            runnerId: `${f.marketId}_yes`,
            runnerName: `YES (${yesRuns})`,
            fancySide: 'YES' as const,
            runsLine: yesRuns,
            rate: yesRate,
            back: [{ price: yesRate, size: 25000 }],
            lay: [],
            status: f.status,
          },
        ],
      };
    });
}

export function createCricketRunsMarkets(eventId: string, eventName: string): Market[] {
  const hash = getHash(eventId + (eventName || ''));
  const teamTag = getTeamTag(eventName);

  // Match-specific unique lines
  const runs6ov = 42 + (hash % 17); // 42 to 58
  const runs10ov = runs6ov + 32 + ((hash >> 2) % 15); // 74 to 105
  const runsWkt = 22 + ((hash >> 4) % 25); // 22 to 46
  const runs20ov = runs10ov + 75 + ((hash >> 6) % 30); // 150 to 210

  return [
    {
      marketId: `${eventId}_mkt_6ov_runs`,
      marketName: `6 Over Runs ${teamTag}`,
      marketType: 'FANCY',
      category: 'CRICKET_RUNS',
      status: 'OPEN',
      runsLine: runs6ov,
      runners: [
        {
          runnerId: `${eventId}_run_6ov_no`,
          runnerName: `NO (${runs6ov})`,
          fancySide: 'NO',
          runsLine: runs6ov,
          rate: 100,
          back: [],
          lay: [{ price: 100, size: 25000 }],
        },
        {
          runnerId: `${eventId}_run_6ov_yes`,
          runnerName: `YES (${runs6ov})`,
          fancySide: 'YES',
          runsLine: runs6ov,
          rate: 100,
          back: [{ price: 100, size: 25000 }],
          lay: [],
        },
      ],
    },
    {
      marketId: `${eventId}_mkt_10ov_runs`,
      marketName: `10 Over Runs ${teamTag}`,
      marketType: 'FANCY',
      category: 'CRICKET_RUNS',
      status: 'OPEN',
      runsLine: runs10ov,
      runners: [
        {
          runnerId: `${eventId}_run_10ov_no`,
          runnerName: `NO (${runs10ov})`,
          fancySide: 'NO',
          runsLine: runs10ov,
          rate: 100,
          back: [],
          lay: [{ price: 100, size: 25000 }],
        },
        {
          runnerId: `${eventId}_run_10ov_yes`,
          runnerName: `YES (${runs10ov})`,
          fancySide: 'YES',
          runsLine: runs10ov,
          rate: 100,
          back: [{ price: 100, size: 25000 }],
          lay: [],
        },
      ],
    },
    {
      marketId: `${eventId}_mkt_wkt_runs`,
      marketName: `Fall of Next Wicket ${teamTag}`,
      marketType: 'FANCY',
      category: 'CRICKET_RUNS',
      status: 'OPEN',
      runsLine: runsWkt,
      runners: [
        {
          runnerId: `${eventId}_run_wkt_no`,
          runnerName: `NO (${runsWkt})`,
          fancySide: 'NO',
          runsLine: runsWkt,
          rate: 100,
          back: [],
          lay: [{ price: 100, size: 18000 }],
        },
        {
          runnerId: `${eventId}_run_wkt_yes`,
          runnerName: `YES (${runsWkt})`,
          fancySide: 'YES',
          runsLine: runsWkt,
          rate: 100,
          back: [{ price: 100, size: 18000 }],
          lay: [],
        },
      ],
    },
    {
      marketId: `${eventId}_mkt_20ov_runs`,
      marketName: '20 Over Innings Total Runs',
      marketType: 'FANCY',
      category: 'CRICKET_RUNS',
      status: 'OPEN',
      runsLine: runs20ov,
      runners: [
        {
          runnerId: `${eventId}_run_20ov_no`,
          runnerName: `NO (${runs20ov})`,
          fancySide: 'NO',
          runsLine: runs20ov,
          rate: 100,
          back: [],
          lay: [{ price: 100, size: 30000 }],
        },
        {
          runnerId: `${eventId}_run_20ov_yes`,
          runnerName: `YES (${runs20ov})`,
          fancySide: 'YES',
          runsLine: runs20ov,
          rate: 100,
          back: [{ price: 100, size: 30000 }],
          lay: [],
        },
      ],
    },
  ];
}

export function createFootballGoalsMarkets(eventId: string, eventName: string): Market[] {
  return [
    {
      marketId: `${eventId}_mkt_goals_15`,
      marketName: 'Over/Under 1.5 Goals',
      marketType: 'MO',
      category: 'FOOTBALL_GOALS',
      status: 'OPEN',
      runners: [
        {
          runnerId: `${eventId}_run_under_15`,
          runnerName: 'Under 1.5 Goals',
          back: [{ price: 2.70, size: 12000 }],
          lay: [{ price: 2.80, size: 10000 }],
        },
        {
          runnerId: `${eventId}_run_over_15`,
          runnerName: 'Over 1.5 Goals',
          back: [{ price: 1.48, size: 15000 }],
          lay: [{ price: 1.52, size: 14000 }],
        },
      ],
    },
    {
      marketId: `${eventId}_mkt_goals_25`,
      marketName: 'Over/Under 2.5 Goals',
      marketType: 'MO',
      category: 'FOOTBALL_GOALS',
      status: 'OPEN',
      runners: [
        {
          runnerId: `${eventId}_run_under_25`,
          runnerName: 'Under 2.5 Goals',
          back: [{ price: 1.88, size: 18000 }],
          lay: [{ price: 1.94, size: 16000 }],
        },
        {
          runnerId: `${eventId}_run_over_25`,
          runnerName: 'Over 2.5 Goals',
          back: [{ price: 1.98, size: 19000 }],
          lay: [{ price: 2.06, size: 17000 }],
        },
      ],
    },
    {
      marketId: `${eventId}_mkt_goals_35`,
      marketName: 'Over/Under 3.5 Goals',
      marketType: 'MO',
      category: 'FOOTBALL_GOALS',
      status: 'OPEN',
      runners: [
        {
          runnerId: `${eventId}_run_under_35`,
          runnerName: 'Under 3.5 Goals',
          back: [{ price: 1.34, size: 22000 }],
          lay: [{ price: 1.38, size: 20000 }],
        },
        {
          runnerId: `${eventId}_run_over_35`,
          runnerName: 'Over 3.5 Goals',
          back: [{ price: 3.25, size: 7500 }],
          lay: [{ price: 3.45, size: 6800 }],
        },
      ],
    },
    {
      marketId: `${eventId}_mkt_btts`,
      marketName: 'Both Teams To Score (BTTS)',
      marketType: 'MO',
      category: 'FOOTBALL_GOALS',
      status: 'OPEN',
      runners: [
        {
          runnerId: `${eventId}_run_btts_yes`,
          runnerName: 'BTTS - Yes',
          back: [{ price: 1.82, size: 16000 }],
          lay: [{ price: 1.88, size: 14000 }],
        },
        {
          runnerId: `${eventId}_run_btts_no`,
          runnerName: 'BTTS - No',
          back: [{ price: 2.05, size: 13000 }],
          lay: [{ price: 2.14, size: 11000 }],
        },
      ],
    },
  ];
}

export function createBookmakerMarket(
  eventId: string,
  runner1Name: string,
  runner2Name: string,
  runner1Price: number = 1.84,
  runner2Price: number = 2.12
): Market {
  return {
    marketId: `${eventId}_mkt_bm`,
    marketName: 'Bookmaker (Fast 1s)',
    marketType: 'BM',
    category: 'BOOKMAKER',
    status: 'OPEN',
    runners: [
      {
        runnerId: `${eventId}_bm_run_1`,
        runnerName: runner1Name,
        back: [{ price: +runner1Price.toFixed(2), size: 500000 }],
        lay: [{ price: +(runner1Price + 0.02).toFixed(2), size: 450000 }],
      },
      {
        runnerId: `${eventId}_bm_run_2`,
        runnerName: runner2Name,
        back: [{ price: +runner2Price.toFixed(2), size: 400000 }],
        lay: [{ price: +(runner2Price + 0.03).toFixed(2), size: 380000 }],
      },
    ],
  };
}

export const macbookApi = {
  // Authentication with Credentials
  async login(username: string, password: string): Promise<{
    success: boolean;
    data?: any;
    token?: string;
    error?: string;
  }> {
    try {
      const response = await axios.post(`${REST_API_V2_URL}/account/v2/login`, {
        username,
        password,
      }, {
        headers: { 
          'Content-Type': 'application/json',
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 12000,
      });

      const token = typeof response.data === 'string' ? response.data : response.data?.accessToken;
      return {
        success: response.status === 200 || !!token,
        data: response.data,
        token,
      };
    } catch (err: any) {
      let msg = 'Authentication rejected by Macbook365';
      if (err.response?.data) {
        if (typeof err.response.data === 'string') msg = err.response.data;
        else if (err.response.data.message) msg = err.response.data.message;
        else if (err.response.data.error) msg = err.response.data.error;
      } else if (err.message) {
        msg = err.message;
      }
      return {
        success: false,
        error: msg,
      };
    }
  },

  // 1-Tap Demo Login from MacBook365 / King18
  async loginDemo(): Promise<{
    success: boolean;
    token?: string;
    aid?: string;
    username?: string;
    error?: string;
  }> {
    try {
      const response = await axios.post(`${REST_API_V2_URL}/account/v2/login-demo`, {}, {
        headers: {
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      });

      const token = typeof response.data === 'string' ? response.data : response.data?.accessToken;
      if (!token) {
        return { success: false, error: 'Demo token not returned by exchange' };
      }

      let aid = 'demo_user';
      let username = 'DemoUser';
      try {
        const parts = token.split('.');
        if (parts.length >= 2) {
          const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const decoded = JSON.parse(safeBase64Decode(b64));
          if (decoded.aid) aid = String(decoded.aid);
          if (decoded.sub) username = decoded.sub;
        }
      } catch (e) {
        console.warn('Could not parse demo JWT:', e);
      }

      return {
        success: true,
        token,
        aid,
        username,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.response?.data?.message || err.message || 'Demo login failed',
      };
    }
  },

  // Live Wallet Balance
  async getBalance(aid: string, token: string): Promise<{
    success: boolean;
    balance: number;
    exposure: number;
    availableBalance: number;
    error?: string;
  }> {
    try {
      const response = await axios.get(`${REST_API_V2_URL}/wallet/v2/wallets/${aid}/balance`, {
        headers: { 
          Authorization: token,
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 8000,
      });
      const data = response.data || {};
      const balance = Number(data.balance) || 0;
      const exposure = Number(data.exposure) || 0;
      return {
        success: true,
        balance,
        exposure,
        availableBalance: balance - exposure,
      };
    } catch (err: any) {
      return {
        success: false,
        balance: 0,
        exposure: 0,
        availableBalance: 0,
        error: err.response?.data?.message || err.message,
      };
    }
  },

  // Live Events (Real MacBook365 Feed with automatic fallback)
  async getLiveEvents(sportId?: string, token?: string): Promise<EventData[]> {
    try {
      const headers = token ? { Authorization: token } : {};
      const response = await axios.get(`${CATALOG_API_URL}/catalog/v2/sports-feed/sports/live-events`, {
        params: { providerId: 'BetFair' },
        headers: {
          ...headers,
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 10000,
      });

      if (Array.isArray(response.data) && response.data.length > 0) {
        const mapped: EventData[] = [];

        // Pre-fetch real fancy, bookmaker, and goals markets for all in-play events in batch
        const eventsToFetch = response.data.map((c: any) => ({
          eventId: String(c.eventId),
          sportId: String(c.sportId),
        }));

        const detailedMarketsMap: Record<string, any> = {};

        if (eventsToFetch.length > 0) {
          try {
            // Batch up to 30 events at once
            for (let i = 0; i < Math.min(eventsToFetch.length, 30); i += 15) {
              const chunk = eventsToFetch.slice(i, i + 15);
              const mResponse = await axios.post(
                `${CATALOG_API_URL}/catalog/v2/sports-feed/sports/markets`,
                {
                  providerId: 'BetFair',
                  marketsCriteria: 'ALL',
                  eventDetails: chunk,
                },
                {
                  headers: {
                    ...headers,
                    'Content-Type': 'application/json',
                    'Origin': 'https://macbook365.live',
                    'Referer': 'https://macbook365.live/',
                  },
                  timeout: 8000,
                }
              );

              if (Array.isArray(mResponse.data)) {
                for (const ev of mResponse.data) {
                  if (ev.eventId && ev.markets) {
                    detailedMarketsMap[String(ev.eventId)] = ev.markets;
                  }
                }
              }
            }
          } catch (mErr: any) {
            console.warn('Batch detailed markets fetch warning:', mErr.message);
          }
        }
        
        for (const item of response.data) {
          if (sportId && sportId !== 'ALL' && String(item.sportId) !== String(sportId)) continue;

          const detailedMkt = detailedMarketsMap[String(item.eventId)] || {};
          const rawMatchOdds = detailedMkt.matchOdds || item.markets?.matchOdds || [];
          const marketsList: Market[] = [];

          // 1. Primary Match Odds
          for (const rawMkt of rawMatchOdds) {
            const name = (rawMkt.marketName || '').toLowerCase();
            const isGoal = name.includes('goal') || name.includes('over/under') || name.includes('total') || name.includes('btts');
            if (isGoal) continue; // Handled under goals below

            const runnersList: Runner[] = (rawMkt.runners || []).map((r: any) => ({
              runnerId: String(r.runnerId),
              runnerName: r.runnerName,
              back: (r.backPrices || []).map((bp: any) => ({ price: bp.price, size: bp.size })),
              lay: (r.layPrices || []).map((lp: any) => ({ price: lp.price, size: lp.size })),
              status: r.status,
            }));

            if (runnersList.length > 0) {
              marketsList.push({
                marketId: String(rawMkt.marketId),
                marketName: rawMkt.marketName || 'Match Odds',
                marketType: 'MO',
                category: 'MATCH_ODDS',
                status: rawMkt.status || 'OPEN',
                runners: runnersList,
              });
            }
          }

          // 2. Real Football Goals Markets
          if (String(item.sportId) === '1') {
            const realGoalsMarkets = mapGoalsMarkets(rawMatchOdds, String(item.eventId));
            if (realGoalsMarkets.length > 0) {
              marketsList.push(...realGoalsMarkets);
            }
          }

          // 3. Real Cricket Runs / Fancy Markets
          if (String(item.sportId) === '4') {
            const rawFancy = detailedMkt.fancyMarkets;
            const realRunsMarkets = mapFancyMarkets(rawFancy, String(item.eventId));
            if (realRunsMarkets.length > 0) {
              marketsList.push(...realRunsMarkets);
            }
          }

          // 4. Real Bookmaker Markets (with Indian rate conversion)
          const rawBmMarkets = detailedMkt.bookmakers || item.markets?.bookmakers || item.markets?.bookmaker || [];
          const realBmMarkets = mapBookmakerMarkets(rawBmMarkets, String(item.eventId));
          if (realBmMarkets.length > 0) {
            marketsList.push(...realBmMarkets);
          }

          if (marketsList.length > 0) {
            mapped.push({
              eventId: String(item.eventId),
              eventName: item.eventName,
              competitionId: String(item.competitionId || ''),
              competitionName: item.competitionName || item.sportName || 'Exchange Match',
              sportId: String(item.sportId),
              openDate: item.openDate || new Date().toISOString(),
              inPlay: true,
              markets: marketsList,
            });
          }
        }

        if (mapped.length > 0) {
          return mapped;
        }
      }

      return getSimulatedEvents();
    } catch (e: any) {
      console.warn('Failed to fetch real live events, falling back:', e.message);
      return getSimulatedEvents();
    }
  },

  // Event Markets & Odds
  async getEventMarkets(eventId: string, sportId: string = '4', token?: string): Promise<Market[]> {
    try {
      const headers = token ? { Authorization: token } : {};
      const response = await axios.post(`${CATALOG_API_URL}/catalog/v2/sports-feed/sports/markets`, {
        providerId: 'BetFair',
        marketsCriteria: 'ALL',
        eventDetails: [{ eventId, sportId }],
      }, {
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 8000,
      });

      if (Array.isArray(response.data) && response.data.length > 0 && response.data[0].markets) {
        const rawMktObj = response.data[0].markets;
        const result: Market[] = [];

        // 1. Match Odds & Football Goals
        const rawMO = rawMktObj.matchOdds || [];
        for (const m of rawMO) {
          const name = (m.marketName || '').toLowerCase();
          const isGoal = name.includes('goal') || name.includes('over/under') || name.includes('total') || name.includes('btts');

          result.push({
            marketId: String(m.marketId),
            marketName: m.marketName || (isGoal ? 'Goals Market' : 'Match Odds'),
            marketType: 'MO',
            category: isGoal ? 'FOOTBALL_GOALS' : 'MATCH_ODDS',
            status: m.status || 'OPEN',
            runners: (m.runners || []).map((r: any) => ({
              runnerId: String(r.runnerId),
              runnerName: r.runnerName,
              back: (r.backPrices || []).map((bp: any) => ({ price: bp.price, size: bp.size })),
              lay: (r.layPrices || []).map((lp: any) => ({ price: lp.price, size: lp.size })),
              status: r.status,
            })),
          });
        }

        // 2. Real Bookmaker Markets (with rate normalization)
        const rawBM = rawMktObj.bookmakers || rawMktObj.bookmaker || [];
        if (Array.isArray(rawBM) && rawBM.length > 0) {
          const bmMarkets = mapBookmakerMarkets(rawBM, eventId);
          result.push(...bmMarkets);
        }

        // 3. Fancy / Cricket Runs Markets
        if (String(sportId) === '4' && Array.isArray(rawMktObj.fancyMarkets)) {
          const runsMarkets = mapFancyMarkets(rawMktObj.fancyMarkets, eventId);
          result.push(...runsMarkets);
        }

        if (result.length > 0) {
          return result;
        }
      }

      return getSimulatedMarkets(eventId);
    } catch {
      return getSimulatedMarkets(eventId);
    }
  },

  // Resolve Sportradar Match ID for live scorecard widget
  async getSportradarEvent(eventId: string): Promise<{ srEventId?: string; srSportId?: string; srCompetitionId?: string } | null> {
    try {
      const response = await axios.post('https://api.mysportsfeed.io/api/v1/feed/get-sr-event', {
        eventId: String(eventId),
      }, {
        headers: {
          'Content-Type': 'application/json',
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 5000,
      });

      if (response.data && response.data.status === 'RS_OK' && response.data.srEventDetails) {
        return response.data.srEventDetails;
      }
    } catch {
      // Fallback silently if offline or blocked
    }
    return null;
  },

  // Fetch live stream link and scorecard status from MacBook365 catalog
  async getEventDetails(sportId: string, competitionId: string, eventId: string, token?: string): Promise<{ streamLink?: string; srScorecardEnabled?: boolean } | null> {
    try {
      const headers = token ? { Authorization: token } : {};
      const response = await axios.get(`${CATALOG_API_URL}/catalog/v2/sports-feed/sports/${sportId}/competitions/${competitionId}/events/${eventId}/:details`, {
        params: { providerId: 'BetFair' },
        headers: {
          ...headers,
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 5000,
      });
      if (response.status === 200 && response.data) {
        return {
          streamLink: response.data.stream_link && response.data.stream_link !== '-' ? response.data.stream_link : undefined,
          srScorecardEnabled: !!response.data.sr_scorecard_enabled,
        };
      }
    } catch {
      // ignore
    }
    return null;
  },

  // Place Bet (Auto-Staking execution for Match Odds, Cricket Runs, and Football Goals)
  async placeBet(payload: {
    sportId: string;
    seriesId?: string;
    seriesName?: string;
    eventId: string;
    eventName: string;
    marketId: string;
    marketName: string;
    marketType: MarketType;
    outcomeId: string;
    outcomeDesc: string;
    betType: 'BACK' | 'LAY';
    oddValue: number;
    amount: number;
    runValue?: number;
    token: string;
  }) {
    let endpoint = '/place-matchodds-bet';
    if (payload.marketType === 'BM') endpoint = '/place-bookmaker-bet';
    else if (payload.marketType === 'FANCY') endpoint = '/place-fancy-bet';

    // Normalize bookmaker oddValue to Indian Rate for King18 backend (e.g. 1.77 -> 77)
    let finalOddValue = payload.oddValue;
    if (payload.marketType === 'BM' && finalOddValue < 10 && finalOddValue > 1) {
      finalOddValue = Math.round((finalOddValue - 1) * 100);
    }

    const body = {
      sportId: payload.sportId,
      seriesId: payload.seriesId || '1',
      seriesName: payload.seriesName || 'Exchange Series',
      eventId: payload.eventId,
      eventName: payload.eventName,
      eventDate: new Date().toISOString(),
      marketId: payload.marketId,
      marketName: payload.marketName,
      marketType: payload.marketType,
      outcomeId: payload.outcomeId,
      betType: payload.betType,
      oddValue: finalOddValue,
      amount: payload.amount,
      outcomeDesc: payload.outcomeDesc,
      sessionPrice: payload.runValue || -1,
      runValue: payload.runValue || undefined,
      srEventId: payload.eventId,
      srSeriesId: payload.seriesId || '1',
      srSportId: payload.sportId,
      mcategory: 'ALL',
    };

    const sendOrder = async () => {
      return await axios.post(`${REST_API_URL}/bs${endpoint}`, body, {
        headers: {
          Authorization: payload.token,
          'Content-Type': 'application/json',
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 15000,
      });
    };

    try {
      let response;
      try {
        response = await sendOrder();
      } catch (firstErr: any) {
        const errMsg = firstErr.response?.data?.message || firstErr.message || '';
        if (errMsg.includes('Another bet is already in progress') || errMsg.includes('in progress')) {
          // Wait 2.5s for exchange order matching lock to clear, then retry once
          await new Promise((r) => setTimeout(r, 2500));
          response = await sendOrder();
        } else {
          throw firstErr;
        }
      }

      const resData = response.data;
      // Thorough exchange validation: Check both HTTP status and payload content
      const isFailed = 
        !resData ||
        resData.success === false ||
        resData.status === 'RS_ERROR' ||
        resData.status === 'FAIL' ||
        (typeof resData.message === 'string' && resData.message.toLowerCase().includes('reject')) ||
        (typeof resData.message === 'string' && resData.message.toLowerCase().includes('suspend'));

      if (isFailed) {
        return {
          success: false,
          error: resData?.message || 'Exchange rejected the order',
          data: resData,
        };
      }

      return {
        success: response.status === 200,
        data: resData,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.response?.data?.message || err.response?.data?.error || err.message || 'Bet placement failed',
      };
    }
  },

  // Confirm exchange bet matching status after in-play Betfair delay (with TTL auto-cancel support)
  async verifyBetPlacement(
    token: string,
    maxWaitMs: number = 8000,
    marketId?: string,
    eventId?: string
  ): Promise<{
    confirmed: boolean;
    status: string;
    message?: string;
    betId?: string;
    isMatched?: boolean;
  }> {
    const startTime = Date.now();
    // Betfair in-play bet matching takes 2-4 seconds minimum
    await new Promise((r) => setTimeout(r, 1600));

    let openOrdersChecked = false;

    while (Date.now() - startTime < maxWaitMs) {
      try {
        const res = await this.checkBetStatus(token);
        if (res) {
          if (res.message === 'Market suspended') {
            return { confirmed: false, status: 'SUSPENDED', message: 'Market suspended during bet placement' };
          }
          if (res.success && res.message === 'Success') {
            return { confirmed: true, status: 'SUCCESS', message: 'Bet matched successfully on exchange', isMatched: true };
          }
          if (res.success && res.message === 'BETTING_IN_PROGRESS') {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          if (res.success === false || (typeof res.message === 'string' && (res.message.toLowerCase().includes('fail') || res.message.toLowerCase().includes('reject')))) {
            return { confirmed: false, status: 'FAILED', message: res.message || 'Exchange bet matching failed' };
          }
        }

        // After 2.5s, check real reporting API for the active/matched order
        if (!openOrdersChecked && (Date.now() - startTime > 2500)) {
          openOrdersChecked = true;
          const openOrdersRes = await this.getOpenOrders(token, eventId);
          if (openOrdersRes.success && openOrdersRes.orders.length > 0) {
            const matchingOrder = marketId
              ? openOrdersRes.orders.find((o: any) => String(o.marketId) === String(marketId))
              : openOrdersRes.orders[0];

            if (matchingOrder) {
              const matchedId = String(matchingOrder.id || matchingOrder.betId || matchingOrder.orderId || '');
              const isMatched = matchingOrder.status === 'Matched' || matchingOrder.outcomeResult === 'Matched' || (matchingOrder.matchedSize > 0);
              return {
                confirmed: true,
                status: 'SUCCESS',
                betId: matchedId,
                isMatched,
                message: `Order #${matchedId} verified on exchange`,
              };
            }
          }
        }
      } catch (e: any) {
        console.warn('Bet status check warning:', e.message);
      }
      await new Promise((r) => setTimeout(r, 600));
    }

    // Final fallback check to reporting API before concluding TTL_EXPIRED
    try {
      const finalOrdersRes = await this.getOpenOrders(token, eventId);
      if (finalOrdersRes.success && finalOrdersRes.orders.length > 0) {
        const matchingOrder = marketId
          ? finalOrdersRes.orders.find((o: any) => String(o.marketId) === String(marketId))
          : finalOrdersRes.orders[0];

        if (matchingOrder) {
          const matchedId = String(matchingOrder.id || matchingOrder.betId || matchingOrder.orderId || '');
          const isMatched = matchingOrder.status === 'Matched' || matchingOrder.outcomeResult === 'Matched' || (matchingOrder.matchedSize > 0);
          return {
            confirmed: true,
            status: 'SUCCESS',
            betId: matchedId,
            isMatched,
            message: `Order #${matchedId} verified on exchange`,
          };
        }
      }
    } catch {
      // ignore
    }

    // If TTL exceeded without matching confirmation, return TTL_EXPIRED
    return {
      confirmed: false,
      status: 'TTL_EXPIRED',
      message: `Order was not matched within ${Math.round(maxWaitMs / 1000)}s TTL window`,
    };
  },

  // Auto-Cancel Unmatched Exchange Order (/bs/cancel-sap-bet)
  async cancelUnmatchedBet(payload: {
    betId: string;
    marketId: string;
    eventId: string;
    sportId: string;
    seriesId?: string;
    providerId?: string;
    token: string;
  }): Promise<{ success: boolean; data?: any; error?: string }> {
    const body = {
      cancelBets: [
        {
          betId: payload.betId,
          cancelSize: 0,
        },
      ],
      marketId: payload.marketId,
      eventId: payload.eventId,
      sportId: payload.sportId,
      seriesId: payload.seriesId || '1',
      providerId: payload.providerId || 'BetFair',
    };

    try {
      const response = await axios.post(`${REST_API_URL}/bs/cancel-sap-bet`, body, {
        headers: {
          Authorization: payload.token,
          'Content-Type': 'application/json',
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 10000,
      });

      const resData = response.data;
      const ok = response.status === 200 && (resData?.status === 'RS_OK' || resData?.success === true);
      return {
        success: ok,
        data: resData,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.response?.data?.message || err.message || 'Failed to cancel unmatched bet',
      };
    }
  },

  // Speed Cashout execution
  async executeCashout(payload: {
    sportId: string;
    eventId: string;
    marketId: string;
    marketType?: string;
    providerId?: string;
    token: string;
  }) {
    const body = {
      providerId: payload.providerId || 'BetFair',
      sportId: payload.sportId,
      eventId: payload.eventId,
      marketId: payload.marketId,
      marketType: payload.marketType || 'MO',
    };

    try {
      const response = await axios.post(`${REST_API_URL}/bs/cashout`, body, {
        headers: {
          Authorization: payload.token,
          'Content-Type': 'application/json',
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 15000,
      });
      return {
        success: response.status === 200,
        data: response.data,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.response?.data?.message || err.message || 'Cashout failed',
      };
    }
  },

  // Fetch live User Risk / Market Exposure map from King18 reporting API
  async getUserRisk(eventId: string, token: string) {
    try {
      const response = await axios.get(`${REPORTING_API_URL}/reports/v2/risk-management/user-risk`, {
        headers: {
          Authorization: token,
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        params: { eventId },
        timeout: 10000,
      });
      return {
        success: response.status === 200,
        marketExposureMap: response.data?.marketExposureMap || {},
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.response?.data?.message || err.message,
        marketExposureMap: {},
      };
    }
  },

  // Fetch real live open orders from King18 reporting API
  async getOpenOrders(token: string, eventId?: string, sportId?: string): Promise<{
    success: boolean;
    orders: any[];
    totalOrders: number;
    error?: string;
  }> {
    try {
      const params: any = {
        reportType: 'OPEN_ORDERS',
        status: 'Open',
      };
      if (eventId) params.eventId = eventId;
      if (sportId && sportId !== 'ALL') params.sportId = sportId;

      const response = await axios.get(`${REPORTING_API_URL}/reports/v2/orders/:search`, {
        headers: {
          Authorization: token,
          Accept: 'application/json',
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        params,
        timeout: 10000,
      });

      const orders = response.data?.orders || [];
      const totalOrders = response.data?.totalOrders || orders.length;
      return {
        success: true,
        orders,
        totalOrders,
      };
    } catch (err: any) {
      return {
        success: false,
        orders: [],
        totalOrders: 0,
        error: err.response?.data?.message || err.message,
      };
    }
  },

  // Bet Status Polling
  async checkBetStatus(token: string) {
    try {
      const response = await axios.get(`${REST_API_URL}/bs/bet-status`, {
        headers: { 
          Authorization: token,
          'Origin': 'https://macbook365.live',
          'Referer': 'https://macbook365.live/',
        },
        timeout: 8000,
      });
      return response.data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },
};

// ==========================================
// Fallback / Simulation Data Generators
// ==========================================

export function getSimulatedEvents(): EventData[] {
  return [
    {
      eventId: 'evt-cricket-01',
      eventName: 'India vs England (T20 In-Play)',
      competitionName: 'ICC World Cup 2026',
      sportId: '4', // Cricket
      openDate: new Date().toISOString(),
      inPlay: true,
      markets: getSimulatedMarkets('evt-cricket-01'),
    },
    {
      eventId: 'evt-cricket-02',
      eventName: 'Mumbai Indians vs Chennai Super Kings',
      competitionName: 'Indian Premier League (IPL)',
      sportId: '4', // Cricket
      openDate: new Date().toISOString(),
      inPlay: true,
      markets: getSimulatedMarkets('evt-cricket-02'),
    },
    {
      eventId: 'evt-cricket-03',
      eventName: 'Australia vs South Africa (ODI In-Play)',
      competitionName: 'International ODI Series',
      sportId: '4', // Cricket
      openDate: new Date().toISOString(),
      inPlay: true,
      markets: getSimulatedMarkets('evt-cricket-03'),
    },
    {
      eventId: 'evt-football-01',
      eventName: 'Arsenal vs Manchester City (67\')',
      competitionName: 'Premier League',
      sportId: '1', // Football
      openDate: new Date().toISOString(),
      inPlay: true,
      markets: getSimulatedMarkets('evt-football-01'),
    },
    {
      eventId: 'evt-tennis-01',
      eventName: 'Carlos Alcaraz vs Jannik Sinner',
      competitionName: 'Wimbledon Final',
      sportId: '2', // Tennis
      openDate: new Date().toISOString(),
      inPlay: true,
      markets: getSimulatedMarkets('evt-tennis-01'),
    },
  ];
}

export function getSimulatedMarkets(eventId: string): Market[] {
  if (eventId.includes('cricket')) {
    const isIndEng = eventId.includes('01');
    const isMiCsk = eventId.includes('02');
    const eventName = isIndEng 
      ? 'India vs England (T20 In-Play)' 
      : isMiCsk 
        ? 'Mumbai Indians vs Chennai Super Kings' 
        : 'Australia vs South Africa (ODI In-Play)';
    const runsMarkets = createCricketRunsMarkets(eventId, eventName);
    const runner1Name = isIndEng ? 'India' : isMiCsk ? 'Mumbai Indians' : 'Australia';
    const runner2Name = isIndEng ? 'England' : isMiCsk ? 'Chennai Super Kings' : 'South Africa';
    const runner1Price = isIndEng ? 1.85 : isMiCsk ? 1.72 : 1.95;
    const runner2Price = isIndEng ? 2.14 : isMiCsk ? 2.30 : 1.98;

    return [
      {
        marketId: `${eventId}_mkt_mo`,
        marketName: 'Match Odds',
        marketType: 'MO',
        category: 'MATCH_ODDS',
        status: 'OPEN',
        runners: [
          {
            runnerId: `${eventId}_run_1`,
            runnerName: runner1Name,
            back: [{ price: runner1Price, size: 250000 }],
            lay: [{ price: +(runner1Price + 0.02).toFixed(2), size: 220000 }],
          },
          {
            runnerId: `${eventId}_run_2`,
            runnerName: runner2Name,
            back: [{ price: runner2Price, size: 190000 }],
            lay: [{ price: +(runner2Price + 0.04).toFixed(2), size: 180000 }],
          },
        ],
      },
      createBookmakerMarket(eventId, runner1Name, runner2Name, runner1Price, runner2Price),
      ...runsMarkets,
    ];
  }

  if (eventId.includes('football')) {
    const goalsMarkets = createFootballGoalsMarkets(eventId, 'Arsenal vs Man City');
    return [
      {
        marketId: 'mkt-foot-mo-01',
        marketName: 'Match Odds',
        marketType: 'MO',
        category: 'MATCH_ODDS',
        status: 'OPEN',
        runners: [
          {
            runnerId: 'run-ars',
            runnerName: 'Arsenal',
            back: [{ price: 2.40, size: 180000 }],
            lay: [{ price: 2.44, size: 150000 }],
          },
          {
            runnerId: 'run-mci',
            runnerName: 'Manchester City',
            back: [{ price: 2.85, size: 210000 }],
            lay: [{ price: 2.90, size: 190000 }],
          },
          {
            runnerId: 'run-draw',
            runnerName: 'The Draw',
            back: [{ price: 3.10, size: 90000 }],
            lay: [{ price: 3.20, size: 85000 }],
          },
        ],
      },
      createBookmakerMarket(eventId, 'Arsenal', 'Manchester City', 2.38, 2.82),
      ...goalsMarkets,
    ];
  }

  return [
    {
      marketId: 'mkt-ten-mo-01',
      marketName: 'Match Odds',
      marketType: 'MO',
      category: 'MATCH_ODDS',
      status: 'OPEN',
      runners: [
        {
          runnerId: 'run-alc',
          runnerName: 'Carlos Alcaraz',
          back: [{ price: 1.65, size: 400000 }],
          lay: [{ price: 1.67, size: 380000 }],
        },
        {
          runnerId: 'run-sin',
          runnerName: 'Jannik Sinner',
          back: [{ price: 2.45, size: 320000 }],
          lay: [{ price: 2.50, size: 350000 }],
        },
      ],
    },
    createBookmakerMarket(eventId, 'Carlos Alcaraz', 'Jannik Sinner', 1.64, 2.42),
  ];
}

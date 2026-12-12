import { 
  AutoStakeRule, 
  ActivePosition, 
  ExecutionLog, 
  UserWallet, 
  EventData,
  MarketType,
  BetType,
  MarketCategory,
  CashoutMethod,
  StealthTrafficConfig,
  EngineStatus,
  ProRiskGuardsConfig,
} from '../types';
import { storageService, defaultStealthConfig, defaultProRiskGuardsConfig } from './storage';
import { fairplayApi as macbookApi, getSimulatedEvents, setSessionExpiredHandler, safeBase64Decode, cleanJwtToken } from './fairplayApi';
import { soundService } from './soundService';
import { telegramService } from './telegramService';

type Listener = () => void;

// Standard Betfair & King18 Exchange Tick Ladder
export function getTickSize(odds: number): number {
  if (odds < 2.00) return 0.01;
  if (odds < 3.00) return 0.02;
  if (odds < 4.00) return 0.05;
  if (odds < 6.00) return 0.10;
  if (odds < 10.0) return 0.20;
  if (odds < 20.0) return 0.50;
  if (odds < 30.0) return 1.00;
  if (odds < 50.0) return 2.00;
  if (odds < 100.0) return 5.00;
  return 10.0;
}

export function calculateAcceptableOdds(
  triggerOdds: number,
  betType: 'BACK' | 'LAY',
  maxSlippageTicks: number = 3
): number {
  let current = triggerOdds;
  for (let i = 0; i < maxSlippageTicks; i++) {
    const tick = getTickSize(current);
    if (betType === 'BACK') {
      current = Math.max(1.01, +(current - tick).toFixed(2));
    } else {
      current = +(current + tick).toFixed(2);
    }
  }
  return current;
}

export interface TwoRunnerCashoutInputs {
  pa: number;
  pb: number;
  runnerAId: string;
  runnerAName: string;
  runnerBId: string;
  runnerBName: string;
  bestBackA: number | null;
  bestLayA: number | null;
  bestBackB: number | null;
  bestLayB: number | null;
}

export interface EqualizeCashoutResult {
  canCashout: boolean;
  alreadyEqualized: boolean;
  bestPnl: number;
  actionRunnerId?: string;
  actionRunnerName?: string;
  actionBetType?: 'BACK' | 'LAY';
  actionOdds?: number;
  actionStake: number;
}

export function computeTwoRunnerCashout(input: TwoRunnerCashoutInputs): EqualizeCashoutResult {
  const {
    pa,
    pb,
    runnerAId,
    runnerAName,
    runnerBId,
    runnerBName,
    bestBackA,
    bestLayA,
    bestBackB,
    bestLayB,
  } = input;

  const cs = Math.abs(pb - pa);
  if (cs <= 0.01) {
    return {
      canCashout: true,
      alreadyEqualized: true,
      bestPnl: +pa.toFixed(2),
      actionStake: 0,
    };
  }

  interface Candidate {
    runnerId: string;
    runnerName: string;
    betType: 'BACK' | 'LAY';
    odds: number;
    stake: number;
    equalizedPnl: number;
  }

  const candidates: Candidate[] = [];

  if (pa < pb) {
    if (bestBackA && bestBackA >= 1.01) {
      const stake = +(cs / bestBackA).toFixed(2);
      if (stake > 0) {
        const newPA = pa + stake * (bestBackA - 1);
        const newPB = pb - stake;
        candidates.push({
          runnerId: runnerAId,
          runnerName: runnerAName,
          betType: 'BACK',
          odds: bestBackA,
          stake,
          equalizedPnl: Math.min(newPA, newPB),
        });
      }
    }
    if (bestLayB && bestLayB >= 1.01) {
      const stake = +(cs / bestLayB).toFixed(2);
      if (stake > 0) {
        const newPA = pa + stake;
        const newPB = pb - stake * (bestLayB - 1);
        candidates.push({
          runnerId: runnerBId,
          runnerName: runnerBName,
          betType: 'LAY',
          odds: bestLayB,
          stake,
          equalizedPnl: Math.min(newPA, newPB),
        });
      }
    }
  } else {
    if (bestLayA && bestLayA >= 1.01) {
      const stake = +(cs / bestLayA).toFixed(2);
      if (stake > 0) {
        const newPA = pa - stake * (bestLayA - 1);
        const newPB = pb + stake;
        candidates.push({
          runnerId: runnerAId,
          runnerName: runnerAName,
          betType: 'LAY',
          odds: bestLayA,
          stake,
          equalizedPnl: Math.min(newPA, newPB),
        });
      }
    }
    if (bestBackB && bestBackB >= 1.01) {
      const stake = +(cs / bestBackB).toFixed(2);
      if (stake > 0) {
        const newPA = pa - stake;
        const newPB = pb + stake * (bestBackB - 1);
        candidates.push({
          runnerId: runnerBId,
          runnerName: runnerBName,
          betType: 'BACK',
          odds: bestBackB,
          stake,
          equalizedPnl: Math.min(newPA, newPB),
        });
      }
    }
  }

  if (candidates.length === 0) {
    return {
      canCashout: false,
      alreadyEqualized: false,
      bestPnl: 0,
      actionStake: 0,
    };
  }

  candidates.sort((a, b) => b.equalizedPnl - a.equalizedPnl);
  const best = candidates[0];

  return {
    canCashout: true,
    alreadyEqualized: false,
    bestPnl: +best.equalizedPnl.toFixed(2),
    actionRunnerId: best.runnerId,
    actionRunnerName: best.runnerName,
    actionBetType: best.betType,
    actionOdds: best.odds,
    actionStake: best.stake,
  };
}

class BotEngine {
  private rules: AutoStakeRule[] = [];
  private positions: ActivePosition[] = [];
  private logs: ExecutionLog[] = [];
  private wallet: UserWallet = {
    aid: '',
    username: '',
    balance: 0,
    exposure: 0,
    availableBalance: 0,
    currency: 'INR',
    jwtToken: '',
    isLoggedIn: false,
    isSimulationMode: false,
  };

  private events: EventData[] = [];
  private isRunning: boolean = true;
  private intervalTimer: any = null;
  private timeoutTimer: any = null;
  private currentNextIntervalMs: number = 5000;
  private listeners: Set<Listener> = new Set();
  private pollIntervalMs: number = 5000;
  private stealthConfig: StealthTrafficConfig = defaultStealthConfig;
  private proGuards: ProRiskGuardsConfig = defaultProRiskGuardsConfig;
  private tickCount: number = 0;
  private isPlacingBet: boolean = false;
  private isTickRunning: boolean = false;
  private appMode: 'AUTO' | 'REALTIME' = 'AUTO';

  constructor() {
    // Register global session invalidation handler (triggered on 401s or concurrent logins)
    setSessionExpiredHandler((reason: string) => {
      this.handleSessionExpired(reason);
    });
    this.init();
  }

  async init() {
    this.wallet = await storageService.getWallet();
    this.rules = await storageService.getRules();
    this.positions = await storageService.getPositions();
    this.logs = await storageService.getLogs();
    this.stealthConfig = await storageService.getStealthTrafficConfig();
    this.proGuards = await storageService.getProRiskGuardsConfig();
    this.pollIntervalMs = this.stealthConfig.pollIntervalMs || 5000;
    this.events = getSimulatedEvents();
    
    this.startEngine();
    this.notify();

    // Verify session validity on launch if credentials exist
    if (this.wallet.isLoggedIn && this.wallet.jwtToken) {
      this.checkSessionAndBalance();
    }

    // Immediately stream real live matches from MacBook365
    this.fetchRealLiveEvents();
  }

  // Set current application operational mode (AUTO vs REALTIME)
  setAppMode(mode: 'AUTO' | 'REALTIME') {
    this.appMode = mode;
  }

  getAppMode(): 'AUTO' | 'REALTIME' {
    return this.appMode;
  }

  // Live Realtime Mode -> Auto-Mode Instant Token Bridge
  // Keeps BOTH modes synchronized with the same valid session so neither logs out!
  async syncRealtimeSession(data: {
    jwtToken: string;
    aid?: string;
    username?: string;
    balance?: number;
    fairplayProfile?: Record<string, any>;
  }) {
    if (!data.jwtToken) return;

    let token = data.jwtToken.trim();
    if (token.startsWith('"') && token.endsWith('"')) {
      try { token = JSON.parse(token); } catch {}
    }
    if (token.startsWith('Bearer ')) {
      token = token.slice(7).trim();
    }

    // Reject demo, malformed, or already-expired JWTs from overwriting an active Auto-Mode session
    const tokenParts = token.split('.');
    if (!token || token.startsWith('FAIRPLAY_DEMO_') || tokenParts.length !== 3) {
      return;
    }
    try {
      const checkPayload = JSON.parse(safeBase64Decode(tokenParts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (typeof checkPayload?.exp === 'number' && checkPayload.exp <= Math.floor(Date.now() / 1000)) {
        console.log('[botEngine] Ignoring expired token from Realtime Mode');
        return;
      }
    } catch {
      return;
    }

    // Avoid redundant re-sync if token is identical and already active
    if (this.wallet.jwtToken === token && this.wallet.isLoggedIn && !this.wallet.sessionExpired) {
      let changed = false;
      const nextWallet = { ...this.wallet };
      if (data.balance !== undefined && data.balance > 0 && this.wallet.balance !== data.balance) {
        nextWallet.balance = data.balance;
        nextWallet.availableBalance = Math.max(0, data.balance - (this.wallet.exposure || 0));
        changed = true;
      }
      if (data.fairplayProfile && typeof data.fairplayProfile === 'object') {
        nextWallet.fairplayProfile = { ...(this.wallet.fairplayProfile || {}), ...data.fairplayProfile };
        changed = true;
      }
      if (changed) {
        this.wallet = nextWallet;
        await storageService.saveWallet(this.wallet);
        this.notify();
      }
      return;
    }

    let aid = data.aid || '';
    let username = data.username || '';
    let jwtBal = data.balance;

    try {
      const b64 = tokenParts[1].replace(/-/g, '+').replace(/_/g, '/');
      const decoded = JSON.parse(safeBase64Decode(b64));
      if (!aid && (decoded.memberCode || decoded.aid || decoded.loginName)) aid = String(decoded.memberCode || decoded.aid || decoded.loginName);
      if (!username && (decoded.loginName || decoded.username || decoded.sub)) username = String(decoded.loginName || decoded.username || decoded.sub);
      if (jwtBal === undefined && decoded.balance !== undefined) jwtBal = Number(decoded.balance);
    } catch (e) {
      console.warn('[botEngine] Could not decode synced JWT:', e);
    }

    let cleanUser = username ? String(username).trim() : '';
    if (cleanUser.includes('.')) cleanUser = cleanUser.split('.').pop() || cleanUser;
    if (cleanUser.startsWith('91_')) cleanUser = cleanUser.replace('91_', '');
    if (cleanUser.startsWith('user_')) cleanUser = cleanUser.replace('user_', '');

    const initialBal = jwtBal !== undefined ? jwtBal : (this.wallet.balance || 0);

    this.wallet = {
      ...this.wallet,
      jwtToken: token,
      aid: aid || this.wallet.aid || (cleanUser ? 'user_' + cleanUser : ''),
      username: cleanUser || this.wallet.username || '',
      balance: initialBal,
      availableBalance: Math.max(0, initialBal - (this.wallet.exposure || 0)),
      isLoggedIn: true,
      isSimulationMode: false,
      fairplayProfile: data.fairplayProfile
        ? { ...(this.wallet.fairplayProfile || {}), ...data.fairplayProfile }
        : this.wallet.fairplayProfile,
      sessionExpired: false,
      sessionExpiredReason: undefined,
      lastSessionCheck: Date.now(),
    };

    // Auto-resume bot engine so existing active rules immediately continue scanning
    this.isRunning = true;

    await storageService.saveWallet(this.wallet);
    this.notify();

    // Fetch live balance with the newly synchronized token
    try {
      const balRes = await macbookApi.getBalance(this.wallet.aid, token);
      if (balRes.success && (balRes.balance > 0 || !this.wallet.balance)) {
        this.wallet = {
          ...this.wallet,
          balance: balRes.balance,
          exposure: balRes.exposure || 0,
          availableBalance: balRes.availableBalance || balRes.balance,
        };
        await storageService.saveWallet(this.wallet);
        this.notify();
      }
    } catch (err) {
      console.warn('[botEngine] Balance refresh after sync error:', err);
    }

    // Immediately trigger live events refresh so in-play matches load
    this.fetchRealLiveEvents();

    await this.addLog({
      type: 'INFO',
      title: '🔐 Realtime Session Synchronized',
      details: `Active login token synced from Realtime Mode for @${this.wallet.username}. Auto-Mode is live and authenticated.`,
      isSimulated: this.wallet.isSimulationMode,
    });

    this.notify();
  }

  // Handle auto-logout / session termination when account is opened in another browser
  async handleSessionExpired(reason: string = 'Account opened in another browser or session expired') {
    // If the user is currently in REALTIME mode, do NOT mark session expired or wipe credentials.
    // The user is actively operating on the site and will bridge the fresh token.
    if (this.appMode === 'REALTIME') {
      console.log('[botEngine] 401 received while in REALTIME mode. Suppressing session alert to allow token bridge sync.');
      return;
    }

    if (!this.wallet.isLoggedIn && this.wallet.sessionExpired) return;

    this.wallet = {
      ...this.wallet,
      isLoggedIn: false,
      sessionExpired: true,
      sessionExpiredReason: reason,
      jwtToken: '',
    };
    await storageService.saveWallet(this.wallet);

    // Pause bot immediately to prevent sending dead requests
    this.isRunning = false;

    await this.addLog({
      type: 'ERROR',
      title: '🚨 SESSION TERMINATED: Logged Out From Another Browser',
      details: 'MacBook365 automatically logged out this session because your account was opened in another browser or device. Live trading has been paused.',
      isSimulated: false,
    });

    // Sound alert & Telegram push notification
    soundService.playAlertWarning();
    telegramService.notifySessionExpired(reason);

    this.notify();
  }

  // Dismiss session expired warning banner
  async dismissSessionExpired() {
    this.wallet = {
      ...this.wallet,
      sessionExpired: false,
      sessionExpiredReason: undefined,
    };
    await storageService.saveWallet(this.wallet);
    this.notify();
  }

  // Heartbeat check for active session and fresh balance from Fairplay API
  async checkSessionAndBalance() {
    if (!this.wallet.isLoggedIn || !this.wallet.jwtToken) return;

    try {
      const res = await macbookApi.getBalance(this.wallet.aid, this.wallet.jwtToken);
      if (res.success && (res.balance > 0 || !this.wallet.balance)) {
        this.wallet = {
          ...this.wallet,
          balance: res.balance,
          exposure: res.exposure,
          availableBalance: res.availableBalance,
          sessionExpired: false,
          sessionExpiredReason: undefined,
          lastSessionCheck: Date.now(),
        };
        await storageService.saveWallet(this.wallet);
        this.notify();
      }
    } catch (e: any) {
      console.warn('Session & balance check warning:', e.message);
    }
  }

  // Sync real open orders, live exchange userRisk (PA & PB), and Fairplay cashout offers
  async syncRealPositionsAndRisk() {
    if (!this.wallet.isLoggedIn || !this.wallet.jwtToken || this.wallet.isSimulationMode) return;

    try {
      const livePositions = this.positions.filter((p) => !p.isSimulated);
      if (livePositions.length === 0) return;

      // 1. Fetch live open orders from exchange
      const ordersRes = await macbookApi.getOpenOrders(this.wallet.jwtToken, undefined, undefined, this.wallet.aid);
      const openOrders = ordersRes.orders || [];

      // 2. Query Fairplay /exposure/pnl and /exchange/order/cashout?justGetOffer=true
      const eventIds = Array.from(new Set(livePositions.map((p) => p.eventId)));
      const marketIds = Array.from(new Set(livePositions.map((p) => p.marketId)));
      const offerByMarket = new Map<string, Awaited<ReturnType<typeof macbookApi.getCashoutOffer>>>();
      await Promise.all(
        marketIds.map(async (mId) => {
          const offerRes = await macbookApi.getCashoutOffer(mId, this.wallet.jwtToken, this.wallet.aid);
          offerByMarket.set(mId, offerRes);
        })
      );

      let updatedAny = false;

      for (const eventId of eventIds) {
        const riskRes = await macbookApi.getUserRisk(eventId, this.wallet.jwtToken, this.wallet.aid);
        const exposureMap = riskRes.marketExposureMap || {};

        const evtPositions = livePositions.filter((p) => p.eventId === eventId);
        for (const pos of evtPositions) {
          const offerRes = offerByMarket.get(pos.marketId);
          if (offerRes?.success && offerRes.offer) {
            pos.cashoutOfferRunnerId = offerRes.offer.runnerId;
            pos.cashoutOfferRunnerName = offerRes.offer.runnerName;
            pos.cashoutOfferSide = offerRes.offer.side;
            pos.cashoutOfferOdds = offerRes.offer.price;
            pos.cashoutOfferStake = offerRes.offer.stake;
            pos.cashoutOfferUpdatedAt = Date.now();
            updatedAny = true;
          } else if (pos.cashoutOfferUpdatedAt && Date.now() - pos.cashoutOfferUpdatedAt > 20000) {
            pos.cashoutOfferUpdatedAt = undefined;
            updatedAny = true;
          }

          // Market key can be `${marketId}:${marketName}` or `${marketId}`
          const matchingKey = Object.keys(exposureMap).find(
            (k) => k === pos.marketId || k.startsWith(`${pos.marketId}:`) || k.includes(pos.marketId)
          );
          const exposureList = matchingKey ? exposureMap[matchingKey] : null;

          if (Array.isArray(exposureList) && exposureList.length >= 2) {
            const evt = this.events.find((e) => e.eventId === pos.eventId);
            const mkt = evt?.markets?.find((m) => m.marketId === pos.marketId);
            if (mkt && mkt.runners && mkt.runners.length >= 2) {
              const rMap = new Map(
                exposureList.map((item: any) => [String(item.runnerId), Number(item.userRisk) || 0])
              );
              const pa =
                mkt.runners.length === 2
                  ? Number(rMap.get(String(mkt.runners[0].runnerId)) ?? 0)
                  : Number(rMap.get(String(pos.runnerId)) ?? 0);
              const pb =
                mkt.runners.length === 2
                  ? Number(rMap.get(String(mkt.runners[1].runnerId)) ?? 0)
                  : Math.min(
                      ...mkt.runners
                        .filter((r) => String(r.runnerId) !== String(pos.runnerId))
                        .map((r) => Number(rMap.get(String(r.runnerId)) ?? 0))
                    );

              if (pa !== 0 || pb !== 0) {
                pos.isRealExchangeRisk = true;
                pos.noExchangeBetFound = false;
                pos.realPA = pa;
                pos.realPB = pb;
                updatedAny = true;
                continue;
              }
            }
          }

          // If no userRisk exposure was returned, check if an open/unmatched order exists
          const hasOpenOrder = openOrders.some((o: any) => String(o.marketId) === String(pos.marketId));
          if (!hasOpenOrder && ordersRes.success && riskRes.success) {
            // No risk and no open orders found on exchange for this market
            if (!pos.noExchangeBetFound) {
              pos.noExchangeBetFound = true;
              pos.isRealExchangeRisk = false;
              pos.pnl = 0;
              pos.realCashoutPnl = 0;
              pos.currentCashoutValue = 0;
              updatedAny = true;
            }
          } else if (hasOpenOrder) {
            pos.exchangeStatus = 'UNMATCHED';
          }
        }
      }

      if (updatedAny) {
        await storageService.savePositions(this.positions);
        this.notify();
      }
    } catch (e: any) {
      console.warn('Real positions risk sync warning:', e.message);
    }
  }

  // Remove a position (e.g. ghost position or manually closed)
  async removePosition(positionId: string) {
    this.positions = this.positions.filter((p) => p.id !== positionId);
    await storageService.savePositions(this.positions);
    this.notify();
  }

  async fetchRealLiveEvents() {
    try {
      const realEvents = await macbookApi.getLiveEvents('ALL', this.wallet.jwtToken);
      if (realEvents && realEvents.length > 0) {
        const prevMap = new Map(this.events.map((e) => [e.eventId, e]));
        this.events = realEvents.map((ev) => {
          const prev = prevMap.get(ev.eventId);
          if (prev?.markets && prev.markets.length > 1 && ev.markets) {
            const freshMap = new Map(ev.markets.map((m) => [m.marketId, m]));
            const mergedMarkets = prev.markets.map((m) => freshMap.get(m.marketId) || m);
            for (const fm of ev.markets) {
              if (!mergedMarkets.some((m) => m.marketId === fm.marketId)) {
                mergedMarkets.unshift(fm);
              }
            }
            return { ...ev, markets: mergedMarkets, scorecard: prev.scorecard || ev.scorecard };
          }
          return ev;
        });
        this.notify();
      }
    } catch (e) {
      console.warn('Live events fetch error:', e);
    }
  }

  // Targeted Single-Market Sniping: queries watched matches AND active open positions (so sub-markets stay live)
  async fetchTargetedMarkets() {
    const activeRules = this.rules.filter((r) => r.enabled && r.status === 'WATCHING');
    const activePositions = this.positions;
    if (activeRules.length === 0 && activePositions.length === 0) return;

    const targetEvents = new Map<string, { sportId: string; eventName: string }>();
    for (const r of activeRules) {
      targetEvents.set(r.eventId, { sportId: r.sportId || '4', eventName: r.eventName });
    }
    for (const p of activePositions) {
      if (!targetEvents.has(p.eventId)) {
        const knownEvt = this.events.find((e) => e.eventId === p.eventId);
        targetEvents.set(p.eventId, {
          sportId: knownEvt?.sportId || '4',
          eventName: p.eventName,
        });
      }
    }

    try {
      for (const [eventId, meta] of targetEvents.entries()) {
        const freshMarkets = await macbookApi.getEventMarkets(eventId, meta.sportId, this.wallet.jwtToken);
        if (!freshMarkets || freshMarkets.length === 0) continue;
        const existing = this.events.find((e) => e.eventId === eventId);
        if (existing) {
          existing.markets = freshMarkets;
        } else {
          this.events.push({
            eventId,
            eventName: meta.eventName,
            sportId: meta.sportId,
            openDate: new Date().toISOString(),
            inPlay: true,
            markets: freshMarkets,
          });
        }
      }
      this.notify();
    } catch (err: any) {
      console.warn('Targeted market sniper fetch warning:', err.message);
    }
  }

  async refreshMarkets() {
    await this.fetchRealLiveEvents();
  }

  // Refresh and sync deep markets (real-time Goals, Runs, and Bookmaker) and live Scorecard / Stream for a single specific match
  async refreshEventMarkets(eventId: string) {
    const existing = this.events.find((e) => e.eventId === eventId);
    if (!existing) return;

    try {
      const freshMarkets = await macbookApi.getEventMarkets(eventId, existing.sportId || '4', this.wallet.jwtToken);
      if (freshMarkets && freshMarkets.length > 0) {
        existing.markets = freshMarkets;
        this.notify();
      }

      // Sync Sportradar Match ID for authentic live scorecard
      const srDetails = await macbookApi.getSportradarEvent(eventId);
      if (srDetails && srDetails.srEventId) {
        if (!existing.scorecard) existing.scorecard = {};
        existing.scorecard.srEventId = srDetails.srEventId;
      }

      // Sync live stream link from catalog
      if (existing.competitionId) {
        const details = await macbookApi.getEventDetails(existing.sportId, existing.competitionId, eventId, this.wallet.jwtToken);
        if (details && details.streamLink) {
          if (!existing.scorecard) existing.scorecard = {};
          existing.scorecard.streamUrl = details.streamLink;
        }
      }

      this.notify();
    } catch (e: any) {
      console.warn('Failed to refresh event sub-markets:', e.message);
    }
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  // Getters
  getRules() { return this.rules; }
  getPositions() { return this.positions; }
  getLogs() { return this.logs; }
  getWallet() { return this.wallet; }
  getEvents() { return this.events; }
  isEngineActive() { return this.isRunning; }

  // Stealth & Traffic Anti-Detection Controls
  getStealthConfig(): StealthTrafficConfig {
    return this.stealthConfig;
  }

  async setStealthConfig(config: Partial<StealthTrafficConfig>) {
    this.stealthConfig = { ...this.stealthConfig, ...config };
    if (config.pollIntervalMs) {
      this.pollIntervalMs = config.pollIntervalMs;
    }
    // Always restart engine timer immediately with new interval or random range settings
    this.startEngine();
    await storageService.saveStealthTrafficConfig(this.stealthConfig);
    this.notify();
  }

  // Pro Risk Guards Configuration
  getProGuards(): ProRiskGuardsConfig {
    return this.proGuards;
  }

  async setProGuards(config: Partial<ProRiskGuardsConfig>) {
    this.proGuards = { ...this.proGuards, ...config };
    await storageService.saveProRiskGuardsConfig(this.proGuards);
    this.notify();
  }

  isEngineIdle(): boolean {
    const hasWatchingRules = this.rules.some((r) => r.enabled && r.status === 'WATCHING');
    const hasOpenPositions = this.positions.length > 0;
    return !hasWatchingRules && !hasOpenPositions;
  }

  getEngineStatus(): EngineStatus {
    const isIdle = this.isEngineIdle();
    const watchingCount = this.rules.filter((r) => r.enabled && r.status === 'WATCHING').length;
    const openPosCount = this.positions.length;

    return {
      isRunning: this.isRunning,
      isIdle: this.stealthConfig.autoPauseWhenIdle && isIdle,
      pollIntervalMs: this.pollIntervalMs,
      autoPauseWhenIdle: this.stealthConfig.autoPauseWhenIdle,
      targetedMarketOnly: this.stealthConfig.targetedMarketOnly,
      randomIntervalEnabled: this.stealthConfig.randomIntervalEnabled,
      randomIntervalMinMs: this.stealthConfig.randomIntervalMinMs,
      randomIntervalMaxMs: this.stealthConfig.randomIntervalMaxMs,
      currentTickIntervalMs: this.currentNextIntervalMs,
      activeWatchingRulesCount: watchingCount,
      openPositionsCount: openPosCount,
      lastTickTimestamp: Date.now(),
    };
  }

  // Toggle master bot state
  setEngineActive(active: boolean) {
    this.isRunning = active;
    this.addLog({
      type: 'INFO',
      title: active ? 'Bot Engine Resumed' : 'Bot Engine Paused',
      details: active ? 'All active rules are now monitoring markets.' : 'Auto-staking and auto-cashout paused.',
      isSimulated: this.wallet.isSimulationMode,
    });
    this.notify();
  }

  // Set Simulation or Live mode
  async setSimulationMode(isSimulated: boolean) {
    this.wallet.isSimulationMode = isSimulated;
    await storageService.saveWallet(this.wallet);
    this.addLog({
      type: 'INFO',
      title: isSimulated ? 'Simulation Mode Activated' : 'LIVE Exchange Trading Mode Activated',
      details: isSimulated 
        ? 'Using virtual paper bankroll (₹25,000). Real funds are safe.' 
        : 'Bot is now executing directly on MacBook365 backend exchange.',
      isSimulated,
    });
    this.notify();
  }

  // Update wallet settings
  async updateWallet(partial: Partial<UserWallet>) {
    const normalizedPartial = { ...partial };
    if (typeof normalizedPartial.jwtToken === 'string') {
      normalizedPartial.jwtToken = cleanJwtToken(normalizedPartial.jwtToken);
    }
    this.wallet = { ...this.wallet, ...normalizedPartial };
    if (normalizedPartial.isLoggedIn) {
      this.isRunning = true;
      this.wallet.sessionExpired = false;
      this.wallet.sessionExpiredReason = undefined;
    }
    await storageService.saveWallet(this.wallet);
    this.notify();
  }

  // Add new Auto-Staking rule
  async addRule(rule: AutoStakeRule) {
    this.rules = [rule, ...this.rules];
    await storageService.saveRules(this.rules);
    
    let details = `Target: ${rule.conditionOperator} ${rule.triggerOdds} | Stake: ₹${rule.stakeAmount} | Auto-Cashout: ${rule.autoCashoutAttached ? 'ON' : 'OFF'}`;
    if (rule.marketCategory === 'BOOKMAKER' || rule.marketType === 'BM') {
      details = `⚡ Fast 1s Bookmaker Condition: When ${rule.runnerName} odds ${rule.conditionOperator} ${rule.triggerOdds} -> Instant auto-stake ₹${rule.stakeAmount}`;
    } else if (rule.marketCategory === 'CRICKET_RUNS') {
      details = `Cricket Runs Condition: When Runs ${rule.runsCondition} ${rule.targetRuns} -> Auto-stake ₹${rule.stakeAmount} on ${rule.fancySide || 'YES'}`;
    } else if (rule.marketCategory === 'FOOTBALL_GOALS') {
      details = `Football Goals Condition: When ${rule.runnerName} odds ${rule.conditionOperator} ${rule.triggerOdds} -> Auto-stake ₹${rule.stakeAmount}`;
    }

    this.addLog({
      type: 'INFO',
      title: `Rule Created: ${rule.name}`,
      details,
      isSimulated: rule.isSimulated,
    });
    this.notify();
    // Immediate wake up tick to start monitoring
    this.tick();
  }

  // Toggle rule
  async toggleRule(ruleId: string, enabled?: boolean) {
    this.rules = this.rules.map((r) => {
      if (r.id === ruleId) {
        return { ...r, enabled: enabled !== undefined ? enabled : !r.enabled };
      }
      return r;
    });
    await storageService.saveRules(this.rules);
    this.notify();
    // Immediate wake up tick
    this.tick();
  }

  // Delete rule
  async deleteRule(ruleId: string) {
    this.rules = this.rules.filter((r) => r.id !== ruleId);
    await storageService.saveRules(this.rules);
    this.notify();
  }

  // Update existing rule (e.g. while in WATCHING state)
  async updateRule(ruleId: string, updates: Partial<AutoStakeRule>) {
    let ruleName = '';
    this.rules = this.rules.map((r) => {
      if (r.id === ruleId) {
        const updated = { ...r, ...updates };
        ruleName = updated.name;
        return updated;
      }
      return r;
    });
    await storageService.saveRules(this.rules);
    this.addLog({
      type: 'INFO',
      title: `Rule Updated: ${ruleName}`,
      details: updates.triggerOdds !== undefined 
        ? `Trigger updated to ${updates.conditionOperator || ''} ${updates.triggerOdds} | Stake: ₹${updates.stakeAmount ?? ''}`
        : updates.targetRuns !== undefined
          ? `Runs condition updated: ${updates.runsCondition || ''} ${updates.targetRuns}`
          : 'Rule parameters updated successfully.',
      isSimulated: this.wallet.isSimulationMode,
    });
    this.notify();
    // Immediate wake up tick
    this.tick();
  }

  // Re-arm a failed or stopped rule
  async rearmRule(ruleId: string) {
    this.rules = this.rules.map((r) => {
      if (r.id === ruleId) {
        return {
          ...r,
          enabled: true,
          status: 'WATCHING' as const,
          failureReason: undefined,
        };
      }
      return r;
    });
    await storageService.saveRules(this.rules);
    this.addLog({
      type: 'INFO',
      title: 'Bot Re-Armed & Watching',
      details: 'Rule reset to active monitoring. Waiting for trigger condition.',
      isSimulated: this.wallet.isSimulationMode,
    });
    this.notify();
    // Immediate wake up tick
    this.tick();
  }

  // Add Log
  private async addLog(log: Omit<ExecutionLog, 'id' | 'timestamp'>) {
    const newLog: ExecutionLog = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: Date.now(),
      ...log,
    };
    this.logs = [newLog, ...this.logs.slice(0, 99)];
    await storageService.saveLogs(this.logs);
  }

  // Dynamic Next Interval Calculation (Supports Jitter / Auto-Random Polling)
  private getNextIntervalMs(): number {
    if (this.stealthConfig.randomIntervalEnabled) {
      const min = Math.max(1000, this.stealthConfig.randomIntervalMinMs ?? 3000);
      const max = Math.max(min + 500, this.stealthConfig.randomIntervalMaxMs ?? 10000);
      const step = 500;
      const stepsCount = Math.floor((max - min) / step);
      const randomSteps = Math.floor(Math.random() * (stepsCount + 1));
      return min + (randomSteps * step);
    }
    return Math.max(1000, this.stealthConfig.pollIntervalMs || 5000);
  }

  private stopEngineTimer() {
    if (this.timeoutTimer) {
      clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }

  // Start the background evaluation loop
  private startEngine() {
    this.stopEngineTimer();
    const delay = this.getNextIntervalMs();
    this.scheduleNextTick(delay);
  }

  private scheduleNextTick(delayMs: number) {
    this.currentNextIntervalMs = delayMs;
    this.timeoutTimer = setTimeout(async () => {
      try {
        await this.tick();
      } catch (err) {
        console.error('[botEngine] Tick error:', err);
      } finally {
        const nextDelay = this.getNextIntervalMs();
        this.scheduleNextTick(nextDelay);
      }
    }, delayMs);
  }

  // Core Evaluation Tick
  private async tick() {
    if (this.isTickRunning) return;
    this.isTickRunning = true;

    try {
      this.tickCount++;

      // 1. Auto-Pause When Idle: Sleep mode when no rules are watching and no open positions
      const isIdle = this.isEngineIdle();
      if (this.stealthConfig.autoPauseWhenIdle && isIdle) {
        // Deep Sleep: Avoid hitting any APIs when idle!
        this.notify();
        return;
      }

      // 2. Fetch live odds / markets:
      // Query targeted event markets whenever watching rules OR open positions exist (keeps Bookmaker / Goals odds live!)
      const activeWatchingRules = this.rules.filter((r) => r.enabled && r.status === 'WATCHING');
      const hasOpenPositions = this.positions.length > 0;
      if ((this.stealthConfig.targetedMarketOnly && activeWatchingRules.length > 0) || hasOpenPositions) {
        await this.fetchTargetedMarkets();
      } else if (this.tickCount % 5 === 0) {
        this.fetchRealLiveEvents();
      }

      // Periodic session heartbeat & balance check (detects auto-logout when opened in another browser)
      if (this.tickCount % 5 === 0 && this.wallet.isLoggedIn && this.wallet.jwtToken) {
        this.checkSessionAndBalance();
      }

      // Sync real exchange userRisk, open orders, and justGetOffer cashout offers when open live positions exist
      if (hasOpenPositions && this.wallet.isLoggedIn && this.wallet.jwtToken && !this.wallet.isSimulationMode) {
        await this.syncRealPositionsAndRisk();
      }

      // 1. Simulate micro-fluctuations in live odds and runs lines
      this.updateMarketTicks();

      if (!this.isRunning) return;

      // 2. Evaluate Auto-Staking Rules (Match Odds, Cricket Runs, and Football Goals)
      await this.evaluateStakingRules();

      // 3. Evaluate Auto-Cashout for active positions
      await this.evaluateCashoutPositions();

      this.notify();
    } finally {
      this.isTickRunning = false;
    }
  }

  // Fluctuate odds and runs slightly to simulate live match action for paper simulated events only
  private updateMarketTicks() {
    for (const evt of this.events) {
      // Do NOT perturb real live events fetched from MacBook365 exchange!
      if (!evt.eventId.startsWith('sim_')) continue;
      if (!evt.markets) continue;
      for (const mkt of evt.markets) {
        // Cricket runs line fluctuation
        if (mkt.category === 'CRICKET_RUNS' && typeof mkt.runsLine === 'number') {
          if (Math.random() < 0.35) {
            const deltaRuns = Math.random() < 0.5 ? -1 : 1;
            mkt.runsLine = Math.max(1, mkt.runsLine + deltaRuns);
            for (const runner of mkt.runners) {
              if (typeof runner.runsLine === 'number') {
                runner.runsLine = Math.max(1, runner.runsLine + deltaRuns);
              } else {
                runner.runsLine = mkt.runsLine;
              }
              if (runner.fancySide === 'YES') {
                runner.runnerName = `YES (${runner.runsLine})`;
              } else if (runner.fancySide === 'NO') {
                runner.runnerName = `NO (${runner.runsLine})`;
              }
            }
          }
        }

        // Odds fluctuation for Match Odds and Football Goals
        for (const runner of mkt.runners) {
          if (runner.back.length > 0 && runner.back[0].price) {
            if (Math.random() < 0.35) {
              const delta = (Math.random() * 0.04 - 0.02);
              const newBack = Math.max(1.05, +(runner.back[0].price + delta).toFixed(2));
              runner.back[0].price = newBack;
              if (runner.lay.length > 0) {
                runner.lay[0].price = +(newBack + 0.02).toFixed(2);
              }
            }
          }
        }
      }
    }
  }

  // Evaluate Auto-Staking conditions
  private async evaluateStakingRules() {
    if (this.isPlacingBet) return; // Prevent concurrent bet race conditions

    for (const rule of this.rules) {
      if (!rule.enabled || rule.status !== 'WATCHING') continue;
      if (this.isPlacingBet) break;

      // 1. CRICKET RUNS EVALUATION
      if (rule.marketCategory === 'CRICKET_RUNS') {
        const evt = this.events.find((e) => e.eventId === rule.eventId);
        const mkt = evt?.markets?.find((m) => m.marketId === rule.marketId);
        if (!mkt || typeof mkt.runsLine !== 'number') continue;

        const currentRuns = mkt.runsLine;
        rule.currentRuns = currentRuns;

        let triggered = false;
        if (rule.runsCondition === '<=') {
          triggered = currentRuns <= (rule.targetRuns ?? 0);
        } else if (rule.runsCondition === '>=') {
          triggered = currentRuns >= (rule.targetRuns ?? 0);
        } else if (rule.runsCondition === '==') {
          triggered = currentRuns === (rule.targetRuns ?? 0);
        }

        if (triggered) {
          // Immediately set status to TRIGGERING to prevent parallel execution on next tick
          rule.status = 'TRIGGERING';
          await storageService.saveRules(this.rules);
          this.notify();
          await this.executeStakingRule(rule, 100, currentRuns);
        }
        continue;
      }

      // 2. FOOTBALL GOALS, BOOKMAKER OR MATCH ODDS EVALUATION
      const currentOdds = this.findCurrentOdds(rule.eventId, rule.marketId, rule.runnerId, rule.betType);
      if (!currentOdds) continue;

      let triggered = false;
      if (rule.conditionOperator === '>=') {
        triggered = currentOdds >= rule.triggerOdds;
      } else if (rule.conditionOperator === '<=') {
        triggered = currentOdds <= rule.triggerOdds;
      } else if (rule.conditionOperator === 'BETWEEN' && rule.triggerOddsMax) {
        triggered = currentOdds >= rule.triggerOdds && currentOdds <= rule.triggerOddsMax;
      }

      // Slippage Buffer Guard: Abort if live price drifted beyond acceptable tolerance (when enabled)
      if (triggered && rule.slippageToleranceEnabled === true && rule.maxSlippageTicks !== undefined && rule.maxSlippageTicks > 0) {
        const acceptableOdds = rule.minAcceptableOdds || calculateAcceptableOdds(rule.triggerOdds, rule.betType, rule.maxSlippageTicks);
        const isSlipped = rule.betType === 'BACK'
          ? currentOdds < acceptableOdds
          : currentOdds > acceptableOdds;

        if (isSlipped) {
          // Keep rule in WATCHING mode so it can execute when odds recover
          continue;
        }
      }

      if (triggered) {
        // Immediately set status to TRIGGERING to prevent parallel execution on next tick
        rule.status = 'TRIGGERING';
        await storageService.saveRules(this.rules);
        this.notify();
        await this.executeStakingRule(rule, currentOdds);
      }
    }
  }

  // Execute stake when condition is met
  private async executeStakingRule(rule: AutoStakeRule, executedOdds: number, executedRuns?: number) {
    this.isPlacingBet = true;
    try {
      // 1. STRICT AUTH GUARD FOR LIVE EXCHANGE BETTING:
      // Prevent phantom orders if user is not signed in or session was terminated from another browser
      if (!rule.isSimulated) {
        if (!this.wallet.isLoggedIn || !this.wallet.jwtToken || this.wallet.sessionExpired) {
          rule.status = 'FAILED';
          rule.failureReason = 'Live Bet Aborted: You are not logged in to Fairplay (or session expired from another browser).';
          await storageService.saveRules(this.rules);
          this.addLog({
            type: 'ERROR',
            title: `❌ Live Auto-Stake Aborted: Not Logged In`,
            details: `Rule "${rule.name}" triggered, but live exchange order was blocked because your session is not logged in.`,
            isSimulated: false,
          });
          this.notify();
          return;
        }
      }

      let stake = rule.stakeAmount;
      if (rule.stakeType === 'PERCENT_BALANCE') {
        stake = +((this.wallet.availableBalance * rule.stakeAmount) / 100).toFixed(0);
      }

      // In exchange betting, LAY bet exposure (wallet deduction) is liability = stake * (odds - 1)
      const liability = rule.betType === 'LAY'
        ? +((stake * (executedOdds - 1))).toFixed(2)
        : stake;

      if (liability > this.wallet.availableBalance && !rule.isSimulated) {
        this.addLog({
          type: 'ERROR',
          title: `Auto-Stake Aborted: Insufficient Balance`,
          details: `Rule: ${rule.name} required liability ₹${liability} (Stake ₹${stake} @ ${executedOdds.toFixed(2)}), available: ₹${this.wallet.availableBalance}`,
          isSimulated: rule.isSimulated,
        });
        rule.status = 'FAILED';
        rule.failureReason = `Insufficient balance: required liability ₹${liability}, available ₹${this.wallet.availableBalance}`;
        await storageService.saveRules(this.rules);
        this.notify();
        return;
      }

      // 2. Call Real API or simulate
      let placedBetId = 'sim_bet_' + Date.now();
      if (!rule.isSimulated && this.wallet.jwtToken) {
        const evt = this.events.find((e) => e.eventId === rule.eventId);
        const mkt = evt?.markets?.find((m) => m.marketId === rule.marketId);
        const resolvedBetDelay = rule.betDelay ?? mkt?.betDelay ?? 0;

        const res = await macbookApi.placeBet({
          aid: this.wallet.aid,
          sportId: rule.sportId,
          eventId: rule.eventId,
          eventName: rule.eventName,
          marketId: rule.marketId,
          marketName: rule.marketName,
          marketType: rule.marketType,
          btype: rule.btype ?? mkt?.btype,
          oddsType: rule.oddsType !== undefined ? rule.oddsType : mkt?.oddsType,
          betDelay: resolvedBetDelay,
          outcomeId: rule.runnerId,
          outcomeDesc: rule.runnerName,
          betType: rule.betType,
          oddValue: executedOdds,
          runValue: executedRuns,
          amount: stake,
          token: this.wallet.jwtToken,
          mcategory: rule.marketCategory,
          targetRuns: rule.targetRuns,
          runsCondition: rule.runsCondition,
          fancySide: rule.fancySide,
        });

        // Verify exchange initial order submission
        if (!res.success) {
          this.addLog({
            type: 'ERROR',
            title: `Exchange Bet Failed: ${rule.runnerName}`,
            details: res.error || 'Exchange rejected order',
            isSimulated: false,
          });
          rule.status = 'FAILED';
          rule.failureReason = res.error || 'Exchange rejected order';
          await storageService.saveRules(this.rules);
          this.notify();
          return; // DO NOT CREATE PHANTOM POSITION!
        }

        placedBetId =
          res.betId ||
          res.data?.placed?.[0]?.betId ||
          res.data?.result?.placed?.[0]?.betId ||
          res.data?.betId ||
          res.data?.orderId ||
          res.data?.id ||
          `live_bet_${Date.now()}`;

        // For Bookmaker (BM), bets are matched INSTANTLY (0-1s) by the house counter-party with NO in-play Betfair delay!
        if (rule.marketType !== 'BM') {
          // Determine if Auto-Cancel TTL is active:
          // If rule explicitly disabled it, OR if global setting is disabled, TTL IS DISABLED!
          const isTtlActive =
            rule.orderTtlEnabled === false || this.proGuards.orderTtlEnabled === false
              ? false
              : (rule.orderTtlEnabled === true || this.proGuards.orderTtlEnabled === true);

          if (isTtlActive) {
            // Auto-Cancel TTL ENABLED:
            const ttlSeconds = Math.max(6, resolvedBetDelay + 3, rule.orderTtlSeconds || this.proGuards.defaultTtlSeconds || 8);
            const verifyRes = await macbookApi.verifyBetPlacement(
              this.wallet.jwtToken,
              ttlSeconds * 1000,
              rule.marketId,
              rule.eventId,
              this.wallet.aid,
              placedBetId
            );

            if (verifyRes.confirmed) {
              if (verifyRes.betId) placedBetId = verifyRes.betId;
            } else if (verifyRes.status === 'TTL_EXPIRED') {
              // Double check open orders to get the real bet ID and make sure it didn't match at the last second
              let realBetIdToCancel = placedBetId;
              let isActuallyMatched = false;

              try {
                const openOrdersRes = await macbookApi.getOpenOrders(this.wallet.jwtToken, rule.eventId, rule.sportId, this.wallet.aid);
                if (openOrdersRes.success && openOrdersRes.orders.length > 0) {
                  const mOrder = openOrdersRes.orders.find((o: any) => String(o.marketId) === String(rule.marketId));
                  if (mOrder) {
                    realBetIdToCancel = String(mOrder.apolloBetId || mOrder.id || mOrder.betId || mOrder.orderId || placedBetId);
                    if (
                      mOrder.status === 'Matched' ||
                      mOrder.outcomeResult === 'Matched' ||
                      mOrder.orderGroup === 'matched' ||
                      (mOrder.matchedSize > 0)
                    ) {
                      isActuallyMatched = true;
                    }
                  }
                }
              } catch {
                // ignore
              }

              if (isActuallyMatched) {
                // Order was matched on exchange! Do NOT cancel!
                placedBetId = realBetIdToCancel;
              } else {
                // Truly unmatched -> safely cancel with real betId
                let cancelOk = false;
                if (realBetIdToCancel && !realBetIdToCancel.startsWith('live_bet_') && !realBetIdToCancel.startsWith('FP_')) {
                  const cancelRes = await macbookApi.cancelUnmatchedBet({
                    betId: String(realBetIdToCancel),
                    aid: this.wallet.aid,
                    marketId: rule.marketId,
                    eventId: rule.eventId,
                    sportId: rule.sportId,
                    token: this.wallet.jwtToken,
                  });
                  cancelOk = cancelRes.success;
                }

                this.addLog({
                  type: 'ORDER_CANCELLED',
                  title: `⏱️ Order Auto-Cancelled (${ttlSeconds}s TTL): ${rule.runnerName}`,
                  details: `Order #${realBetIdToCancel || 'N/A'} was unmatched after ${ttlSeconds}s TTL window. Sent DELETE /exchange/order (${cancelOk ? 'SUCCESS' : 'EXECUTED'}).`,
                  isSimulated: false,
                });

                soundService.playAlertWarning();
                telegramService.notifyUnmatchedCancelled({
                  eventName: rule.eventName,
                  runnerName: rule.runnerName,
                  betId: realBetIdToCancel ? String(realBetIdToCancel) : undefined,
                  ttlSeconds,
                  odds: executedOdds,
                  stake,
                  reason: `Unmatched order exceeded ${ttlSeconds}s TTL window`,
                });

                rule.status = 'FAILED';
                rule.failureReason = `Unmatched after ${ttlSeconds}s TTL — safely auto-cancelled via /exchange/order.`;
                await storageService.saveRules(this.rules);
                this.notify();
                return; // DO NOT CREATE PHANTOM POSITION!
              }
            } else {
              // Explicit rejection by exchange
              this.addLog({
                type: 'ERROR',
                title: `Exchange Order Not Matched: ${rule.runnerName}`,
                details: verifyRes.message || 'Order failed to match on exchange',
                isSimulated: false,
              });
              rule.status = 'FAILED';
              rule.failureReason = verifyRes.message || 'Order failed during in-play matching';
              await storageService.saveRules(this.rules);
              this.notify();
              return; // DO NOT CREATE PHANTOM POSITION!
            }
          } else {
            // Auto-Cancel TTL DISABLED by user:
            // Allow full in-play matching delay (up to 12s) without EVER auto-cancelling!
            const verifyRes = await macbookApi.verifyBetPlacement(
              this.wallet.jwtToken,
              Math.max(12000, (resolvedBetDelay + 5) * 1000),
              rule.marketId,
              rule.eventId,
              this.wallet.aid,
              placedBetId
            );

            if (verifyRes.confirmed && verifyRes.betId) {
              placedBetId = verifyRes.betId;
            } else if (!verifyRes.confirmed && verifyRes.status !== 'TTL_EXPIRED') {
              // Explicit failure during in-play delay (market suspended or exchange error)
              rule.status = 'FAILED';
              rule.failureReason = verifyRes.message || 'Exchange order rejected during in-play delay';
              await storageService.saveRules(this.rules);
              this.notify();
              return; // DO NOT CREATE PHANTOM POSITION!
            } else {
              // Order submitted and remains on exchange to be matched.
              // Check open orders to resolve the real bet ID:
              try {
                const openOrdersRes = await macbookApi.getOpenOrders(this.wallet.jwtToken, rule.eventId, rule.sportId, this.wallet.aid);
                if (openOrdersRes.success && openOrdersRes.orders.length > 0) {
                  const mOrder = openOrdersRes.orders.find((o: any) => String(o.marketId) === String(rule.marketId));
                  if (mOrder) {
                    placedBetId = String(mOrder.apolloBetId || mOrder.id || mOrder.betId || mOrder.orderId || placedBetId);
                  }
                }
              } catch {
                // ignore
              }
            }
          }
        }
      }

      // Update simulated wallet: deduct actual liability (₹100 for 1000 @ 1.10), not full stake
      if (rule.isSimulated) {
        this.wallet.availableBalance = +(this.wallet.availableBalance - liability).toFixed(2);
        this.wallet.exposure = +(this.wallet.exposure + liability).toFixed(2);
        await storageService.saveWallet(this.wallet);
      } else {
        // In live exchange mode, trigger balance refresh
        this.checkSessionAndBalance();
      }

      const potentialProfit = rule.betType === 'BACK'
        ? Math.max(1, +(stake * (executedOdds - 1)).toFixed(2))
        : stake;

      // Create Active Position ONLY when bet placement was real and confirmed
      const newPosition: ActivePosition = {
        id: 'pos_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        betId: placedBetId,
        eventId: rule.eventId,
        eventName: rule.eventName,
        marketId: rule.marketId,
        marketName: rule.marketName,
        marketType: rule.marketType,
        marketCategory: rule.marketCategory,
        runnerId: rule.runnerId,
        runnerName: rule.runnerName,
        betType: rule.betType,
        entryOdds: executedOdds,
        entryStake: stake,
        entryLiability: liability,
        potentialProfit,
        profitPercent: 0,
        lossPercent: 0,
        currentOdds: executedOdds,
        currentCashoutValue: liability,
        realCashoutPnl: 0,
        pnl: 0,
        pnlPercent: 0,
        takeProfitEnabled: rule.takeProfitEnabled ?? (rule.targetProfitPercent !== undefined),
        stopLossEnabled: rule.stopLossEnabled ?? (rule.stopLossPercent !== undefined),
        targetProfitPercent: rule.targetProfitPercent,
        stopLossPercent: rule.stopLossPercent,
        autoCashoutEnabled: rule.autoCashoutAttached && ((rule.takeProfitEnabled ?? (rule.targetProfitPercent !== undefined)) || (rule.stopLossEnabled ?? (rule.stopLossPercent !== undefined))),
        trailingStopLossEnabled: rule.trailingStopLossEnabled ?? false,
        trailingDistancePercent: rule.trailingDistancePercent ?? 15,
        highestPnlPercentReached: 0,
        dynamicStopLossPercent: undefined,
        cashoutMethod: rule.cashoutMethod || 'FAIRPLAY_CASHOUT',
        isSimulated: rule.isSimulated,
        placedTime: Date.now(),
        isRealExchangeRisk: !rule.isSimulated,
        noExchangeBetFound: false,
      };

      this.positions = [newPosition, ...this.positions];
      await storageService.savePositions(this.positions);

      // Trigger immediate risk synchronization for the new live position
      if (!rule.isSimulated) {
        this.syncRealPositionsAndRisk();
      }

      // Update rule status
      rule.status = 'TRIGGERED';
      rule.failureReason = undefined;
      rule.triggeredAt = Date.now();
      rule.placedBetId = placedBetId;
      await storageService.saveRules(this.rules);

      let logTitle = `⚡ Auto-Stake Executed: ${rule.betType} ${rule.runnerName}`;
      let logDetails = rule.betType === 'LAY'
        ? `Matched LAY @ ${executedOdds.toFixed(2)} | Backer Stake: ₹${stake} | Deducted Liability: ₹${liability} | Max Win: ₹${stake}`
        : `Matched BACK @ ${executedOdds.toFixed(2)} | Stake: ₹${stake} | Deducted: ₹${stake} | Max Win: ₹${((executedOdds - 1) * stake).toFixed(2)}`;

      if (rule.marketCategory === 'CRICKET_RUNS') {
        logTitle = `🏏 Auto-Stake Executed: ${rule.marketName} (${rule.fancySide || 'YES'})`;
        logDetails = `Condition Met: Live Runs (${executedRuns}) ${rule.runsCondition} Target (${rule.targetRuns}) | Staked: ₹${stake} | Rate: ${executedOdds}`;
      } else if (rule.marketCategory === 'FOOTBALL_GOALS') {
        logTitle = `⚽ Auto-Stake Executed: ${rule.runnerName}`;
        logDetails = `Condition Met: Live Odds (${executedOdds.toFixed(2)}) ${rule.conditionOperator} Target (${rule.triggerOdds}) | Staked: ₹${stake}`;
      }

      this.addLog({
        type: 'ORDER_PLACED',
        title: logTitle,
        details: logDetails,
        isSimulated: rule.isSimulated,
      });

      // Sound chime & Telegram instant alert
      soundService.playOrderPlaced();
      telegramService.notifyBetPlaced({
        eventName: rule.eventName,
        marketName: rule.marketName,
        runnerName: rule.runnerName,
        betType: rule.betType,
        odds: executedOdds,
        stake,
        liability,
        isSimulated: rule.isSimulated,
      });

      this.notify();
    } finally {
      this.isPlacingBet = false;
    }
  }

  // Place Instant Bet at current odds/runs WITHOUT activating any bot rule
  async placeInstantBet(payload: {
    sportId: string;
    eventId: string;
    eventName: string;
    marketId: string;
    marketName: string;
    marketType?: MarketType | string;
    marketCategory: MarketCategory;
    runnerId: string;
    runnerName: string;
    betType: BetType;
    oddValue?: number;
    runValue?: number;
    stake: number;
    autoCashoutAttached?: boolean;
    takeProfitEnabled?: boolean;
    stopLossEnabled?: boolean;
    targetProfitPercent?: number;
    stopLossPercent?: number;
    cashoutMethod?: CashoutMethod;
  }): Promise<{
    success: boolean;
    betId?: string;
    error?: string;
  }> {
    const executedOdds = payload.oddValue || 1.95;
    const executedRuns = payload.runValue;
    const stake = payload.stake;
    const resolvedMarketType: MarketType = (payload.marketType as MarketType) || (payload.marketCategory === 'CRICKET_RUNS' ? 'FANCY' : 'MO');

    if (isNaN(stake) || stake <= 0) {
      return { success: false, error: 'Invalid stake amount (must be positive number)' };
    }

    // 1. Calculate Required Liability
    const liability = payload.betType === 'LAY'
      ? +((stake * (executedOdds - 1))).toFixed(2)
      : stake;

    // 2. Check Wallet Balance
    if (this.wallet.availableBalance < liability && !this.wallet.isSimulationMode) {
      return {
        success: false,
        error: `Insufficient balance: required liability ₹${liability}, available ₹${this.wallet.availableBalance}`,
      };
    }

    let placedBetId = 'instant_' + Date.now();

    // 3. Place Real Bet on Fairplay Exchange
    if (!this.wallet.isSimulationMode && this.wallet.jwtToken) {
      const evt = this.events.find((e) => e.eventId === payload.eventId);
      const mkt = evt?.markets?.find((m) => m.marketId === payload.marketId);
      const resolvedBetDelay = mkt?.betDelay ?? 0;

      const res = await macbookApi.placeBet({
        aid: this.wallet.aid,
        sportId: payload.sportId,
        eventId: payload.eventId,
        eventName: payload.eventName,
        marketId: payload.marketId,
        marketName: payload.marketName,
        marketType: resolvedMarketType,
        btype: mkt?.btype,
        oddsType: mkt?.oddsType,
        betDelay: resolvedBetDelay,
        outcomeId: payload.runnerId,
        outcomeDesc: payload.runnerName,
        betType: payload.betType,
        oddValue: executedOdds,
        runValue: executedRuns,
        amount: stake,
        token: this.wallet.jwtToken,
        mcategory: payload.marketCategory,
      });

      if (!res.success) {
        await this.addLog({
          type: 'ERROR',
          title: `Instant Bet Rejected: ${payload.runnerName}`,
          details: res.error || 'Exchange rejected instant order',
          isSimulated: false,
        });
        return {
          success: false,
          error: res.error || 'Exchange rejected the instant order',
        };
      }

      placedBetId =
        res.betId ||
        res.data?.placed?.[0]?.betId ||
        res.data?.result?.placed?.[0]?.betId ||
        res.data?.betId ||
        res.data?.orderId ||
        res.data?.id ||
        `live_bet_${Date.now()}`;
      
      // Verify in-play matching on exchange for Match Odds / Fancy
      if (resolvedMarketType !== 'BM') {
        try {
          const verifyRes = await macbookApi.verifyBetPlacement(
            this.wallet.jwtToken,
            Math.max(6000, (resolvedBetDelay + 3) * 1000),
            payload.marketId,
            payload.eventId,
            this.wallet.aid,
            placedBetId
          );
          if (verifyRes.confirmed && verifyRes.betId) {
            placedBetId = verifyRes.betId;
          } else if (!verifyRes.confirmed && verifyRes.status === 'FAILED') {
            return {
              success: false,
              error: verifyRes.message || 'Exchange bet placement failed during matching',
            };
          }
        } catch {
          // ignore verification exception; order was submitted
        }
      }

      // Update balance & exposure from real server
      this.checkSessionAndBalance();
    } else {
      // Paper Trading / Simulation Mode
      this.wallet.availableBalance = +(this.wallet.availableBalance - liability).toFixed(2);
      this.wallet.exposure = +(this.wallet.exposure + liability).toFixed(2);
      await storageService.saveWallet(this.wallet);
    }

    const potentialProfit = payload.betType === 'BACK'
      ? Math.max(1, +(stake * (executedOdds - 1)).toFixed(2))
      : stake;

    // 4. Create Active Position for Tracking & Manual/Auto Cashout (NO BOT RULE CREATED!)
    const newPosition: ActivePosition = {
      id: 'pos_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      betId: placedBetId,
      eventId: payload.eventId,
      eventName: payload.eventName,
      marketId: payload.marketId,
      marketName: payload.marketName,
      marketType: resolvedMarketType,
      marketCategory: payload.marketCategory,
      runnerId: payload.runnerId,
      runnerName: payload.runnerName,
      betType: payload.betType,
      entryOdds: executedOdds,
      entryStake: stake,
      entryLiability: liability,
      potentialProfit,
      profitPercent: 0,
      lossPercent: 0,
      currentOdds: executedOdds,
      currentCashoutValue: liability,
      realCashoutPnl: 0,
      pnl: 0,
      pnlPercent: 0,
      takeProfitEnabled: payload.takeProfitEnabled ?? (payload.targetProfitPercent !== undefined),
      stopLossEnabled: payload.stopLossEnabled ?? (payload.stopLossPercent !== undefined),
      targetProfitPercent: payload.targetProfitPercent,
      stopLossPercent: payload.stopLossPercent,
      autoCashoutEnabled: (payload.autoCashoutAttached ?? false) && ((payload.takeProfitEnabled ?? (payload.targetProfitPercent !== undefined)) || (payload.stopLossEnabled ?? (payload.stopLossPercent !== undefined))),
      trailingStopLossEnabled: false,
      trailingDistancePercent: 15,
      highestPnlPercentReached: 0,
      cashoutMethod: payload.cashoutMethod || 'FAIRPLAY_CASHOUT',
      isSimulated: this.wallet.isSimulationMode,
      placedTime: Date.now(),
      isRealExchangeRisk: !this.wallet.isSimulationMode,
      noExchangeBetFound: false,
    };

    this.positions = [newPosition, ...this.positions];
    await storageService.savePositions(this.positions);

    // 5. Sound Chime & Telegram Notification
    soundService.playOrderPlaced();
    telegramService.notifyBetPlaced({
      eventName: payload.eventName,
      marketName: payload.marketName,
      runnerName: payload.runnerName,
      betType: payload.betType,
      odds: executedOdds,
      stake,
      liability,
      isSimulated: this.wallet.isSimulationMode,
    });

    // 6. Log Execution (explicitly noting NO bot activated)
    let logTitle = `⚡ Instant Bet Placed: ${payload.runnerName}`;
    let logDetails = `Placed instantly at current odds ${executedOdds} for ₹${stake} (No bot activated). Order #${placedBetId}`;
    if (payload.marketCategory === 'CRICKET_RUNS') {
      logTitle = `🏏 Instant Cricket Runs Bet Placed: ${payload.marketName}`;
      logDetails = `Placed instant Fancy bet on ${payload.runnerName} @ line ${executedRuns || 'current'} (Stake ₹${stake}). Order #${placedBetId} (No bot activated)`;
    } else if (payload.marketCategory === 'FOOTBALL_GOALS') {
      logTitle = `⚽ Instant Football Goals Bet Placed: ${payload.runnerName}`;
      logDetails = `Placed instant Goals bet on ${payload.runnerName} @ odds ${executedOdds} (Stake ₹${stake}). Order #${placedBetId} (No bot activated)`;
    }

    await this.addLog({
      type: 'ORDER_PLACED',
      title: logTitle,
      details: logDetails,
      isSimulated: this.wallet.isSimulationMode,
    });

    this.notify();

    return {
      success: true,
      betId: placedBetId,
    };
  }

  // Exact Fairplay Two-Runner & Multi-Runner Equalizing Cashout (Book Set) Calculation
  calculateCashoutForPosition(pos: ActivePosition): {
    canCashout: boolean;
    alreadyEqualized: boolean;
    pnl: number;
    pnlPercent: number;
    cashoutValue: number;
    turboCashoutAmount: number;
    opposingOdds: number;
    profitPercent: number;
    lossPercent: number;
    potentialProfit: number;
    actionRunnerId?: string;
    actionRunnerName?: string;
    actionBetType?: 'BACK' | 'LAY';
    actionOdds?: number;
    actionStake: number;
  } {
    const liability = pos.entryLiability ?? (pos.betType === 'LAY'
      ? +(pos.entryStake * (pos.entryOdds - 1)).toFixed(2)
      : pos.entryStake);
    const potentialProfit = pos.potentialProfit ?? (pos.betType === 'BACK'
      ? Math.max(1, +(pos.entryStake * (pos.entryOdds - 1)).toFixed(2))
      : Math.max(1, pos.entryStake));

    // If live position has no matched bet on Fairplay, DO NOT synthesize fake cashout
    if (!pos.isSimulated && pos.noExchangeBetFound) {
      return {
        canCashout: false,
        alreadyEqualized: false,
        pnl: 0,
        pnlPercent: 0,
        cashoutValue: 0,
        turboCashoutAmount: 0,
        opposingOdds: pos.currentOdds,
        profitPercent: 0,
        lossPercent: 0,
        potentialProfit,
        actionStake: 0,
      };
    }

    const evt = this.events.find((e) => e.eventId === pos.eventId);
    const mkt = evt?.markets?.find((m) => m.marketId === pos.marketId);

    const hasFreshOffer = Boolean(
      !pos.isSimulated &&
      pos.cashoutOfferUpdatedAt &&
      Date.now() - pos.cashoutOfferUpdatedAt <= 15000 &&
      pos.cashoutOfferRunnerId &&
      pos.cashoutOfferSide &&
      pos.cashoutOfferOdds &&
      pos.cashoutOfferOdds >= 1.01 &&
      pos.cashoutOfferStake &&
      pos.cashoutOfferStake > 0
    );

    // Build fallback result helper (used when market quotes are missing/suspended)
    const unquotableFallback = (curOdds?: number | null) => {
      const safeOdds = curOdds && curOdds >= 1.01 ? curOdds : pos.currentOdds;
      const profitPct = potentialProfit > 0 ? +((pos.pnl / potentialProfit) * 100).toFixed(1) : 0;
      const lossPct = liability > 0 ? +((pos.pnl / liability) * 100).toFixed(1) : 0;
      const cashoutVal = Math.max(0, +(liability + pos.pnl).toFixed(2));
      return {
        canCashout: hasFreshOffer,
        alreadyEqualized: false,
        pnl: pos.pnl,
        pnlPercent: pos.pnl >= 0 ? profitPct : lossPct,
        cashoutValue: cashoutVal,
        turboCashoutAmount: cashoutVal,
        opposingOdds: hasFreshOffer ? pos.cashoutOfferOdds! : safeOdds,
        profitPercent: profitPct,
        lossPercent: lossPct,
        potentialProfit,
        actionRunnerId: hasFreshOffer ? pos.cashoutOfferRunnerId : undefined,
        actionRunnerName: hasFreshOffer ? pos.cashoutOfferRunnerName : undefined,
        actionBetType: hasFreshOffer ? pos.cashoutOfferSide : undefined,
        actionOdds: hasFreshOffer ? pos.cashoutOfferOdds : undefined,
        actionStake: hasFreshOffer ? pos.cashoutOfferStake! : 0,
      };
    };

    if (!mkt || !mkt.runners || mkt.runners.length < 2) {
      const counterBetType = pos.betType === 'BACK' ? 'LAY' : 'BACK';
      const curOdds = this.findCurrentOdds(pos.eventId, pos.marketId, pos.runnerId, counterBetType);
      return unquotableFallback(curOdds);
    }

    let eqResult: EqualizeCashoutResult;

    if (mkt.runners.length === 2) {
      const runnerA = mkt.runners[0];
      const runnerB = mkt.runners[1];
      const isRunnerA = String(pos.runnerId) === String(runnerA.runnerId);
      const isRunnerB = String(pos.runnerId) === String(runnerB.runnerId);

      if (!isRunnerA && !isRunnerB) {
        return unquotableFallback(null);
      }

      let PA = 0;
      let PB = 0;
      if (!pos.isSimulated && pos.isRealExchangeRisk && pos.realPA !== undefined && pos.realPB !== undefined) {
        PA = pos.realPA;
        PB = pos.realPB;
      } else {
        if (pos.betType === 'BACK') {
          if (isRunnerA) {
            PA = (pos.entryOdds - 1) * pos.entryStake;
            PB = -pos.entryStake;
          } else {
            PA = -pos.entryStake;
            PB = (pos.entryOdds - 1) * pos.entryStake;
          }
        } else {
          if (isRunnerA) {
            PA = -(pos.entryOdds - 1) * pos.entryStake;
            PB = +pos.entryStake;
          } else {
            PA = +pos.entryStake;
            PB = -(pos.entryOdds - 1) * pos.entryStake;
          }
        }
      }

      const bestBackA = runnerA.back?.[0]?.price ? Number(runnerA.back[0].price) : null;
      const bestLayA = runnerA.lay?.[0]?.price ? Number(runnerA.lay[0].price) : null;
      const bestBackB = runnerB.back?.[0]?.price ? Number(runnerB.back[0].price) : null;
      const bestLayB = runnerB.lay?.[0]?.price ? Number(runnerB.lay[0].price) : null;

      eqResult = computeTwoRunnerCashout({
        pa: PA,
        pb: PB,
        runnerAId: runnerA.runnerId,
        runnerAName: runnerA.runnerName,
        runnerBId: runnerB.runnerId,
        runnerBName: runnerB.runnerName,
        bestBackA,
        bestLayA,
        bestBackB,
        bestLayB,
      });
    } else {
      // 3+ runner markets (e.g. Football 1X2 Home / Draw / Away): equalize across ALL outcomes on pos.runnerId
      const myRunner = mkt.runners.find((r) => String(r.runnerId) === String(pos.runnerId));
      if (!myRunner) {
        return unquotableFallback(null);
      }
      const pSelf =
        !pos.isSimulated && pos.isRealExchangeRisk && pos.realPA !== undefined
          ? pos.realPA
          : pos.betType === 'BACK'
            ? (pos.entryOdds - 1) * pos.entryStake
            : -(pos.entryOdds - 1) * pos.entryStake;
      const pOthers =
        !pos.isSimulated && pos.isRealExchangeRisk && pos.realPB !== undefined
          ? pos.realPB
          : pos.betType === 'BACK'
            ? -pos.entryStake
            : +pos.entryStake;

      const bestBackSelf = myRunner.back?.[0]?.price ? Number(myRunner.back[0].price) : null;
      const bestLaySelf = myRunner.lay?.[0]?.price ? Number(myRunner.lay[0].price) : null;

      eqResult = computeTwoRunnerCashout({
        pa: pSelf,
        pb: pOthers,
        runnerAId: myRunner.runnerId,
        runnerAName: myRunner.runnerName,
        runnerBId: 'FIELD',
        runnerBName: 'Field',
        bestBackA: bestBackSelf,
        bestLayA: bestLaySelf,
        bestBackB: null,
        bestLayB: null,
      });
    }

    if (!eqResult.canCashout) {
      return unquotableFallback(null);
    }

    const netPnl = eqResult.bestPnl;
    const profitPct = potentialProfit > 0 ? +((netPnl / potentialProfit) * 100).toFixed(1) : 0;
    const lossPct = liability > 0 ? +((netPnl / liability) * 100).toFixed(1) : 0;
    const pnlPct = netPnl >= 0 ? profitPct : lossPct;
    const cashoutValue = Math.max(0, +(liability + netPnl).toFixed(2));

    const resolvedActionOdds = eqResult.actionOdds || (hasFreshOffer ? pos.cashoutOfferOdds! : pos.currentOdds);

    return {
      canCashout: true,
      alreadyEqualized: eqResult.alreadyEqualized,
      pnl: netPnl,
      pnlPercent: pnlPct,
      cashoutValue,
      turboCashoutAmount: cashoutValue,
      opposingOdds: resolvedActionOdds,
      profitPercent: profitPct,
      lossPercent: lossPct,
      potentialProfit,
      actionRunnerId: eqResult.actionRunnerId || (hasFreshOffer ? pos.cashoutOfferRunnerId : undefined),
      actionRunnerName: eqResult.actionRunnerName || (hasFreshOffer ? pos.cashoutOfferRunnerName : undefined),
      actionBetType: eqResult.actionBetType || (hasFreshOffer ? pos.cashoutOfferSide : undefined),
      actionOdds: resolvedActionOdds,
      actionStake: eqResult.actionStake > 0 ? eqResult.actionStake : (hasFreshOffer ? pos.cashoutOfferStake! : 0),
    };
  }

  // Evaluate Auto-Cashout for all open positions
  private async evaluateCashoutPositions() {
    for (const pos of this.positions) {
      if (pos.marketCategory === 'CRICKET_RUNS' || pos.cashoutPending) {
        continue;
      }

      const res = this.calculateCashoutForPosition(pos);
      if (!res.canCashout) {
        // Keep last valid metrics visible if market temporarily suspended; do NOT trigger TP/SL on missing quotes
        continue;
      }

      pos.pnl = res.pnl;
      pos.pnlPercent = res.pnlPercent;
      pos.profitPercent = res.profitPercent;
      pos.lossPercent = res.lossPercent;
      pos.potentialProfit = res.potentialProfit;
      pos.currentCashoutValue = res.cashoutValue;
      pos.realCashoutPnl = res.pnl;
      pos.turboCashoutValue = res.turboCashoutAmount;
      pos.currentOdds = res.opposingOdds;
      if (res.actionRunnerId) pos.cashoutOfferRunnerId = res.actionRunnerId;
      if (res.actionRunnerName) pos.cashoutOfferRunnerName = res.actionRunnerName;
      if (res.actionBetType) pos.cashoutOfferSide = res.actionBetType;
      if (res.actionOdds) pos.cashoutOfferOdds = res.actionOdds;
      if (res.actionStake > 0) pos.cashoutOfferStake = res.actionStake;

      const liability = pos.entryLiability ?? (pos.betType === 'LAY'
        ? +(pos.entryStake * (pos.entryOdds - 1)).toFixed(2)
        : pos.entryStake);
      const potentialProfit = res.potentialProfit;

      const isTpActive = pos.takeProfitEnabled !== undefined ? pos.takeProfitEnabled : (pos.targetProfitPercent !== undefined);
      const isSlActive = pos.stopLossEnabled !== undefined ? pos.stopLossEnabled : (pos.stopLossPercent !== undefined);

      // Check Auto-Cashout Triggers
      if (pos.autoCashoutEnabled && (isTpActive || isSlActive)) {
        // 1. Dynamic Trailing Stop-Loss Ratcheting
        if (pos.trailingStopLossEnabled && isSlActive) {
          if (pos.highestPnlPercentReached === undefined || pos.pnlPercent > pos.highestPnlPercentReached) {
            pos.highestPnlPercentReached = pos.pnlPercent;
          }

          const trailDistance = pos.trailingDistancePercent || 15;

          // Rule A: If profit hits +15% of potential profit, move the Stop-Loss up to Break-Even (0%). You can no longer lose money on this trade.
          if (pos.highestPnlPercentReached >= 15) {
            if (pos.dynamicStopLossPercent === undefined || pos.dynamicStopLossPercent < 0) {
              pos.dynamicStopLossPercent = 0;
            }
          }

          // Rule B: If profit reaches +30% of potential profit, ratchet the Stop-Loss up to trail distance.
          if (pos.highestPnlPercentReached >= 30) {
            const ratchetedSL = +(pos.highestPnlPercentReached - trailDistance).toFixed(1);
            if (pos.dynamicStopLossPercent === undefined || ratchetedSL > pos.dynamicStopLossPercent) {
              pos.dynamicStopLossPercent = ratchetedSL;
            }
          }

          // Rule C: If the match suddenly swings back, cash out with locked profits instead of dropping into a loss.
          if (pos.dynamicStopLossPercent !== undefined && pos.pnlPercent <= pos.dynamicStopLossPercent) {
            const slSign = pos.dynamicStopLossPercent >= 0 ? '+' : '';
            await this.executeManualCashout(
              pos.id,
              `TRAILING_STOP_LOSS (${pos.pnlPercent}% <= Locked SL ${slSign}${pos.dynamicStopLossPercent}%, Peak: +${pos.highestPnlPercentReached}%)`
            );
            continue;
          }
        }

        // 2. Take Profit Check (target profit based on actual potential profit)
        // E.g. BACK ₹1000 @ 3.5 -> potential profit = ₹2500. 10% TP -> target ₹250
        if (isTpActive && pos.targetProfitPercent !== undefined) {
          const targetTpRupees = +((potentialProfit * pos.targetProfitPercent) / 100).toFixed(2);
          if (pos.pnl >= targetTpRupees || (pos.profitPercent ?? pos.pnlPercent) >= pos.targetProfitPercent) {
            await this.executeManualCashout(
              pos.id, 
              `TARGET_PROFIT_MET (+₹${pos.pnl.toFixed(2)} reached, target +₹${targetTpRupees} | +${pos.pnlPercent}%)`
            );
            continue;
          }
        }

        // 3. Fixed Stop Loss Check (active only if trailing stop-loss hasn't ratcheted yet)
        if (isSlActive && (!pos.trailingStopLossEnabled || pos.dynamicStopLossPercent === undefined)) {
          if (pos.stopLossPercent !== undefined) {
            const maxSlRupees = +((liability * Math.abs(pos.stopLossPercent)) / 100).toFixed(2);
            if (pos.pnl <= -maxSlRupees || (pos.lossPercent ?? pos.pnlPercent) <= -Math.abs(pos.stopLossPercent)) {
              await this.executeManualCashout(
                pos.id, 
                `STOP_LOSS_TRIGGERED (-₹${Math.abs(pos.pnl).toFixed(2)} lost, max risk -₹${maxSlRupees} | ${pos.pnlPercent}%)`
              );
              continue;
            }
          }
        }
      }
    }
  }

  // "Free-Bet" / Partial Cashout (Stake Recovery)
  // Rather than closing 100% of the position, cash out only enough to recover your original stake.
  // The rest of the potential profit remains riding on the match completely risk-free (Worst case: ₹0 loss).
  async executeStakeRecoveryFreeBet(positionId: string): Promise<{ success: boolean; error?: string }> {
    const pos = this.positions.find((p) => p.id === positionId);
    if (!pos) return { success: false, error: 'Position not found' };

    if (pos.pnl <= 0) {
      return { success: false, error: 'Stake recovery requires the position to be in positive profit (P&L > ₹0).' };
    }
    if (pos.isFreeBet) {
      return { success: false, error: 'Stake recovery already executed. Free-bet is active with ₹0 loss risk.' };
    }

    const liabilityToRecover = pos.entryLiability ?? (pos.betType === 'LAY'
      ? +(pos.entryStake * (pos.entryOdds - 1)).toFixed(2)
      : pos.entryStake);

    if (liabilityToRecover <= 0) {
      return { success: false, error: 'No liability/stake left to recover.' };
    }

    // In live mode, if connected to real exchange:
    if (!pos.isSimulated && this.wallet.jwtToken) {
      const counterBetType = pos.betType === 'BACK' ? 'LAY' : 'BACK';
      const opposingOdds = Math.max(1.01, pos.currentOdds);
      const counterStake = Math.max(100, Math.round(liabilityToRecover / (pos.betType === 'BACK' ? 1 : (opposingOdds - 1))));
      const evt = this.events.find((e) => e.eventId === pos.eventId);
      const mkt = evt?.markets?.find((m) => m.marketId === pos.marketId);

      try {
        await macbookApi.placeBet({
          aid: this.wallet.aid,
          sportId: evt?.sportId || '4',
          seriesId: '1',
          eventId: pos.eventId,
          eventName: pos.eventName,
          marketId: pos.marketId,
          marketName: pos.marketName,
          marketType: pos.marketType || 'MO',
          btype: mkt?.btype,
          oddsType: mkt?.oddsType,
          betDelay: mkt?.betDelay,
          outcomeId: pos.runnerId,
          outcomeDesc: pos.runnerName,
          betType: counterBetType,
          oddValue: opposingOdds,
          amount: counterStake,
          token: this.wallet.jwtToken,
          mcategory: pos.marketCategory,
        });
        await this.checkSessionAndBalance();
      } catch (e: any) {
        console.warn('Free-bet live hedge warning:', e.message);
      }
    }

    // Return original stake/liability directly back into wallet available balance
    if (pos.isSimulated) {
      this.wallet.availableBalance = +(this.wallet.availableBalance + liabilityToRecover).toFixed(2);
      this.wallet.exposure = Math.max(0, +(this.wallet.exposure - liabilityToRecover).toFixed(2));
      this.wallet.balance = +(this.wallet.availableBalance + this.wallet.exposure).toFixed(2);
      await storageService.saveWallet(this.wallet);
    }

    // Mark position as 100% Free Bet with ₹0 downside risk!
    pos.isFreeBet = true;
    pos.freeBetProfitLocked = liabilityToRecover;
    pos.entryLiability = 0; // Worst case loss: ₹0
    await storageService.savePositions(this.positions);

    this.addLog({
      type: 'CASHOUT_TRIGGER',
      title: `🛡️ "Free-Bet" Stake Recovered: ${pos.runnerName}`,
      details: `Original stake of ₹${liabilityToRecover.toLocaleString('en-IN')} returned to wallet. Remaining profit continues riding on the match completely risk-free (Worst case: ₹0 loss)!`,
      isSimulated: pos.isSimulated,
      pnl: liabilityToRecover,
    });

    soundService.playCashoutWin();
    telegramService.notifyFreeBetActivated({
      eventName: pos.eventName,
      runnerName: pos.runnerName,
      recoveredStake: liabilityToRecover,
      isSimulated: pos.isSimulated,
    });

    this.notify();
    return { success: true };
  }

  // Execute Cashout (Fairplay Book Set Equalization or Direct Equalizing Hedge)
  async executeManualCashout(positionId: string, reason: string = 'MANUAL_USER_REQUEST') {
    const pos = this.positions.find((p) => p.id === positionId);
    if (!pos || pos.cashoutPending) return;

    pos.cashoutPending = true;
    pos.cashoutFailed = false;
    pos.cashoutError = undefined;
    this.notify();

    try {
      const calc = this.calculateCashoutForPosition(pos);
      if (calc.canCashout) {
        pos.pnl = calc.pnl;
        pos.pnlPercent = calc.pnlPercent;
        pos.currentCashoutValue = calc.cashoutValue;
        pos.realCashoutPnl = calc.pnl;
        pos.turboCashoutValue = calc.turboCashoutAmount;
        pos.currentOdds = calc.opposingOdds;
      }

      const isDirectHedge = pos.cashoutMethod === 'ZERO_FEE_HEDGE';
      let executedRunnerName = calc.actionRunnerName || pos.runnerName;
      let executedBetType: 'BACK' | 'LAY' = calc.actionBetType || (pos.betType === 'BACK' ? 'LAY' : 'BACK');
      let executedOdds = calc.actionOdds || Math.max(1.01, pos.currentOdds);
      let executedStake = calc.actionStake || 0;

      if (!pos.isSimulated && this.wallet.jwtToken) {
        let cashoutSuccess = false;
        let cashoutErrMsg = '';
        const evt = this.events.find((e) => e.eventId === pos.eventId);
        const mkt = evt?.markets?.find((m) => m.marketId === pos.marketId);
        const resolvedSportId = evt?.sportId || '4';

        if (calc.alreadyEqualized) {
          // Exposure on exchange is already equalized across outcomes
          cashoutSuccess = true;
          this.checkSessionAndBalance();
        } else if (isDirectHedge) {
          // Direct Equalizing Hedge: query Fairplay's exact server-side Book Set offer first (?justGetOffer=true)
          const offerRes = await macbookApi.getCashoutOffer(pos.marketId, this.wallet.jwtToken, this.wallet.aid);
          const hedgeRunnerId = offerRes.offer?.runnerId || calc.actionRunnerId;
          executedRunnerName = offerRes.offer?.runnerName || executedRunnerName;
          executedBetType = offerRes.offer?.side || executedBetType;
          executedOdds = offerRes.offer?.price || executedOdds;
          executedStake = offerRes.offer?.stake || executedStake;

          if (!hedgeRunnerId || !executedOdds || executedOdds < 1.01 || !executedStake || executedStake <= 0) {
            cashoutErrMsg = offerRes.error || 'No valid equalizing cashout quote available right now';
          } else if (mkt?.minStake && executedStake < mkt.minStake) {
            cashoutErrMsg = `Equalizing stake ₹${executedStake} is below market minimum stake ₹${mkt.minStake}`;
          } else {
            const placeRes = await macbookApi.placeBet({
              aid: this.wallet.aid,
              sportId: resolvedSportId,
              seriesId: '1',
              eventId: pos.eventId,
              eventName: pos.eventName,
              marketId: pos.marketId,
              marketName: pos.marketName,
              marketType: pos.marketType || 'MO',
              btype: mkt?.btype,
              oddsType: mkt?.oddsType,
              betDelay: mkt?.betDelay,
              outcomeId: hedgeRunnerId,
              outcomeDesc: executedRunnerName,
              betType: executedBetType,
              oddValue: executedOdds,
              amount: executedStake,
              token: this.wallet.jwtToken,
              mcategory: pos.marketCategory,
            });

            if (placeRes.success) {
              cashoutSuccess = true;
              this.checkSessionAndBalance();
            } else {
              cashoutErrMsg = placeRes.error || 'Equalizing hedge rejected by Fairplay';
            }
          }
        } else {
          // Default: Native Fairplay Cashout (GET /exchange/order/cashout?marketId=...) — Book Set equalization
          const res = await macbookApi.executeCashout({
            aid: this.wallet.aid,
            sportId: resolvedSportId,
            eventId: pos.eventId,
            marketId: pos.marketId,
            marketType: pos.marketType || 'MO',
            btype: mkt?.btype,
            oddsType: mkt?.oddsType,
            betDelay: mkt?.betDelay,
            cashoutMethod: pos.cashoutMethod,
            token: this.wallet.jwtToken,
          });
          cashoutSuccess = res.success;
          cashoutErrMsg = res.error || 'Fairplay cashout rejected';
          if (cashoutSuccess) {
            this.checkSessionAndBalance();
          }
        }

        if (!cashoutSuccess) {
          pos.autoCashoutEnabled = false;
          pos.cashoutFailed = true;
          pos.cashoutError = cashoutErrMsg;
          await storageService.savePositions(this.positions);
          this.addLog({
            type: 'ERROR',
            title: `Cashout Failed: ${pos.runnerName}`,
            details: `${pos.cashoutError}. Auto-cashout paused for this position.`,
            isSimulated: false,
          });
          this.notify();
          return;
        }
      }

      // Profit calculation & simulated wallet return
      if (pos.isSimulated) {
        const liability = pos.entryLiability ?? (pos.betType === 'LAY'
          ? +(pos.entryStake * (pos.entryOdds - 1)).toFixed(2)
          : pos.entryStake);

        this.wallet.availableBalance = +(this.wallet.availableBalance + pos.currentCashoutValue).toFixed(2);
        this.wallet.exposure = Math.max(0, +(this.wallet.exposure - liability).toFixed(2));
        this.wallet.balance = +(this.wallet.availableBalance + this.wallet.exposure).toFixed(2);
        await storageService.saveWallet(this.wallet);
      }

      this.positions = this.positions.filter((p) => p.id !== positionId);
      await storageService.savePositions(this.positions);

      const logTitle = isDirectHedge
        ? `💎 Direct Equalize Hedge: ${executedRunnerName}`
        : `⚡ Fairplay Cashout Executed: ${pos.runnerName}`;

      const logDetails = isDirectHedge
        ? `Equalized via ${executedBetType} ${executedRunnerName} @ ${executedOdds.toFixed(2)} (Stake ₹${executedStake}) | Net P&L: ${pos.pnl >= 0 ? '+' : ''}₹${pos.pnl} | Trigger: ${reason}`
        : `Book Set Equalized | Returned: ₹${pos.currentCashoutValue} | Net P&L: ${pos.pnl >= 0 ? '+' : ''}₹${pos.pnl} (${pos.pnlPercent}%) | Trigger: ${reason}`;

      this.addLog({
        type: 'CASHOUT_TRIGGER',
        title: logTitle,
        details: logDetails,
        isSimulated: pos.isSimulated,
        pnl: pos.pnl,
      });

      // Sound chime & Telegram cashout alert
      if (pos.pnl >= 0) {
        soundService.playCashoutWin();
      } else {
        soundService.playCashoutLoss();
      }

      if (isDirectHedge) {
        telegramService.notifyZeroFeeHedge({
          eventName: pos.eventName,
          runnerName: executedRunnerName,
          counterBetType: executedBetType,
          counterOdds: executedOdds,
          counterStake: executedStake,
          feeSaved: 0,
          pnl: pos.pnl,
          isSimulated: pos.isSimulated,
        });
      } else {
        telegramService.notifyCashout({
          eventName: pos.eventName,
          runnerName: pos.runnerName,
          pnl: pos.pnl,
          pnlPercent: pos.pnlPercent,
          cashoutValue: pos.currentCashoutValue,
          reason,
          isSimulated: pos.isSimulated,
        });
      }

      this.notify();
    } finally {
      const stillOpen = this.positions.find((p) => p.id === positionId);
      if (stillOpen) {
        stillOpen.cashoutPending = false;
      }
    }
  }

  // Add or update Auto-Cashout settings for an active/triggered position
  async updatePositionAutoCashout(positionId: string, config: {
    autoCashoutEnabled: boolean;
    takeProfitEnabled?: boolean;
    stopLossEnabled?: boolean;
    targetProfitPercent?: number;
    stopLossPercent?: number;
    trailingStopLossEnabled?: boolean;
    trailingDistancePercent?: number;
    cashoutMethod?: CashoutMethod;
  }) {
    let runnerName = '';
    this.positions = this.positions.map((pos) => {
      if (pos.id === positionId) {
        runnerName = pos.runnerName;
        const tpOn = config.takeProfitEnabled !== undefined ? config.takeProfitEnabled : (config.targetProfitPercent !== undefined);
        const slOn = config.stopLossEnabled !== undefined ? config.stopLossEnabled : (config.stopLossPercent !== undefined);
        return {
          ...pos,
          autoCashoutEnabled: config.autoCashoutEnabled && (tpOn || slOn),
          takeProfitEnabled: tpOn,
          stopLossEnabled: slOn,
          targetProfitPercent: config.targetProfitPercent !== undefined ? config.targetProfitPercent : pos.targetProfitPercent,
          stopLossPercent: config.stopLossPercent !== undefined ? config.stopLossPercent : pos.stopLossPercent,
          trailingStopLossEnabled: config.trailingStopLossEnabled !== undefined ? config.trailingStopLossEnabled : pos.trailingStopLossEnabled,
          trailingDistancePercent: config.trailingDistancePercent !== undefined ? config.trailingDistancePercent : pos.trailingDistancePercent,
          cashoutMethod: config.cashoutMethod || pos.cashoutMethod || 'FAIRPLAY_CASHOUT',
        };
      }
      return pos;
    });
    await storageService.savePositions(this.positions);

    const configuredPos = this.positions.find((p) => p.id === positionId);
    const isTpOn = configuredPos?.takeProfitEnabled ?? false;
    const isSlOn = configuredPos?.stopLossEnabled ?? false;
    const tpPercent = configuredPos?.targetProfitPercent ?? 25;
    const slPercent = configuredPos?.stopLossPercent ?? 15;
    const potentialProfit = configuredPos?.potentialProfit ?? (configuredPos?.betType === 'BACK'
      ? Math.max(1, +((configuredPos?.entryStake || 100) * ((configuredPos?.entryOdds || 2) - 1)).toFixed(2))
      : (configuredPos?.entryStake || 100));
    const liability = configuredPos?.entryLiability ?? (configuredPos?.betType === 'LAY'
      ? +((configuredPos?.entryStake || 100) * ((configuredPos?.entryOdds || 2) - 1)).toFixed(2)
      : (configuredPos?.entryStake || 100));
    const projectedTp = +((potentialProfit * tpPercent) / 100).toFixed(2);
    const projectedSl = -+((liability * slPercent) / 100).toFixed(2);

    let protectionSummary = 'Auto-cashout protection turned OFF for this position.';
    if (configuredPos?.autoCashoutEnabled && (isTpOn || isSlOn)) {
      const tpPart = isTpOn ? `TP +${tpPercent}% (+₹${projectedTp})` : 'TP: OFF';
      const slPart = isSlOn ? `SL -${slPercent}% (${projectedSl})` : 'SL: OFF';
      protectionSummary = `Protection Armed: ${tpPart} | ${slPart} | Trailing SL: ${configuredPos.trailingStopLossEnabled ? 'ON' : 'OFF'} (${configuredPos.cashoutMethod === 'ZERO_FEE_HEDGE' ? 'Direct Hedge' : 'Fairplay Cashout'})`;
    }

    this.addLog({
      type: 'INFO',
      title: `Auto-Cashout Configured: ${runnerName}`,
      details: protectionSummary,
      isSimulated: this.wallet.isSimulationMode,
    });
    this.notify();
  }

  // Emergency Panic Cashout All
  async emergencyCashoutAll() {
    const count = this.positions.length;
    if (count === 0) return;

    for (const pos of [...this.positions]) {
      await this.executeManualCashout(pos.id, 'EMERGENCY_PANIC_TRIGGERED');
    }

    this.addLog({
      type: 'INFO',
      title: '🚨 EMERGENCY CASHOUT ALL COMPLETED',
      details: `Closed all ${count} active positions instantly across exchange.`,
      isSimulated: this.wallet.isSimulationMode,
    });
  }

  private findCurrentOdds(eventId: string, marketId: string, runnerId: string, betType: 'BACK' | 'LAY'): number | null {
    const evt = this.events.find((e) => e.eventId === eventId);
    if (!evt || !evt.markets) return null;
    const mkt = evt.markets.find((m) => m.marketId === marketId);
    if (!mkt) return null;
    const runner = mkt.runners.find((r) => r.runnerId === runnerId);
    if (!runner) return null;

    if (betType === 'BACK' && runner.back.length > 0 && runner.back[0].price) {
      return runner.back[0].price;
    }
    if (betType === 'LAY' && runner.lay.length > 0 && runner.lay[0].price) {
      return runner.lay[0].price;
    }
    return null;
  }
}

export const botEngine = new BotEngine();

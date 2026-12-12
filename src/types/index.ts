export type MarketType = 'MO' | 'BM' | 'FANCY' | 'PREMIUM';
export type BetType = 'BACK' | 'LAY';
export type ConditionOperator = '>=' | '<=' | 'BETWEEN' | '==';
export type StakeType = 'FIXED' | 'PERCENT_BALANCE' | 'KELLY';
export type MarketCategory = 'MATCH_ODDS' | 'BOOKMAKER' | 'CRICKET_RUNS' | 'FOOTBALL_GOALS';
export type CashoutMethod = 'FAIRPLAY_CASHOUT' | 'ZERO_FEE_HEDGE' | 'SPEED_CASHOUT';

export interface Sport {
  id: string;
  name: string;
  icon: string;
}

export interface RunnerOdds {
  price: number | null;
  size: number | null;
}

export interface Runner {
  runnerId: string;
  runnerName: string;
  back: RunnerOdds[];
  lay: RunnerOdds[];
  status?: string;
  runsLine?: number;        // For Cricket Runs / Fancy: e.g. 48 runs
  fancySide?: 'YES' | 'NO'; // For Cricket Fancy: YES or NO
  rate?: number;            // Rate/odds (e.g. 100 or 90)
}

export interface Market {
  marketId: string;
  marketName: string;
  marketType: MarketType;
  category?: MarketCategory;
  status: string;
  runners: Runner[];
  runsLine?: number;        // For Cricket Runs: current live line e.g. 48
  minStake?: number;
  maxStake?: number;
  btype?: string;           // Fairplay API betting type e.g. 'ODDS', 'LINE'
  mtype?: string;           // Fairplay API market type e.g. 'MATCH_ODDS', 'MATCH_ODDS_SB', 'INNINGS_RUNS'
  oddsType?: string | null; // Fairplay API oddsType e.g. null, 'HAAR_JEET'
  betDelay?: number;        // Fairplay API betDelay in seconds e.g. 0, 3, 5
}

export interface EventScorecardData {
  period?: string;              // e.g. "2nd | 87:51" or "18.4 Ov"
  score?: string;               // e.g. "1 : 1" or "184/4 vs 142/6"
  homeTeam?: string;            // e.g. "SKC"
  awayTeam?: string;            // e.g. "DAL"
  homeScore?: string;           // "1"
  awayScore?: string;           // "1"
  halfTimeScore?: string;       // "HT 1:1"
  homeScorers?: string;         // "45+2' Miller, J."
  awayScorers?: string;         // "19' Johansson"
  cricketSummary?: string;      // "Req: 33 off 8 balls"
  lastSixBalls?: string[];      // ["4", "1", "W", "6", ".", "2"]
  streamUrl?: string;           // Live stream embed URL
  srEventId?: string;           // Sportradar Match ID e.g. "sr:match:71945380"
}

export interface EventData {
  eventId: string;
  eventName: string;
  competitionId?: string;
  competitionName?: string;
  sportId: string;
  openDate: string;
  inPlay: boolean;
  markets?: Market[];
  scorecard?: EventScorecardData;
}

export interface AutoStakeRule {
  id: string;
  name: string;
  enabled: boolean;
  sportId: string;
  eventId: string;
  eventName: string;
  marketId: string;
  marketName: string;
  marketType: MarketType;
  marketCategory?: MarketCategory;
  btype?: string;
  oddsType?: string | null;
  betDelay?: number;
  runnerId: string;
  runnerName: string;
  betType: BetType;
  conditionOperator: ConditionOperator;
  triggerOdds: number;
  triggerOddsMax?: number;
  
  // Cricket Runs Condition Settings
  targetRuns?: number;              // Target runs condition value (e.g. 48)
  runsCondition?: '<=' | '>=' | '=='; // e.g. '<=' when runs value reaches or drops to target
  fancySide?: 'YES' | 'NO';         // YES (Over) or NO (Under)
  currentRuns?: number;             // Live runs line at last evaluation
  
  // Football Goals Condition Settings
  goalsLine?: string;               // e.g. "Over 2.5 Goals"
  
  stakeType: StakeType;
  stakeAmount: number;              // Stake in INR (₹)
  
  // Pro Risk & Execution Guards
  orderTtlEnabled?: boolean;        // Enable / disable auto-cancel TTL guard (default: true)
  orderTtlSeconds?: number;         // Auto-cancel TTL window in seconds (default 6s). Sends /bs/cancel-sap-bet if unmatched
  slippageToleranceEnabled?: boolean; // Enable / disable price drift slippage guard (default: true)
  maxSlippageTicks?: number;        // Maximum allowed price drift in ticks (default 3 ticks). Aborts order if market moves worse
  minAcceptableOdds?: number;       // Explicit minimum acceptable price threshold calculated from slippage ticks

  // Linked Auto-Cashout Settings
  autoCashoutAttached: boolean;
  takeProfitEnabled?: boolean;      // Independent toggle for Take Profit
  stopLossEnabled?: boolean;        // Independent toggle for Stop Loss
  targetProfitPercent?: number;     // e.g. +20%
  stopLossPercent?: number;         // e.g. -15%
  trailingStopLossEnabled?: boolean; // Ratchet stop-loss upwards as profits climb
  trailingDistancePercent?: number;  // Trail distance (default 15%)
  cashoutMethod?: CashoutMethod;
  
  isSimulated: boolean;
  status: 'IDLE' | 'WATCHING' | 'TRIGGERING' | 'TRIGGERED' | 'FAILED' | 'COMPLETED';
  failureReason?: string;           // Exchange error message if bet fails
  triggeredAt?: number;
  placedBetId?: string;
  createdAt: number;
}

export interface ActivePosition {
  id: string;
  betId?: string;
  eventId: string;
  eventName: string;
  marketId: string;
  marketName: string;
  marketType: MarketType;
  marketCategory?: MarketCategory;
  btype?: string;
  oddsType?: string | null;
  betDelay?: number;
  runnerId: string;
  runnerName: string;
  betType: BetType;
  entryOdds: number;
  entryStake: number;
  entryLiability: number;               // For LAY bets: stake * (odds - 1). For BACK: stake
  potentialProfit?: number;             // Target exact actual potential profit (BACK: stake * (odds - 1), LAY: stake)
  profitPercent?: number;               // Progress towards potential profit: (netPnl / potentialProfit) * 100
  lossPercent?: number;                 // Progress towards liability loss: (netPnl / liability) * 100
  currentOdds: number;
  currentCashoutValue: number;          // Total amount returned to balance upon cashout
  realCashoutPnl: number;               // Exact Net PnL displayed on Fairplay Cashout button
  turboCashoutValue?: number;           // Legacy field kept equal to currentCashoutValue
  cashoutOfferRunnerId?: string;        // Server or computed equalizing runnerId
  cashoutOfferRunnerName?: string;      // Server or computed equalizing runnerName
  cashoutOfferSide?: BetType;           // Equalizing side (BACK or LAY)
  cashoutOfferOdds?: number;            // Equalizing odds used for cashout
  cashoutOfferStake?: number;           // Equalizing stake (totalSize) used for cashout
  cashoutOfferUpdatedAt?: number;       // Timestamp of last justGetOffer sync
  pnl: number;
  pnlPercent: number;
  takeProfitEnabled?: boolean;          // Independent toggle for Take Profit
  stopLossEnabled?: boolean;            // Independent toggle for Stop Loss
  targetProfitPercent?: number;
  stopLossPercent?: number;
  autoCashoutEnabled: boolean;
  trailingStopLossEnabled?: boolean;    // Dynamic Trailing Stop-Loss
  trailingDistancePercent?: number;    // Trail step distance (default 15%)
  highestPnlPercentReached?: number;   // Peak PnL % reached during trade lifetime
  dynamicStopLossPercent?: number;     // Current ratcheted stop-loss (e.g. 0% break-even, +15%, etc.)
  isFreeBet?: boolean;                 // Free-Bet mode: initial stake has been recovered into wallet
  freeBetProfitLocked?: number;        // Recovered stake amount returned to balance
  cashoutMethod?: CashoutMethod;
  isSimulated: boolean;
  placedTime: number;
  cashoutPending?: boolean;
  cashoutFailed?: boolean;
  cashoutError?: string;
  isRealExchangeRisk?: boolean;         // True if backed by real exchange exposure from userRisk
  noExchangeBetFound?: boolean;         // True if in live mode but no matched bet was found on exchange
  exchangeStatus?: 'OPEN' | 'MATCHED' | 'UNMATCHED' | 'CANCELLED';
  realPA?: number;                      // Real userRisk on runner A
  realPB?: number;                      // Real userRisk on runner B
}

export interface ExecutionLog {
  id: string;
  timestamp: number;
  type: 'STAKE_TRIGGER' | 'CASHOUT_TRIGGER' | 'ORDER_PLACED' | 'ORDER_CANCELLED' | 'ERROR' | 'INFO';
  title: string;
  details: string;
  isSimulated: boolean;
  pnl?: number;
}

export interface UserWallet {
  aid: string;
  username: string;
  balance: number;
  exposure: number;
  availableBalance: number;
  currency: string;
  jwtToken: string;
  isLoggedIn: boolean;
  isSimulationMode: boolean;
  fairplayProfile?: Record<string, any>;
  sessionExpired?: boolean;
  sessionExpiredReason?: string;
  lastSessionCheck?: number;
}

export interface SavedCredentials {
  username: string;
  password?: string;
  rememberCredentials: boolean;
  savedAt?: number;
}

export interface ApiConfig {
  baseUrlApi: string;
  baseUrlCatalog: string;
  baseUrlReporting: string;
  pollIntervalMs: number;
}

export interface TelegramConfig {
  enabled: boolean;
  botToken: string;
  chatId: string;
  notifyOnBetPlaced: boolean;
  notifyOnCashout: boolean;
  notifyOnSessionExpired: boolean;
  notifyOnError: boolean;
}

export interface SoundConfig {
  enabled: boolean;
  volume: number; // 0 to 1
  soundOnBetPlaced: boolean;
  soundOnCashout: boolean;
  soundOnAlert: boolean;
}

export interface ProRiskGuardsConfig {
  orderTtlEnabled: boolean;          // Global default for auto-cancel TTL
  defaultTtlSeconds: number;         // Default TTL seconds (4s, 6s, 8s, 12s)
  slippageToleranceEnabled: boolean; // Global default for slippage buffer
  defaultSlippageTicks: number;      // Default slippage ticks (1T, 2T, 3T, 5T)
}

export type PollingMode = 'STEALTH_10S' | 'RELAXED_5S' | 'STANDARD_3S' | 'SNIPER_1500MS';

export interface StealthTrafficConfig {
  pollIntervalMs: number;            // Custom interval in ms (e.g. 1500, 3000, 4000, 5000, 10000)
  autoPauseWhenIdle: boolean;        // Stop all background polling when no active rules or positions (0 API calls)
  targetedMarketOnly: boolean;       // Only query watched markets instead of entire sports catalog
  randomIntervalEnabled?: boolean;   // Enable auto-random polling interval (humanized jitter)
  randomIntervalMinMs?: number;      // Minimum random interval in ms (default 3000ms = 3s)
  randomIntervalMaxMs?: number;      // Maximum random interval in ms (default 10000ms = 10s)
}

export interface EngineStatus {
  isRunning: boolean;
  isIdle: boolean;
  pollIntervalMs: number;
  autoPauseWhenIdle: boolean;
  targetedMarketOnly: boolean;
  randomIntervalEnabled?: boolean;
  randomIntervalMinMs?: number;
  randomIntervalMaxMs?: number;
  currentTickIntervalMs?: number;    // The dynamically chosen interval for current/next cycle
  activeWatchingRulesCount: number;
  openPositionsCount: number;
  lastTickTimestamp: number;
}


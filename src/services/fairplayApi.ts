import axios from 'axios';
import { EventData, Market, Runner, MarketType, MarketCategory, RunnerOdds, BetType } from '../types';

const FAIRPLAY_API_BASE = 'https://b89.max247.co/api';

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

export function formatFairplayLoginError(err: any): string {
  if (!err) return 'Login failed. Please check your credentials and try again.';

  if (err.code === 'ECONNABORTED' || String(err.message || '').includes('timeout')) {
    return 'Connection timed out. Unable to reach Fairplay login servers. Please check your internet connection.';
  }

  if (String(err.message || '').includes('Network Error')) {
    return 'Network connection error. Unable to reach Fairplay. Please check your internet connection.';
  }

  const d = err.response?.data;
  let raw = '';
  if (typeof d === 'string') {
    raw = d;
  } else if (d && typeof d === 'object') {
    if (d.error) {
      if (typeof d.error === 'string') raw = d.error;
      else if (d.error.details?.error) raw = String(d.error.details.error);
      else if (d.error.details?.message) raw = String(d.error.details.message);
      else if (d.error.message) raw = String(d.error.message);
      else {
        try { raw = JSON.stringify(d.error); } catch {}
      }
    } else if (d.message) {
      raw = typeof d.message === 'string' ? d.message : JSON.stringify(d.message);
    } else if (d.status?.statusDesc) {
      raw = d.status.statusDesc;
    } else if (d.status?.statusCode) {
      raw = `Error code: ${d.status.statusCode}`;
    }
  }

  if (!raw && err.message) {
    raw = err.message;
  }

  if (!raw) {
    if (err.response?.status === 401) {
      return 'Invalid credentials. Invalid Mobile number or Password.';
    }
    return 'Authentication failed. Please verify your Fairplay credentials.';
  }

  // Format known Fairplay error codes cleanly
  if (raw.includes('AUTH020')) {
    return 'Invalid Mobile number or Password. Kindly verify your login details (AUTH020).';
  }
  if (raw.includes('AUTH014')) {
    return 'Account not found. Please verify your mobile number or sign up on fairplay1.ws (AUTH014).';
  }
  if (raw.includes('AUTH013')) {
    return 'Account is suspended or locked. Please contact Fairplay support (AUTH013).';
  }

  return raw;
}

export function formatFairplayUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  // If user already specified country code like 91_8885671943 or contains underscore
  if (trimmed.includes('_')) return trimmed;

  const cleanDigits = trimmed.replace(/\D/g, '');
  // 10 digits -> Indian mobile number
  if (cleanDigits.length === 10) {
    return `91_${cleanDigits}`;
  }
  // 12 digits starting with 91 -> Indian mobile number with country code
  if (cleanDigits.length === 12 && cleanDigits.startsWith('91')) {
    return `91_${cleanDigits.slice(2)}`;
  }
  // Started with +
  if (trimmed.startsWith('+')) {
    if (cleanDigits.startsWith('91') && cleanDigits.length === 12) {
      return `91_${cleanDigits.slice(2)}`;
    }
    return cleanDigits;
  }
  return trimmed;
}

export function safeBase64Decode(str: string): string {
  try {
    if (typeof atob === 'function') {
      return decodeURIComponent(
        atob(str)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
    }
  } catch {
    try {
      if (typeof atob === 'function') return atob(str);
    } catch {}
  }

  // Pure JavaScript Base64 decoding fallback for environments without atob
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
    try {
      return decodeURIComponent(
        output
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
    } catch {
      return output;
    }
  } catch {
    return str;
  }
}

export function decodeJwtPayload(token: string): any {
  try {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const parts = token.split('.');
    if (parts.length < 2) return null;
    let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) {
      b64 += '=';
    }
    const decodedStr = safeBase64Decode(b64);
    if (!decodedStr) return null;
    return JSON.parse(decodedStr);
  } catch {
    return null;
  }
}

export function parseFairplayBalance(data: any): { bal: number; exp: number; found: boolean } {
  if (!data || typeof data !== 'object') return { bal: 0, exp: 0, found: false };

  // If response wraps in result, unwrap it
  const payload = data.result || data.data || data;
  if (!payload || typeof payload !== 'object') return { bal: 0, exp: 0, found: false };

  let bal: number | undefined = undefined;
  let exp = 0;

  // 1. Fairplay bWallet / sWallet structures (primary on Max247/Fairplay)
  if (payload.useBWallet && payload.bWallet) {
    if (payload.bWallet.availBalance != null) bal = Number(payload.bWallet.availBalance);
    else if (payload.bWallet.balance != null) bal = Number(payload.bWallet.balance);
    if (payload.bWallet.deductedExposure != null) exp = Math.abs(Number(payload.bWallet.deductedExposure));
  } else if (payload.useSWallet && payload.sWallet) {
    if (payload.sWallet.availBalance != null) bal = Number(payload.sWallet.availBalance);
    else if (payload.sWallet.balance != null) bal = Number(payload.sWallet.balance);
    if (payload.sWallet.deductedExposure != null) exp = Math.abs(Number(payload.sWallet.deductedExposure));
  }

  // 2. Direct wallet properties
  if (bal === undefined) {
    if (payload.availBalance != null) {
      bal = Number(payload.availBalance);
    } else if (payload.balanceWithoutBonus != null) {
      bal = Number(payload.balanceWithoutBonus);
    } else if (payload.balance != null) {
      bal = Number(payload.balance);
    } else if (payload.mainBalance != null) {
      bal = Number(payload.mainBalance);
    } else if (payload.amount != null) {
      bal = Number(payload.amount);
    } else if (payload.cashableAmount != null) {
      bal = Number(payload.cashableAmount);
    } else if (payload.bWallet?.availBalance != null) {
      bal = Number(payload.bWallet.availBalance);
    } else if (payload.bWallet?.balance != null) {
      bal = Number(payload.bWallet.balance);
    } else if (payload.sWallet?.availBalance != null) {
      bal = Number(payload.sWallet.availBalance);
    } else if (payload.sWallet?.balance != null) {
      bal = Number(payload.sWallet.balance);
    }
  }

  // Exposure
  if (exp === 0) {
    if (payload.exposure != null) exp = Math.abs(Number(payload.exposure));
    else if (payload.totalExposure != null) exp = Math.abs(Number(payload.totalExposure));
    else if (payload.deductedExposure != null) exp = Math.abs(Number(payload.deductedExposure));
    else if (payload.bWallet?.deductedExposure != null) exp = Math.abs(Number(payload.bWallet.deductedExposure));
    else if (payload.sWallet?.deductedExposure != null) exp = Math.abs(Number(payload.sWallet.deductedExposure));
  }

  return {
    bal: bal !== undefined && !isNaN(bal) ? bal : 0,
    exp: !isNaN(exp) ? exp : 0,
    found: bal !== undefined && !isNaN(bal),
  };
}

function generateVisitorId(): string {
  let s = '';
  const hex = '0123456789abcdef';
  for (let i = 0; i < 32; i++) {
    s += hex[Math.floor(Math.random() * 16)];
  }
  return s;
}

// Global Axios Response Interceptor for Fairplay session expiry detection
axios.interceptors.response.use(
  (response) => {
    const url = response.config?.url || '';
    // Never trigger session invalidation for login calls or public/market polling calls!
    if (
      url.includes('/auth/login') ||
      url.includes('/auth/b2b/login') ||
      url.includes('inPlayAndPopularEvents') ||
      url.includes('/public/') ||
      url.includes('sma-event')
    ) {
      return response;
    }

    if (response.data && typeof response.data === 'object') {
      const msg = String(response.data.message || response.data.error || '').toLowerCase();
      if (
        response.status === 401 ||
        response.data.code === 401 ||
        response.data.status === 401 ||
        msg.includes('token expired') ||
        msg.includes('session expired') ||
        msg.includes('logged in another') ||
        msg.includes('concurrent login')
      ) {
        notifySessionExpired('Fairplay session invalidated (account opened in another browser or session expired)');
      }
    }
    return response;
  },
  (error) => {
    const url = error.config?.url || '';
    // Critical: NEVER notify session expired for login attempts or market polls!
    if (
      url.includes('/auth/login') ||
      url.includes('/auth/b2b/login') ||
      url.includes('inPlayAndPopularEvents') ||
      url.includes('/public/') ||
      url.includes('sma-event')
    ) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const msg = String(error.response?.data?.message || error.response?.data?.error || error.message || '').toLowerCase();
    if (
      status === 401 ||
      msg.includes('token expired') ||
      msg.includes('session expired') ||
      msg.includes('logged in another') ||
      msg.includes('concurrent login')
    ) {
      notifySessionExpired('Fairplay session invalidated (account opened in another browser or session expired)');
    }
    return Promise.reject(error);
  }
);

export function cleanJwtToken(token?: string): string {
  if (!token) return '';
  let cleanToken = String(token).trim();
  if (cleanToken.startsWith('"') && cleanToken.endsWith('"')) {
    try {
      cleanToken = JSON.parse(cleanToken);
    } catch {}
  }
  if (cleanToken.startsWith('Bearer ')) {
    cleanToken = cleanToken.slice(7).trim();
  }
  return cleanToken;
}

export function isValidFairplayJwt(token?: string): boolean {
  const clean = cleanJwtToken(token);
  if (!clean || clean.startsWith('FAIRPLAY_DEMO_')) return false;
  if (clean.split('.').length !== 3) return false;
  const decoded = decodeJwtPayload(clean);
  if (!decoded || typeof decoded !== 'object') return false;
  if (typeof decoded.exp === 'number' && decoded.exp <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  return true;
}

export function buildFairplayUserProfileDetails(
  loginResult?: any,
  token?: string,
  aid?: string,
  username?: string
): Record<string, any> {
  const result = loginResult && typeof loginResult === 'object' ? loginResult : {};
  const existingProfile =
    result.userProfile && typeof result.userProfile === 'object' ? result.userProfile : result;
  const memberCode = resolveFairplayMemberCode(token, aid) || existingProfile.memberCode || '';
  const clean = cleanJwtToken(token);
  const decoded = clean ? decodeJwtPayload(clean) : null;
  const loginName = existingProfile.loginName || decoded?.loginName || memberCode || '';
  let fallbackUserName = existingProfile.userName || username || loginName || '';
  if (fallbackUserName.includes('.')) fallbackUserName = fallbackUserName.split('.').pop() || fallbackUserName;
  if (fallbackUserName.startsWith('91_')) fallbackUserName = fallbackUserName.slice(3);

  return {
    ...existingProfile,
    ...(memberCode ? { memberCode } : {}),
    ...(loginName ? { loginName } : {}),
    ...(fallbackUserName ? { userName: fallbackUserName } : {}),
    mobile_verified: existingProfile.mobile_verified ?? true,
    ...(result.minWithdraw !== undefined ? { minWithdraw: result.minWithdraw } : {}),
    ...(result.wa !== undefined ? { wa: result.wa } : {}),
    ...(result.branchId !== undefined ? { branchId: result.branchId } : {}),
    ...(result.branchName !== undefined ? { branchName: result.branchName } : {}),
    ...(result.isBranchUser !== undefined ? { isBranchUser: result.isBranchUser } : {}),
    ...(result.lastLoginTime !== undefined ? { lastLoginTime: result.lastLoginTime } : {}),
    ...(result.isGAEnabled !== undefined ? { isGAEnabled: result.isGAEnabled } : {}),
    ...(result.settings?.oneClickSettings !== undefined
      ? { oneClickSettings: result.settings.oneClickSettings }
      : {}),
    ...(result.rulesApproved !== undefined ? { rulesApproved: result.rulesApproved } : {}),
  };
}

export function resolveFairplayMemberCode(token?: string, aid?: string): string {
  const cleanToken = cleanJwtToken(token);
  const decoded = cleanToken ? decodeJwtPayload(cleanToken) : null;
  if (decoded) {
    if (decoded.memberCode) return String(decoded.memberCode).trim();
    if (decoded.loginName) return String(decoded.loginName).trim();
  }

  const rawAid = (aid || '').trim();
  if (rawAid) {
    if (rawAid.includes('.') || rawAid.startsWith('b89.')) {
      return rawAid;
    }
    const digits = rawAid.replace(/\D/g, '');
    if (digits.length === 10) {
      return `b89.91_${digits}`;
    }
    if (digits.length === 12 && digits.startsWith('91')) {
      return `b89.91_${digits.slice(2)}`;
    }
    return rawAid;
  }

  return '';
}

function getStandardHeaders(token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Origin': 'https://fairplay1.ws',
    'Referer': 'https://fairplay1.ws/',
    'x-app-version': '4.0.19.2',
    'x-client': 'mobile',
  };
  const cleanToken = cleanJwtToken(token);
  if (cleanToken) {
    headers['Authorization'] = cleanToken;
  }
  return headers;
}

function getOrderHeaders(token?: string, aid?: string): Record<string, string> {
  const memberCode = resolveFairplayMemberCode(token, aid);
  return {
    ...getStandardHeaders(token),
    ...(memberCode ? { 'x-user-id': memberCode } : {}),
    'x-client-id': '451012928.1605029998',
    'x-client-info': 'e883e9a15db99de2fdd0579c576a0693',
    'x-log-timing': 'true',
    'x-xid': '6b76ff17-70d2-b5fe-2373-08f62ee312af',
  };
}

function resolveSelectionId(outcomeId: string, isRuns: boolean): number | string {
  const raw = String(outcomeId ?? '').trim();
  if (/^\d+$/.test(raw)) {
    return Number(raw);
  }
  if (isRuns) {
    if (raw.endsWith('_no') || raw.endsWith('_yes')) {
      const prefix = raw.slice(0, raw.lastIndexOf('_'));
      if (/^\d+$/.test(prefix)) return Number(prefix);
    }
    if (raw.startsWith('fancy_') || raw.endsWith('_runner')) {
      return 1;
    }
  }
  return raw;
}

export function extractFairplayOrderError(data: any, fallbackError?: any): string {
  const pickStatusMsg = (statusArr: any): string | null => {
    if (!Array.isArray(statusArr) || statusArr.length === 0) return null;
    const first = statusArr[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object') {
      if (typeof first.description === 'string' && first.description.trim()) return first.description.trim();
      if (typeof first.message === 'string' && first.message.trim()) return first.message.trim();
    }
    return null;
  };

  if (typeof data === 'string' && data.trim()) {
    return data.trim();
  }

  if (data && typeof data === 'object') {
    const nestedDesc =
      data?.error?.details?.error?.[0]?.[0]?.description ||
      data?.error?.[0]?.[0]?.description ||
      data?.details?.error?.[0]?.[0]?.description;
    if (typeof nestedDesc === 'string' && nestedDesc.trim()) {
      return nestedDesc.trim();
    }

    const statusMsg =
      pickStatusMsg(data?.error?.message?.status) ||
      pickStatusMsg(data?.message?.status);
    if (statusMsg) {
      return statusMsg;
    }

    const directCandidates = [
      data?.error?.errorMessage,
      data?.error?.details?.message,
      data?.error?.details?.error,
      data?.error?.message,
      typeof data?.error === 'string' ? data.error : undefined,
      typeof data?.message === 'string' ? data.message : undefined,
      data?.errorMessage,
    ];
    for (const cand of directCandidates) {
      if (typeof cand === 'string' && cand.trim()) {
        return cand.trim();
      }
    }

    const errCode = data?.error?.errorCode || data?.error?.code;
    const statusCode = data?.status?.statusCode;
    const statusDesc = data?.status?.statusDesc;
    if (typeof statusDesc === 'string' && statusDesc.trim() && statusDesc.trim().toLowerCase() !== 'fail') {
      return statusCode ? `${statusDesc.trim()} (${statusCode})` : statusDesc.trim();
    }
    if (typeof errCode === 'string' && errCode.trim()) {
      return `Fairplay order error (${errCode.trim()})`;
    }
    if (typeof statusCode === 'string' && statusCode.trim() && statusCode !== '0') {
      return `Fairplay rejected order (${statusCode.trim()})`;
    }
  }

  if (fallbackError) {
    if (fallbackError.response) {
      const httpStatus = fallbackError.response.status;
      return httpStatus
        ? `Fairplay order service rejected request (HTTP ${httpStatus})`
        : fallbackError.message || 'Fairplay order service rejected request';
    }
    if (fallbackError.code === 'ECONNABORTED' || String(fallbackError.message || '').toLowerCase().includes('timeout')) {
      return 'Connection timed out reaching Fairplay order service';
    }
    if (String(fallbackError.message || '').includes('Network Error')) {
      return 'Network error connecting to Fairplay order service';
    }
    if (typeof fallbackError.message === 'string' && fallbackError.message.trim()) {
      return fallbackError.message.trim();
    }
  }

  return 'Failed to connect to Fairplay order service';
}

export function isFairplayCashoutHttpSuccess(status: number, data: any): boolean {
  if (status < 200 || status >= 300) return false;
  if (data === undefined || data === null) return false;
  if (typeof data === 'string') {
    const trimmed = data.trim().toLowerCase();
    return Boolean(trimmed) && !trimmed.includes('error') && !trimmed.includes('fail');
  }
  if (typeof data !== 'object') return false;
  if (data.success === false || data.data?.success === false) return false;
  if (data.error || data.details?.error) return false;
  const statusCode = data?.status?.statusCode;
  if (
    statusCode !== undefined &&
    statusCode !== null &&
    String(statusCode).trim() !== '' &&
    String(statusCode).trim() !== '0' &&
    String(statusCode).trim() !== '200'
  ) {
    return false;
  }
  const statusDesc = data?.status?.statusDesc;
  if (typeof statusDesc === 'string' && statusDesc.toLowerCase().includes('fail')) {
    return false;
  }
  if (Array.isArray(data?.message?.status) && data.message.status.length > 0) {
    return false;
  }
  return true;
}

export interface FairplayCashoutOffer {
  runnerId: string;
  runnerName: string;
  side: BetType;
  price: number;
  stake: number;
}

export function parseFairplayCashoutOffer(data: any): FairplayCashoutOffer | null {
  const resObj = data?.result ?? data?.data?.result ?? data?.data;
  if (!resObj || typeof resObj !== 'object' || Array.isArray(resObj)) return null;
  const price = Number(resObj.price ?? 0);
  const stake = Number(resObj.totalSize ?? resObj.stake ?? 0);
  const side: BetType = Number(resObj.side) === 1 ? 'LAY' : 'BACK';
  const runnerId = String(resObj.runnerId ?? resObj.selectionId ?? '').trim();
  const runnerName = String(resObj.runnerName ?? resObj.runner ?? '').trim();
  if (!runnerId || !isFinite(price) || price < 1.01 || !isFinite(stake) || stake <= 0) {
    return null;
  }
  return {
    runnerId,
    runnerName: runnerName || 'Selection',
    side,
    price,
    stake: +stake.toFixed(2),
  };
}

export const fairplayApi = {
  // 1. Authentication with Username & Password (handles phone numbers, country codes, and User IDs)
  async login(rawUsername: string, password: string): Promise<{
    success: boolean;
    data?: any;
    token?: string;
    memberCode?: string;
    username?: string;
    balance?: number;
    userProfileDetails?: Record<string, any>;
    error?: string;
  }> {
    const trimmed = rawUsername.trim();
    const formatted = formatFairplayUsername(trimmed);

    // Candidates to attempt: formatted (91_xxxxxxxxxx) first, fallback to raw input if needed
    const attempts = formatted !== trimmed ? [formatted, trimmed] : [trimmed];
    let lastError = 'Login failed';

    for (const userCandidate of attempts) {
      try {
        const payload = {
          username: userCandidate,
          password: password.trim(),
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          fbc: '',
          fbp: '',
          visitorId: generateVisitorId(),
          c: '',
        };

        let response: any;
        try {
          response = await axios.post(`${FAIRPLAY_API_BASE}/auth/b2b/login`, payload, {
            headers: getStandardHeaders(),
            timeout: 12000,
          });
        } catch (b2bErr: any) {
          if (b2bErr.response?.status === 404) {
            response = await axios.post(`${FAIRPLAY_API_BASE}/auth/login`, payload, {
              headers: getStandardHeaders(),
              timeout: 12000,
            });
          } else {
            throw b2bErr;
          }
        }

        const resData = response.data;
        const rawToken =
          response.headers?.['authorization'] ||
          response.headers?.['Authorization'] ||
          resData?.data?.token ||
          resData?.result?.token ||
          resData?.token;
        const token = cleanJwtToken(rawToken);

        if ((resData?.success || token) && token) {
          let memberCode =
            resData?.result?.memberCode ||
            resData?.data?.memberCode ||
            resData?.result?.userProfile?.memberCode ||
            resData?.memberCode;

          let cleanUsername = rawUsername.trim();
          let balance = 0;

          // Parse balance from login response body if present
          const parsedLogin = parseFairplayBalance(resData);
          if (parsedLogin.found) {
            balance = parsedLogin.bal;
          }

          // Decode JWT payload safely
          const decoded = decodeJwtPayload(token);
          if (decoded) {
            if (!memberCode) {
              memberCode = decoded.memberCode || decoded.loginName || decoded.sub;
            }
            if (decoded.balance != null && !balance) {
              balance = Number(decoded.balance);
            }
            if (decoded.loginName && typeof decoded.loginName === 'string') {
              let ln = decoded.loginName;
              if (ln.startsWith('b') && ln.includes('.')) ln = ln.slice(ln.indexOf('.') + 1);
              if (ln.startsWith('91_')) ln = ln.slice(3);
              if (ln) cleanUsername = ln;
            }
          }

          const finalMemberCode = memberCode || userCandidate;
          const userProfileDetails = buildFairplayUserProfileDetails(
            resData?.result,
            token,
            finalMemberCode,
            cleanUsername
          );

          return {
            success: true,
            token,
            memberCode: finalMemberCode,
            username: cleanUsername,
            balance,
            userProfileDetails,
            data: resData,
          };
        }

        const errorMsg = formatFairplayLoginError({ response });
        lastError = errorMsg;

        // If error is AUTH014 (user not found with prefix), try next attempt
        if (String(errorMsg).includes('AUTH014') && attempts.indexOf(userCandidate) < attempts.length - 1) {
          continue;
        }

        return {
          success: false,
          error: errorMsg,
        };
      } catch (err: any) {
        const errorMsg = formatFairplayLoginError(err);
        lastError = errorMsg;

        // If error is AUTH014 (user not found with prefix), try next attempt
        if (String(errorMsg).includes('AUTH014') && attempts.indexOf(userCandidate) < attempts.length - 1) {
          continue;
        }

        return {
          success: false,
          error: errorMsg,
        };
      }
    }

    return {
      success: false,
      error: lastError,
    };
  },

  // 2. Demo / Guest Login for Fairplay AutoTrader
  async loginDemo(): Promise<{
    success: boolean;
    token?: string;
    aid?: string;
    username?: string;
    balance?: number;
    error?: string;
  }> {
    try {
      const demoToken = 'FAIRPLAY_DEMO_TOKEN_' + Math.random().toString(36).substring(2, 10);
      return {
        success: true,
        token: demoToken,
        aid: 'DEMO_USER_01',
        username: 'DEMO TRADER',
        balance: 100000,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Demo login failed',
      };
    }
  },

  // 3. Get Wallet Balance & Exposure
  async getBalance(aid: string, token: string): Promise<{
    success: boolean;
    balance: number;
    exposure: number;
    availableBalance: number;
    error?: string;
  }> {
    try {
      if (token && token.startsWith('FAIRPLAY_DEMO_')) {
        return {
          success: true,
          balance: 100000,
          exposure: 0,
          availableBalance: 100000,
        };
      }

      let cleanToken = (token || '').trim();
      if (cleanToken.startsWith('"') && cleanToken.endsWith('"')) {
        try { cleanToken = JSON.parse(cleanToken); } catch {}
      }
      if (cleanToken.startsWith('Bearer ')) {
        cleanToken = cleanToken.slice(7).trim();
      }

      const headers = getStandardHeaders(cleanToken);
      let bal = 0;
      let exp = 0;
      let balanceFetched = false;

      // Extract real member code from JWT if available
      let realMemberCode = (aid || '').trim();
      const decoded = decodeJwtPayload(cleanToken);
      if (decoded) {
        if (decoded.memberCode) realMemberCode = String(decoded.memberCode);
        else if (decoded.loginName && (!realMemberCode || !realMemberCode.startsWith('b89.'))) {
          realMemberCode = String(decoded.loginName);
        }
        if (decoded.balance != null && !bal) {
          bal = Number(decoded.balance);
          balanceFetched = true;
        }
      }

      // Build member code candidates:
      // Max247 member codes are prefixed with "b89." and Indian mobile is "b89.91_xxxxxxxxxx"
      const candidates: string[] = [];
      const digits = (realMemberCode || aid || '').replace(/\D/g, '');
      if (digits.length === 10) {
        candidates.push(`b89.91_${digits}`);
        candidates.push(`91_${digits}`);
        candidates.push(`b89.${digits}`);
        candidates.push(digits);
      } else if (digits.length === 12 && digits.startsWith('91')) {
        candidates.push(`b89.91_${digits.slice(2)}`);
        candidates.push(`91_${digits.slice(2)}`);
        candidates.push(`b89.${digits}`);
        candidates.push(digits.slice(2));
      }

      if (realMemberCode && !candidates.includes(realMemberCode)) {
        candidates.push(realMemberCode);
      }
      if (aid && !candidates.includes(aid)) {
        candidates.push(aid);
      }

      // Attempt balance endpoint with candidate member codes
      for (const mCode of candidates) {
        if (!mCode) continue;
        try {
          const balUrl = `${FAIRPLAY_API_BASE}/account/${encodeURIComponent(mCode)}/balance`;
          const balRes = await axios.get(balUrl, { headers, timeout: 8000 });
          const parsed = parseFairplayBalance(balRes.data);
          if (parsed.found) {
            bal = parsed.bal;
            if (parsed.exp > 0) exp = parsed.exp;
            balanceFetched = true;
            break;
          }
        } catch {}
      }

      // Exposure check
      if (exp === 0) {
        for (const mCode of candidates) {
          if (!mCode) continue;
          try {
            const expRes = await axios.get(
              `${FAIRPLAY_API_BASE}/exposure/pnl/${encodeURIComponent(mCode)}/event`,
              { headers, timeout: 8000 }
            );
            const expData = expRes.data?.result || expRes.data?.data || expRes.data;
            if (Array.isArray(expData)) {
              exp = expData.reduce(
                (sum: number, item: any) => sum + Math.abs(Number(item.exposure || item.liability || 0)),
                0
              );
              break;
            } else if (typeof expData === 'number') {
              exp = Math.abs(expData);
              break;
            } else if (expData?.totalExposure !== undefined) {
              exp = Math.abs(Number(expData.totalExposure));
              break;
            }
          } catch {}
        }
      }

      const avail = Math.max(0, bal - exp);
      return {
        success: balanceFetched,
        balance: bal,
        exposure: exp,
        availableBalance: avail,
      };
    } catch (err: any) {
      return {
        success: false,
        balance: 0,
        exposure: 0,
        availableBalance: 0,
        error: err.message,
      };
    }
  },

  // 4. Get Live In-Play & Popular Events
  async getLiveEvents(sportId?: string, token?: string): Promise<EventData[]> {
    try {
      let cleanToken = (token || '').trim();
      if (cleanToken.startsWith('"') && cleanToken.endsWith('"')) {
        try { cleanToken = JSON.parse(cleanToken); } catch {}
      }
      if (cleanToken.startsWith('Bearer ')) {
        cleanToken = cleanToken.slice(7).trim();
      }

      let response: any;
      if (cleanToken && !cleanToken.startsWith('FAIRPLAY_DEMO_')) {
        try {
          response = await axios.get(`${FAIRPLAY_API_BASE}/exchange/odds/inPlayAndPopularEvents`, {
            headers: getStandardHeaders(cleanToken),
            timeout: 8000,
          });
        } catch {
          // If authorized endpoint fails or token expired, fall back to public
          response = await axios.get(`${FAIRPLAY_API_BASE}/public/exchange/odds/inPlayAndPopularEvents`, {
            headers: getStandardHeaders(),
            timeout: 8000,
          });
        }
      } else {
        response = await axios.get(`${FAIRPLAY_API_BASE}/public/exchange/odds/inPlayAndPopularEvents`, {
          headers: getStandardHeaders(),
          timeout: 8000,
        });
      }

      const inPlay = response.data?.result?.inPlayEvents || [];
      const popular = response.data?.result?.popularEvents || [];
      const allEvents = [...inPlay, ...popular];

      const mapped: EventData[] = [];
      const seenIds = new Set<string>();

      for (const item of allEvents) {
        const ev = item.event;
        if (!ev || !ev.id || seenIds.has(String(ev.id))) continue;
        seenIds.add(String(ev.id));

        const eTypeId = String(item.eventTypeId || '4');

        // Filter out non-sports (Live casino, RNG Mega Ball, lobbies, etc.)
        if (['77777', '1444008', '1444007', '1444006', '1444005', '1444012'].includes(eTypeId)) {
          continue;
        }

        // Apply sport filter (e.g. '4' for Cricket, '1' for Soccer, '2' for Tennis)
        if (sportId && sportId !== 'ALL' && eTypeId !== sportId) {
          continue;
        }

        const mkt = item.market || {};
        const runnersList: Runner[] = [];

        // 1. Check consolidatedRunner (Standard Fairplay format)
        if (mkt.consolidatedRunner) {
          const runnerMap = new Map<string, Runner>();
          if (Array.isArray(mkt.consolidatedRunner.back)) {
            mkt.consolidatedRunner.back.forEach((b: any, idx: number) => {
              if (!b || !b.runner) return;
              const rId = String(b.runner.id || idx);
              const rName = b.runner.name || ('Runner ' + (idx + 1));
              if (!runnerMap.has(rId)) {
                runnerMap.set(rId, { runnerId: rId, runnerName: rName, back: [], lay: [], status: 'ACTIVE' });
              }
              if (b.price && b.price > 0) {
                runnerMap.get(rId)!.back.push({ price: Number(b.price), size: Number(b.size || 0) });
              }
            });
          }
          if (Array.isArray(mkt.consolidatedRunner.lay)) {
            mkt.consolidatedRunner.lay.forEach((l: any, idx: number) => {
              if (!l || !l.runner) return;
              const rId = String(l.runner.id || idx);
              const rName = l.runner.name || ('Runner ' + (idx + 1));
              if (!runnerMap.has(rId)) {
                runnerMap.set(rId, { runnerId: rId, runnerName: rName, back: [], lay: [], status: 'ACTIVE' });
              }
              if (l.price && l.price > 0) {
                runnerMap.get(rId)!.lay.push({ price: Number(l.price), size: Number(l.size || 0) });
              }
            });
          }
          runnersList.push(...runnerMap.values());
        } else if (Array.isArray(mkt.runners)) {
          for (const r of mkt.runners) {
            const backs: RunnerOdds[] = Array.isArray(r.back)
              ? r.back.filter((b: any) => b && b.price > 0).map((b: any) => ({ price: Number(b.price), size: Number(b.size || 0) }))
              : [];
            const lays: RunnerOdds[] = Array.isArray(r.lay)
              ? r.lay.filter((l: any) => l && l.price > 0).map((l: any) => ({ price: Number(l.price), size: Number(l.size || 0) }))
              : [];

            runnersList.push({
              runnerId: String(r.id || r.selectionId || Math.random()),
              runnerName: r.name || r.runnerName || 'Runner',
              back: backs,
              lay: lays,
              status: r.status || 'ACTIVE',
            });
          }
        }

        const marketsList: Market[] = [];
        if (mkt.id) {
          const isBmMkt =
            (mkt.mtype?.toUpperCase() === 'MATCH_ODDS_SB' &&
              (String(mkt.id).endsWith('_SB') || mkt.name?.toUpperCase().includes('BOOKMAKER'))) ||
            mkt.btype === 'BOOKMAKER';
          marketsList.push({
            marketId: String(mkt.id),
            marketName: mkt.name || 'Match Odds',
            marketType: isBmMkt ? 'BM' : 'MO',
            category: isBmMkt ? 'BOOKMAKER' : 'MATCH_ODDS',
            status: mkt.status || 'OPEN',
            runners: runnersList,
            btype: mkt.btype || 'ODDS',
            mtype: mkt.mtype || (isBmMkt ? 'MATCH_ODDS_SB' : 'MATCH_ODDS'),
            oddsType: mkt.oddsType !== undefined ? mkt.oddsType : null,
            betDelay: typeof mkt.betDelay === 'number' ? mkt.betDelay : 0,
            minStake: typeof mkt.minStake === 'number' ? mkt.minStake : undefined,
            maxStake: typeof mkt.maxStake === 'number' ? mkt.maxStake : undefined,
          });
        }

        mapped.push({
          eventId: String(ev.id),
          eventName: ev.name || ev.altName || 'Match',
          sportId: eTypeId,
          competitionId: String(item.competition?.id || ''),
          competitionName: item.competition?.name || '',
          openDate: ev.openDate || new Date().toISOString(),
          inPlay: !!(item.isInPlay ?? mkt.inPlay ?? true),
          markets: marketsList,
        });
      }

      return mapped;
    } catch (err: any) {
      console.warn('Failed to fetch Fairplay live events:', err.message);
      return [];
    }
  },

  // 5. Get All Markets for an Event
  async getEventMarkets(eventId: string, sportId: string = '4', token?: string): Promise<Market[]> {
    try {
      const endpoint = `${FAIRPLAY_API_BASE}/public/exchange/odds/sma-event/events/${sportId}/${eventId}`;
      const response = await axios.get(endpoint, {
        headers: getStandardHeaders(token),
        timeout: 10000,
      });

      const marketsData = response.data?.result || [];
      if (!Array.isArray(marketsData) || marketsData.length === 0) {
        return eventId.startsWith('sim_') ? getSimulatedMarkets(eventId) : [];
      }

      const result: Market[] = [];

      const extractLineLabel = (rawName: string, mIdStr: string, runnersList: any[]): string | undefined => {
        const idMatch = mIdStr.match(/(?:^|[.~])total=([0-9]+(?:\.[0-9]+)?)/i);
        if (idMatch?.[1]) return idMatch[1];
        for (const rr of runnersList || []) {
          const rName = String(rr?.name || '');
          const rMatch = rName.match(/\b(?:over|under)\s+([0-9]+(?:\.[0-9]+)?)\b/i);
          if (rMatch?.[1]) return rMatch[1];
        }
        const nameMatch = rawName.match(/\b([0-9]+\.[5])\b/);
        return nameMatch?.[1];
      };

      const isNonGoalProp = (nameLower: string): boolean =>
        nameLower.includes('corner') ||
        nameLower.includes('card') ||
        nameLower.includes('booking') ||
        nameLower.includes('offside') ||
        nameLower.includes('foul') ||
        nameLower.includes('throw') ||
        nameLower.includes('kick');

      for (const m of marketsData) {
        if (!m || !m.id) continue;

        const mIdStr = String(m.id);
        const rawName = String(m.name || '');
        const nameLower = rawName.toLowerCase();

        const isBm =
          (m.mtype?.toUpperCase() === 'MATCH_ODDS_SB' &&
            (mIdStr.endsWith('_SB') || rawName.toUpperCase().includes('BOOKMAKER'))) ||
          m.btype === 'BOOKMAKER';
        const isRuns =
          m.btype === 'LINE' ||
          m.btype === 'FANCY' ||
          m.mtype === 'INNINGS_RUNS' ||
          mIdStr.endsWith('.FY');
        const isGoals =
          String(sportId) === '1' &&
          !isRuns &&
          !isNonGoalProp(nameLower) &&
          (nameLower.includes('goal') ||
            nameLower.includes('total') ||
            nameLower.includes('over/under') ||
            nameLower.includes('both teams to score') ||
            mIdStr.includes('.18.total=') ||
            mIdStr.includes('.68.total=') ||
            mIdStr.includes('.90.total='));

        const category: MarketCategory = isRuns
          ? 'CRICKET_RUNS'
          : isGoals
          ? 'FOOTBALL_GOALS'
          : isBm
          ? 'BOOKMAKER'
          : 'MATCH_ODDS';

        const marketType: MarketType = isRuns ? 'FANCY' : isBm ? 'BM' : 'MO';
        let marketRunsLine: number | undefined = undefined;

        let marketDisplayName = rawName || (isBm ? 'Bookmaker' : 'Match Odds');
        if (!isRuns && nameLower.includes('total')) {
          const lineLabel = extractLineLabel(rawName, mIdStr, Array.isArray(m.runners) ? m.runners : []);
          if (lineLabel && !rawName.includes(lineLabel)) {
            if (nameLower === 'total') {
              marketDisplayName = `Total Goals (O/U ${lineLabel})`;
            } else {
              marketDisplayName = `${rawName} (O/U ${lineLabel})`;
            }
          }
        }

        const runners: Runner[] = [];
        if (m.consolidatedRunner) {
          const runnerMap = new Map<string, Runner>();
          if (Array.isArray(m.consolidatedRunner.back)) {
            m.consolidatedRunner.back.forEach((b: any, idx: number) => {
              if (!b || !b.runner) return;
              const rId = String(b.runner.id ?? idx);
              const rName = b.runner.name || ('Runner ' + (idx + 1));
              if (!runnerMap.has(rId)) {
                runnerMap.set(rId, { runnerId: rId, runnerName: rName, back: [], lay: [], status: 'ACTIVE' });
              }
              if (b.price && b.price > 0) {
                runnerMap.get(rId)!.back.push({ price: Number(b.price), size: Number(b.size || 0) });
              }
              if (marketRunsLine === undefined && typeof b.line === 'number' && !isNaN(b.line)) {
                marketRunsLine = b.line;
                runnerMap.get(rId)!.runsLine = b.line;
              }
            });
          }
          if (Array.isArray(m.consolidatedRunner.lay)) {
            m.consolidatedRunner.lay.forEach((l: any, idx: number) => {
              if (!l || !l.runner) return;
              const rId = String(l.runner.id ?? idx);
              const rName = l.runner.name || ('Runner ' + (idx + 1));
              if (!runnerMap.has(rId)) {
                runnerMap.set(rId, { runnerId: rId, runnerName: rName, back: [], lay: [], status: 'ACTIVE' });
              }
              if (l.price && l.price > 0) {
                runnerMap.get(rId)!.lay.push({ price: Number(l.price), size: Number(l.size || 0) });
              }
              if (marketRunsLine === undefined && typeof l.line === 'number' && !isNaN(l.line)) {
                marketRunsLine = l.line;
                runnerMap.get(rId)!.runsLine = l.line;
              }
            });
          }
          runners.push(...runnerMap.values());
        } else if (Array.isArray(m.runners)) {
          if (isRuns && m.runners.length === 1) {
            const r = m.runners[0];
            const baseId = String(r.id ?? r.selectionId ?? 1);
            const firstBack = Array.isArray(r.back) && r.back.length > 0 ? r.back[0] : null;
            const firstLay = Array.isArray(r.lay) && r.lay.length > 0 ? r.lay[0] : null;
            const yesLine = typeof firstBack?.line === 'number' && !isNaN(firstBack.line) ? Number(firstBack.line) : undefined;
            const noLine = typeof firstLay?.line === 'number' && !isNaN(firstLay.line) ? Number(firstLay.line) : undefined;
            const yesRate = firstBack?.price && firstBack.price > 0 ? Number(firstBack.price) : 100;
            const noRate = firstLay?.price && firstLay.price > 0 ? Number(firstLay.price) : 100;
            marketRunsLine = yesLine ?? noLine;

            runners.push({
              runnerId: `${baseId}_no`,
              runnerName: noLine !== undefined ? `NO (${noLine})` : 'NO (SUSP)',
              fancySide: 'NO',
              runsLine: noLine,
              rate: noRate,
              back: [],
              lay: noLine !== undefined ? [{ price: noRate, size: Number(firstLay?.size || 25000) }] : [],
              status: noLine !== undefined ? (r.status || m.status || 'OPEN') : 'SUSPENDED',
            });
            runners.push({
              runnerId: `${baseId}_yes`,
              runnerName: yesLine !== undefined ? `YES (${yesLine})` : 'YES (SUSP)',
              fancySide: 'YES',
              runsLine: yesLine,
              rate: yesRate,
              back: yesLine !== undefined ? [{ price: yesRate, size: Number(firstBack?.size || 25000) }] : [],
              lay: [],
              status: yesLine !== undefined ? (r.status || m.status || 'OPEN') : 'SUSPENDED',
            });
          } else {
            for (const r of m.runners) {
              const backs: RunnerOdds[] = Array.isArray(r.back)
                ? r.back.filter((b: any) => b && b.price > 0).map((b: any) => ({ price: Number(b.price), size: Number(b.size || 0) }))
                : [];
              const lays: RunnerOdds[] = Array.isArray(r.lay)
                ? r.lay.filter((l: any) => l && l.price > 0).map((l: any) => ({ price: Number(l.price), size: Number(l.size || 0) }))
                : [];
              const rLineRaw = r.back?.[0]?.line ?? r.lay?.[0]?.line;
              const rLine = typeof rLineRaw === 'number' && !isNaN(rLineRaw) ? rLineRaw : undefined;
              if (marketRunsLine === undefined && rLine !== undefined) {
                marketRunsLine = rLine;
              }

              runners.push({
                runnerId: String(r.id ?? r.selectionId),
                runnerName: r.name || 'Runner',
                back: backs,
                lay: lays,
                status: r.status || 'ACTIVE',
                runsLine: rLine,
              });
            }
          }
        }

        result.push({
          marketId: mIdStr,
          marketName: marketDisplayName,
          marketType,
          category,
          status: m.status || 'OPEN',
          runners,
          runsLine: marketRunsLine,
          btype: m.btype || (isRuns ? 'LINE' : 'ODDS'),
          mtype: m.mtype,
          oddsType: m.oddsType !== undefined ? m.oddsType : (isRuns ? 'HAAR_JEET' : null),
          betDelay: typeof m.betDelay === 'number' ? m.betDelay : 0,
          minStake: typeof m.minStake === 'number' ? m.minStake : undefined,
          maxStake: typeof m.maxStake === 'number' ? m.maxStake : undefined,
        });
      }

      // Prioritize active, priced markets first within Fancy Runs and Football Goals so default selection is live
      const scoreMarketPriority = (mkt: Market): number => {
        const isOpen = String(mkt.status || '').toUpperCase() === 'OPEN';
        const hasLine = typeof mkt.runsLine === 'number';
        const hasOdds = mkt.runners.some((r) => (r.back[0]?.price ?? 0) > 0 || (r.lay[0]?.price ?? 0) > 0);
        let score = 0;
        if (isOpen) score += 10;
        if (mkt.category === 'CRICKET_RUNS') {
          if (hasLine) score += 20;
        } else if (mkt.category === 'FOOTBALL_GOALS') {
          if (hasOdds) score += 20;
          if (!mkt.marketName.includes('&')) score += 5;
          if (mkt.marketId.includes('.18.total=')) score += 4;
        } else if (hasOdds) {
          score += 5;
        }
        return score;
      };
      result.sort((a, b) => scoreMarketPriority(b) - scoreMarketPriority(a));

      if (result.length > 0) return result;
      return eventId.startsWith('sim_') ? getSimulatedMarkets(eventId) : [];
    } catch {
      return eventId.startsWith('sim_') ? getSimulatedMarkets(eventId) : [];
    }
  },

  // 6. Place Bet (Live Exchange & Bookmaker Order)
  async placeBet(payload: {
    aid?: string;
    sportId?: string;
    seriesId?: string;
    seriesName?: string;
    eventId: string;
    eventName?: string;
    marketId: string;
    marketName?: string;
    marketType?: MarketType;
    btype?: string;
    oddsType?: string | null;
    betDelay?: number;
    outcomeId: string;
    outcomeDesc?: string;
    betType: 'BACK' | 'LAY';
    oddValue: number;
    amount: number;
    runValue?: number;
    token: string;
    mcategory?: MarketCategory;
    targetRuns?: number;
    runsCondition?: string;
    fancySide?: 'YES' | 'NO';
  }): Promise<{
    success: boolean;
    data?: any;
    message?: string;
    error?: string;
    betId?: string;
  }> {
    try {
      if (payload.token.startsWith('FAIRPLAY_DEMO_')) {
        const simBetId = 'SIM_FP_' + Date.now();
        return {
          success: true,
          betId: simBetId,
          message: 'Simulated Fairplay bet placed successfully!',
          data: { betId: simBetId, status: 'MATCHED' },
        };
      }

      const isRuns = payload.marketType === 'FANCY' || payload.mcategory === 'CRICKET_RUNS';
      const resolvedSide = payload.betType === 'LAY' ? 1 : 0;
      const resolvedBtype = payload.btype || (isRuns ? 'LINE' : 'ODDS');
      const resolvedOddsType = payload.oddsType !== undefined
        ? payload.oddsType
        : (isRuns ? 'HAAR_JEET' : null);
      const resolvedSelectionId = resolveSelectionId(payload.outcomeId, isRuns);
      const resolvedLine = isRuns ? (payload.runValue ?? payload.targetRuns ?? null) : null;
      const resolvedRunner = isRuns
        ? (payload.marketName || payload.outcomeDesc || 'Runner')
        : (payload.outcomeDesc || 'Runner');
      const resolvedPrice = Number(Number(payload.oddValue).toPrecision(5));

      const orderItem = {
        side: resolvedSide,
        price: resolvedPrice,
        selectionId: resolvedSelectionId,
        btype: resolvedBtype,
        oddsType: resolvedOddsType,
        eventTypeId: String(payload.sportId || '4'),
        marketId: String(payload.marketId),
        totalSize: Number(payload.amount),
        betSlipRef: 0,
        fromOneClick: 0,
        betDelay: typeof payload.betDelay === 'number' ? payload.betDelay : 0,
        line: resolvedLine,
        runner: resolvedRunner,
      };

      const response = await axios.post(`${FAIRPLAY_API_BASE}/exchange/order`, [orderItem], {
        headers: getOrderHeaders(payload.token, payload.aid),
        timeout: 20000,
      });

      const resData = response.data;
      if (response.status === 200 && (resData?.success || resData?.data?.success)) {
        const placedItem =
          resData?.placed?.[0] ||
          resData?.result?.placed?.[0] ||
          resData?.data?.placed?.[0] ||
          (Array.isArray(resData?.result) ? resData.result[0] : undefined);
        const betId = String(
          placedItem?.betId ||
          placedItem?.apolloBetId ||
          placedItem?.orderId ||
          placedItem?.id ||
          resData?.result?.betId ||
          resData?.data?.betId ||
          resData?.betId ||
          `FP_${Date.now()}`
        );
        return {
          success: true,
          betId,
          message: 'Bet placed successfully on Fairplay',
          data: resData,
        };
      }

      return {
        success: false,
        error: extractFairplayOrderError(resData),
      };
    } catch (err: any) {
      return {
        success: false,
        error: extractFairplayOrderError(err?.response?.data, err),
      };
    }
  },

  // 7. Verify Bet Placement Status
  async verifyBetPlacement(
    token: string,
    maxWaitMs: number = 8000,
    marketId?: string,
    eventId?: string,
    aid?: string,
    placedBetId?: string
  ): Promise<{
    confirmed: boolean;
    status: string;
    message?: string;
    betId?: string;
    isMatched?: boolean;
  }> {
    if (token.startsWith('FAIRPLAY_DEMO_')) {
      return {
        confirmed: true,
        status: 'SUCCESS',
        message: 'Order matched successfully on Fairplay',
        isMatched: true,
        betId: 'FP_DEMO_' + Date.now(),
      };
    }

    const startTime = Date.now();
    await new Promise((r) => setTimeout(r, 1500));

    while (Date.now() - startTime < maxWaitMs) {
      try {
        const openOrdersRes = await this.getOpenOrders(token, eventId, undefined, aid);
        if (openOrdersRes.success && openOrdersRes.orders.length > 0) {
          const match =
            (placedBetId && !placedBetId.startsWith('FP_') && !placedBetId.startsWith('live_bet_')
              ? openOrdersRes.orders.find(
                  (o: any) =>
                    String(o.apolloBetId || o.betId || o.id || o.orderId || '') === String(placedBetId)
                )
              : undefined) ||
            (marketId
              ? openOrdersRes.orders.find((o: any) => String(o.marketId) === String(marketId))
              : openOrdersRes.orders[0]);

          if (match) {
            const matchedId = String(match.apolloBetId || match.id || match.betId || match.orderId || '');
            const isMatched =
              match.status === 'Matched' ||
              match.state === 'Matched' ||
              match.orderGroup === 'matched' ||
              (match.matchedSize > 0);
            return {
              confirmed: true,
              status: 'SUCCESS',
              betId: matchedId,
              isMatched,
              message: `Order #${matchedId} verified on Fairplay`,
            };
          }
        }
      } catch (e: any) {
        console.warn('Fairplay order check warning:', e.message);
      }
      await new Promise((r) => setTimeout(r, 600));
    }

    return {
      confirmed: false,
      status: 'TTL_EXPIRED',
      message: `Order was not matched within ${Math.round(maxWaitMs / 1000)}s TTL window`,
    };
  },

  // 8. Cancel Unmatched Bet (TTL Auto-Cancel Guard)
  async cancelUnmatchedBet(payload: {
    betId: string;
    aid?: string;
    marketId?: string;
    eventId?: string;
    sportId?: string;
    seriesId?: string;
    providerId?: string;
    token: string;
  }): Promise<{ success: boolean; data?: any; message?: string; error?: string }> {
    try {
      if (payload.token.startsWith('FAIRPLAY_DEMO_')) {
        return { success: true, message: 'Simulated Fairplay order cancelled.' };
      }

      const response = await axios.delete(`${FAIRPLAY_API_BASE}/exchange/order/${payload.betId}`, {
        headers: getOrderHeaders(payload.token, payload.aid),
        timeout: 8000,
      });

      const resData = response.data;
      const cancelledArr = resData?.result?.result?.cancelled || resData?.result?.cancelled || resData?.cancelled;
      if (response.status === 200 && (resData?.success || (Array.isArray(cancelledArr) && cancelledArr.length > 0))) {
        return { success: true, message: 'Unmatched order safely cancelled.', data: resData };
      }
      return { success: false, error: extractFairplayOrderError(resData) };
    } catch (err: any) {
      return { success: false, error: extractFairplayOrderError(err?.response?.data, err) };
    }
  },

  // 9. Fetch Fairplay Cashout (Book Set) Offer Preview (?justGetOffer=true)
  async getCashoutOffer(
    marketId: string,
    token: string,
    aid?: string
  ): Promise<{
    success: boolean;
    offer?: FairplayCashoutOffer;
    error?: string;
  }> {
    try {
      if (!token || token.startsWith('FAIRPLAY_DEMO_')) {
        return { success: false };
      }

      const headers = getOrderHeaders(token, aid);
      const response = await axios.get(`${FAIRPLAY_API_BASE}/exchange/order/cashout`, {
        params: { marketId, justGetOffer: true },
        headers,
        timeout: 10000,
      });

      if (!isFairplayCashoutHttpSuccess(response.status, response.data)) {
        return { success: false, error: extractFairplayOrderError(response.data) };
      }

      const offer = parseFairplayCashoutOffer(response.data);
      if (!offer) {
        return { success: false, error: 'No active cashout offer available on Fairplay.' };
      }

      return { success: true, offer };
    } catch (err: any) {
      return { success: false, error: extractFairplayOrderError(err?.response?.data, err) };
    }
  },

  // 10. Execute Native Fairplay Cashout (Book Set equalizes profit across runners)
  async executeCashout(payload: {
    aid?: string;
    sportId?: string;
    eventId?: string;
    marketId: string;
    marketType?: string;
    btype?: string;
    oddsType?: string | null;
    betDelay?: number;
    runnerId?: string;
    runnerName?: string;
    betType?: 'BACK' | 'LAY';
    stake?: number;
    price?: number;
    cashoutMethod?: 'FAIRPLAY_CASHOUT' | 'SPEED_CASHOUT' | 'ZERO_FEE_HEDGE';
    token: string;
  }): Promise<{ success: boolean; message?: string; error?: string; data?: any }> {
    try {
      if (payload.token.startsWith('FAIRPLAY_DEMO_')) {
        return { success: true, message: 'Simulated Fairplay cashout executed successfully.' };
      }

      const headers = getOrderHeaders(payload.token, payload.aid);
      const cashoutRes = await axios.get(`${FAIRPLAY_API_BASE}/exchange/order/cashout`, {
        params: { marketId: payload.marketId },
        headers,
        timeout: 15000,
      });

      if (isFairplayCashoutHttpSuccess(cashoutRes.status, cashoutRes.data)) {
        return {
          success: true,
          message: 'Fairplay Book Set cashout completed successfully.',
          data: cashoutRes.data,
        };
      }

      return { success: false, error: extractFairplayOrderError(cashoutRes.data) };
    } catch (err: any) {
      return { success: false, error: extractFairplayOrderError(err?.response?.data, err) };
    }
  },

  // 10. Get Open Orders
  async getOpenOrders(token: string, eventId?: string, _sportId?: string, aid?: string): Promise<{
    success: boolean;
    orders: any[];
    totalOrders: number;
  }> {
    try {
      if (token.startsWith('FAIRPLAY_DEMO_')) {
        return { success: true, orders: [], totalOrders: 0 };
      }

      const memberCode = resolveFairplayMemberCode(token, aid);
      if (!memberCode) {
        return { success: false, orders: [], totalOrders: 0 };
      }

      const params: Record<string, any> = { orderStatus: 'open' };
      if (eventId) params.eventId = eventId;

      const response = await axios.get(
        `${FAIRPLAY_API_BASE}/account/${encodeURIComponent(memberCode)}/order-list`,
        {
          params,
          headers: getStandardHeaders(token),
          timeout: 8000,
        }
      );

      const resResult = response.data?.result ?? response.data?.data;
      if (Array.isArray(resResult)) {
        return {
          success: true,
          orders: resResult,
          totalOrders: resResult.length,
        };
      }

      const flattened: any[] = [];
      if (resResult && typeof resResult === 'object') {
        const groups: { key: 'matched' | 'unmatched'; status: string }[] = [
          { key: 'matched', status: 'Matched' },
          { key: 'unmatched', status: 'Open' },
        ];
        for (const { key, status } of groups) {
          const groupObj = resResult[key];
          if (!groupObj || typeof groupObj !== 'object') continue;
          for (const evt of Object.values<any>(groupObj)) {
            for (const mkt of evt?.markets || []) {
              const mId = mkt?.marketId;
              for (const selGroup of mkt?.selections || []) {
                const items = Array.isArray(selGroup) ? selGroup : [selGroup];
                for (const ord of items) {
                  if (!ord || typeof ord !== 'object') continue;
                  flattened.push({
                    ...ord,
                    marketId: ord.marketId || mId,
                    betId: ord.apolloBetId || ord.betId || ord.id || ord.orderId,
                    status,
                    orderGroup: key,
                    matchedSize: key === 'matched' ? Number(ord.size || ord.totalSize || 0) : 0,
                  });
                }
              }
            }
          }
        }
      }

      return {
        success: true,
        orders: flattened,
        totalOrders: flattened.length,
      };
    } catch {
      return { success: false, orders: [], totalOrders: 0 };
    }
  },

  async getUserRisk(eventId: string, token: string, aid?: string): Promise<{
    success: boolean;
    marketExposureMap: Record<string, any>;
  }> {
    try {
      if (!token || token.startsWith('FAIRPLAY_DEMO_')) {
        return { success: true, marketExposureMap: {} };
      }

      const memberCode = resolveFairplayMemberCode(token, aid);
      if (!memberCode) {
        return { success: false, marketExposureMap: {} };
      }

      const response = await axios.get(
        `${FAIRPLAY_API_BASE}/exposure/pnl/${encodeURIComponent(memberCode)}/event/${encodeURIComponent(eventId)}`,
        {
          headers: getStandardHeaders(token),
          timeout: 8000,
        }
      );

      const pnlBySelection = response.data?.result?.pnlBySelection;
      const marketExposureMap: Record<string, { runnerId: string; userRisk: number }[]> = {};
      const accumulatedMap = new Map<string, Map<string, number>>();

      if (pnlBySelection && typeof pnlBySelection === 'object') {
        for (const [key, val] of Object.entries<any>(pnlBySelection)) {
          const explicitMarketId = val?.marketId || val?.MarketId;
          const dashIdx = key.lastIndexOf('-');
          const mId = explicitMarketId
            ? String(explicitMarketId)
            : dashIdx > 0
              ? key.slice(0, dashIdx)
              : '';
          const explicitRunnerId = val?.runnerId ?? val?.selectionId;
          const rId = explicitRunnerId !== undefined && explicitRunnerId !== null
            ? String(explicitRunnerId)
            : dashIdx > 0
              ? key.slice(dashIdx + 1)
              : '';
          if (!mId || !rId) continue;

          const pnl = Number(val?.pnl ?? 0);
          if (!accumulatedMap.has(mId)) {
            accumulatedMap.set(mId, new Map());
          }
          const rMap = accumulatedMap.get(mId)!;
          rMap.set(rId, (rMap.get(rId) ?? 0) + (isFinite(pnl) ? pnl : 0));
        }

        for (const [mId, rMap] of accumulatedMap.entries()) {
          marketExposureMap[mId] = Array.from(rMap.entries()).map(([runnerId, userRisk]) => ({
            runnerId,
            userRisk,
          }));
        }
      }

      return { success: true, marketExposureMap };
    } catch {
      return { success: false, marketExposureMap: {} };
    }
  },

  async checkBetStatus(token: string): Promise<{
    success: boolean;
    message?: string;
  }> {
    return { success: true, message: 'Success' };
  },

  async getSportradarEvent(eventId: string): Promise<{ srEventId?: string; srSportId?: string; srCompetitionId?: string } | null> {
    return null;
  },

  async getEventDetails(sportId: string, competitionId: string, eventId: string, token?: string): Promise<{ streamLink?: string; srScorecardEnabled?: boolean } | null> {
    return null;
  },
};

export function getSimulatedEvents(): EventData[] {
  return [
    {
      eventId: 'sim_fp_cricket_01',
      eventName: 'India vs Australia (Simulated)',
      sportId: '4',
      competitionId: 'comp_cric',
      competitionName: 'T20 International',
      openDate: new Date().toISOString(),
      inPlay: true,
      markets: [
        {
          marketId: 'sim_fp_mkt_cric_mo',
          marketName: 'Match Odds',
          marketType: 'MO',
          category: 'MATCH_ODDS',
          status: 'OPEN',
          runners: [
            {
              runnerId: 'sim_fp_run_ind',
              runnerName: 'India',
              back: [{ price: 1.82, size: 500000 }],
              lay: [{ price: 1.84, size: 450000 }],
            },
            {
              runnerId: 'sim_fp_run_aus',
              runnerName: 'Australia',
              back: [{ price: 2.18, size: 400000 }],
              lay: [{ price: 2.22, size: 380000 }],
            },
          ],
        },
      ],
    },
    {
      eventId: 'sim_fp_football_01',
      eventName: 'Real Madrid vs Barcelona (Simulated)',
      sportId: '1',
      competitionId: 'comp_foot',
      competitionName: 'La Liga',
      openDate: new Date().toISOString(),
      inPlay: true,
      markets: [
        {
          marketId: 'sim_fp_mkt_foot_mo',
          marketName: 'Match Odds',
          marketType: 'MO',
          category: 'MATCH_ODDS',
          status: 'OPEN',
          runners: [
            {
              runnerId: 'sim_fp_run_rma',
              runnerName: 'Real Madrid',
              back: [{ price: 2.10, size: 350000 }],
              lay: [{ price: 2.14, size: 300000 }],
            },
            {
              runnerId: 'sim_fp_run_bar',
              runnerName: 'Barcelona',
              back: [{ price: 3.20, size: 280000 }],
              lay: [{ price: 3.30, size: 250000 }],
            },
            {
              runnerId: 'sim_fp_run_draw',
              runnerName: 'The Draw',
              back: [{ price: 3.50, size: 150000 }],
              lay: [{ price: 3.65, size: 140000 }],
            },
          ],
        },
      ],
    },
  ];
}

export function getSimulatedMarkets(eventId: string): Market[] {
  return [
    {
      marketId: `${eventId}_sim_mo`,
      marketName: 'Match Odds',
      marketType: 'MO',
      category: 'MATCH_ODDS',
      status: 'OPEN',
      runners: [
        {
          runnerId: `${eventId}_run_1`,
          runnerName: 'Team 1',
          back: [{ price: 1.85, size: 250000 }],
          lay: [{ price: 1.88, size: 220000 }],
        },
        {
          runnerId: `${eventId}_run_2`,
          runnerName: 'Team 2',
          back: [{ price: 2.15, size: 190000 }],
          lay: [{ price: 2.20, size: 180000 }],
        },
      ],
    },
  ];
}

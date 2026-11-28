import AsyncStorage from '@react-native-async-storage/async-storage';
import { AutoStakeRule, ActivePosition, ExecutionLog, UserWallet, TelegramConfig, SoundConfig, ProRiskGuardsConfig, StealthTrafficConfig, SavedCredentials } from '../types';

const KEYS = {
  WALLET: '@fairplay_wallet',
  RULES: '@fairplay_rules',
  POSITIONS: '@fairplay_positions',
  LOGS: '@fairplay_logs',
  CONFIG: '@fairplay_config',
  TELEGRAM: '@fairplay_telegram_config',
  SOUND: '@fairplay_sound_config',
  PRO_GUARDS: '@fairplay_pro_guards',
  STEALTH: '@fairplay_stealth_config',
  APP_MODE: '@fairplay_app_mode',
  SAVED_CREDENTIALS: '@fairplay_saved_credentials',
};

export const defaultWallet: UserWallet = {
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

export const defaultTelegramConfig: TelegramConfig = {
  enabled: false,
  botToken: '',
  chatId: '',
  notifyOnBetPlaced: true,
  notifyOnCashout: true,
  notifyOnSessionExpired: true,
  notifyOnError: true,
};

export const defaultSoundConfig: SoundConfig = {
  enabled: true,
  volume: 0.8,
  soundOnBetPlaced: true,
  soundOnCashout: true,
  soundOnAlert: true,
};

export const defaultProRiskGuardsConfig: ProRiskGuardsConfig = {
  orderTtlEnabled: true,
  defaultTtlSeconds: 6,
  slippageToleranceEnabled: false,
  defaultSlippageTicks: 3,
};

export const defaultStealthConfig: StealthTrafficConfig = {
  pollIntervalMs: 5000,           // 5s Relaxed Safe default (cuts API load by 70%)
  autoPauseWhenIdle: true,        // 0 API calls when idle
  targetedMarketOnly: true,       // 1 focused query instead of whole sports catalog
  randomIntervalEnabled: false,   // Auto-random polling jitter disabled by default
  randomIntervalMinMs: 3000,      // Minimum random interval 3s
  randomIntervalMaxMs: 10000,     // Maximum random interval 10s
};

export const storageService = {
  async getWallet(): Promise<UserWallet> {
    try {
      let data = await AsyncStorage.getItem(KEYS.WALLET);
      if (!data) {
        data = await AsyncStorage.getItem('@macbook_wallet');
      }
      if (data) {
        const parsed = JSON.parse(data);
        if (parsed) {
          if (!parsed.isLoggedIn || parsed.username === 'TraderDemo' || parsed.username === 'FAZILSK11' || parsed.username === 'Simulation Trader') {
            if (!parsed.isLoggedIn) {
              parsed.username = '';
              parsed.aid = '';
              parsed.balance = 0;
              parsed.availableBalance = 0;
            }
          }
          return parsed;
        }
      }
      return defaultWallet;
    } catch {
      return defaultWallet;
    }
  },

  async saveWallet(wallet: UserWallet): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.WALLET, JSON.stringify(wallet));
    } catch (e) {
      console.error('Failed to save wallet:', e);
    }
  },

  async getRules(): Promise<AutoStakeRule[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.RULES);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  async saveRules(rules: AutoStakeRule[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.RULES, JSON.stringify(rules));
    } catch (e) {
      console.error('Failed to save rules:', e);
    }
  },

  async getPositions(): Promise<ActivePosition[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.POSITIONS);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  async savePositions(positions: ActivePosition[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.POSITIONS, JSON.stringify(positions));
    } catch (e) {
      console.error('Failed to save positions:', e);
    }
  },

  async getLogs(): Promise<ExecutionLog[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.LOGS);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  async saveLogs(logs: ExecutionLog[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.LOGS, JSON.stringify(logs.slice(0, 200)));
    } catch (e) {
      console.error('Failed to save logs:', e);
    }
  },

  async addLog(log: ExecutionLog): Promise<ExecutionLog[]> {
    try {
      const logs = await this.getLogs();
      const updated = [log, ...logs].slice(0, 200); // keep last 200 logs
      await AsyncStorage.setItem(KEYS.LOGS, JSON.stringify(updated));
      return updated;
    } catch {
      return [];
    }
  },

  async clearLogs(): Promise<void> {
    try {
      await AsyncStorage.removeItem(KEYS.LOGS);
    } catch (e) {
      console.error('Failed to clear logs:', e);
    }
  },

  async getTelegramConfig(): Promise<TelegramConfig> {
    try {
      const data = await AsyncStorage.getItem(KEYS.TELEGRAM);
      return data ? { ...defaultTelegramConfig, ...JSON.parse(data) } : defaultTelegramConfig;
    } catch {
      return defaultTelegramConfig;
    }
  },

  async saveTelegramConfig(config: TelegramConfig): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.TELEGRAM, JSON.stringify(config));
    } catch (e) {
      console.error('Failed to save telegram config:', e);
    }
  },

  async getSoundConfig(): Promise<SoundConfig> {
    try {
      const data = await AsyncStorage.getItem(KEYS.SOUND);
      return data ? { ...defaultSoundConfig, ...JSON.parse(data) } : defaultSoundConfig;
    } catch {
      return defaultSoundConfig;
    }
  },

  async saveSoundConfig(config: SoundConfig): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.SOUND, JSON.stringify(config));
    } catch (e) {
      console.error('Failed to save sound config:', e);
    }
  },

  async getProRiskGuardsConfig(): Promise<ProRiskGuardsConfig> {
    try {
      const data = await AsyncStorage.getItem(KEYS.PRO_GUARDS);
      return data ? { ...defaultProRiskGuardsConfig, ...JSON.parse(data) } : defaultProRiskGuardsConfig;
    } catch {
      return defaultProRiskGuardsConfig;
    }
  },

  async saveProRiskGuardsConfig(config: ProRiskGuardsConfig): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.PRO_GUARDS, JSON.stringify(config));
    } catch (e) {
      console.error('Failed to save pro guards config:', e);
    }
  },

  async getStealthTrafficConfig(): Promise<StealthTrafficConfig> {
    try {
      const data = await AsyncStorage.getItem(KEYS.STEALTH);
      return data ? { ...defaultStealthConfig, ...JSON.parse(data) } : defaultStealthConfig;
    } catch {
      return defaultStealthConfig;
    }
  },

  async saveStealthTrafficConfig(config: StealthTrafficConfig): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.STEALTH, JSON.stringify(config));
    } catch (e) {
      console.error('Failed to save stealth config:', e);
    }
  },

  async getAppMode(): Promise<'AUTO' | 'REALTIME'> {
    try {
      const data = await AsyncStorage.getItem(KEYS.APP_MODE);
      return data === 'REALTIME' ? 'REALTIME' : 'AUTO';
    } catch {
      return 'AUTO';
    }
  },

  async saveAppMode(mode: 'AUTO' | 'REALTIME'): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.APP_MODE, mode);
    } catch (e) {
      console.error('Failed to save app mode:', e);
    }
  },

  async getSavedCredentials(): Promise<SavedCredentials> {
    try {
      const data = await AsyncStorage.getItem(KEYS.SAVED_CREDENTIALS);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.warn('Failed to retrieve saved credentials:', e);
    }
    return { username: '', password: '', rememberCredentials: false };
  },

  async saveCredentials(credentials: SavedCredentials): Promise<void> {
    try {
      if (credentials.rememberCredentials) {
        await AsyncStorage.setItem(KEYS.SAVED_CREDENTIALS, JSON.stringify({
          ...credentials,
          savedAt: Date.now(),
        }));
      } else {
        await AsyncStorage.removeItem(KEYS.SAVED_CREDENTIALS);
      }
    } catch (e) {
      console.error('Failed to save credentials:', e);
    }
  },

  async clearSavedCredentials(): Promise<void> {
    try {
      await AsyncStorage.removeItem(KEYS.SAVED_CREDENTIALS);
    } catch (e) {
      console.error('Failed to clear saved credentials:', e);
    }
  },
};

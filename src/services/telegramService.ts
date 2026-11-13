import axios from 'axios';
import { Platform } from 'react-native';
import { storageService, defaultTelegramConfig } from './storage';
import { TelegramConfig } from '../types';

class TelegramService {
  private config: TelegramConfig = defaultTelegramConfig;

  constructor() {
    this.init();
  }

  async init() {
    this.config = await storageService.getTelegramConfig();
  }

  async setConfig(config: TelegramConfig) {
    this.config = config;
    await storageService.saveTelegramConfig(config);
  }

  getConfig(): TelegramConfig {
    return this.config;
  }

  // Core Send Message API
  async sendMessage(text: string, force: boolean = false): Promise<{ success: boolean; error?: string }> {
    if ((!this.config.enabled || !this.config.botToken || !this.config.chatId) && !force) {
      return { success: false, error: 'Telegram alerts are disabled or credentials missing.' };
    }

    const token = this.config.botToken.trim();
    const chatId = this.config.chatId.trim();

    if (!token || !chatId) {
      return { success: false, error: 'Bot Token and Chat ID are required.' };
    }

    const isWeb = Platform.OS === 'web';
    const PROXY_URL = (isWeb && typeof window !== 'undefined' && window.location && window.location.hostname) 
      ? `http://${window.location.hostname}:3001` 
      : 'http://localhost:3001';

    // Direct endpoint or proxy endpoint
    const url = isWeb 
      ? `${PROXY_URL}/telegram/bot${token}/sendMessage`
      : `https://api.telegram.org/bot${token}/sendMessage`;

    try {
      const res = await axios.post(
        url,
        {
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        },
        { timeout: 8000 }
      );

      return {
        success: res.data?.ok === true,
      };
    } catch (err: any) {
      const msg = err.response?.data?.description || err.message || 'Failed to send Telegram message';
      return {
        success: false,
        error: msg,
      };
    }
  }

  // 1. Bet Placed Notification
  async notifyBetPlaced(data: {
    eventName: string;
    marketName: string;
    runnerName: string;
    betType: string;
    odds: number;
    stake: number;
    liability: number;
    isSimulated: boolean;
  }) {
    if (!this.config.enabled || !this.config.notifyOnBetPlaced) return;

    const modeTag = data.isSimulated ? '🧪 <b>SIMULATION</b>' : '🔴 <b>LIVE EXCHANGE</b>';
    const text = 
      `⚡ <b>AUTO-BET EXECUTED</b>\n\n` +
      `<b>Mode:</b> ${modeTag}\n` +
      `🏆 <b>Match:</b> ${data.eventName}\n` +
      `📊 <b>Market:</b> ${data.marketName}\n` +
      `🎯 <b>Pick:</b> ${data.betType} <b>${data.runnerName}</b> @ ${data.odds.toFixed(2)}\n` +
      `💵 <b>Stake:</b> ₹${data.stake.toLocaleString('en-IN')}\n` +
      `🛡️ <b>Liability:</b> ₹${data.liability.toLocaleString('en-IN')}\n` +
      `⏱️ <i>${new Date().toLocaleTimeString()}</i>`;

    await this.sendMessage(text);
  }

  // 2. Cashout Executed Notification
  async notifyCashout(data: {
    eventName: string;
    runnerName: string;
    pnl: number;
    pnlPercent: number;
    cashoutValue: number;
    reason: string;
    isSimulated: boolean;
  }) {
    if (!this.config.enabled || !this.config.notifyOnCashout) return;

    const isWin = data.pnl >= 0;
    const sign = isWin ? '+' : '';
    const icon = isWin ? '💰' : '🛑';
    const modeTag = data.isSimulated ? '🧪 <b>SIMULATION</b>' : '🔴 <b>LIVE EXCHANGE</b>';

    const text = 
      `${icon} <b>CASHOUT EXECUTED</b>\n\n` +
      `<b>Mode:</b> ${modeTag}\n` +
      `🏆 <b>Match:</b> ${data.eventName}\n` +
      `🎯 <b>Runner:</b> ${data.runnerName}\n` +
      `📈 <b>Net P&L:</b> <b>${sign}₹${data.pnl.toFixed(2)} (${sign}${data.pnlPercent.toFixed(1)}%)</b>\n` +
      `💵 <b>Returned to Balance:</b> ₹${data.cashoutValue.toFixed(2)}\n` +
      `⚙️ <b>Trigger:</b> ${data.reason}\n` +
      `⏱️ <i>${new Date().toLocaleTimeString()}</i>`;

    await this.sendMessage(text);
  }

  // 3. Session Expired / Logged Out Notification
  async notifySessionExpired(reason: string) {
    if (!this.config.enabled || !this.config.notifyOnSessionExpired) return;

    const text = 
      `🚨 <b>CRITICAL: MACBOOK365 SESSION TERMINATED</b>\n\n` +
      `⚠️ <b>Reason:</b> ${reason}\n\n` +
      `🔒 <i>Your account was opened in another browser or tab. Auto-trading has been PAUSED immediately to protect your funds.</i>\n\n` +
      `👉 <b>Action:</b> Re-login from the mobile app settings to resume trading.\n` +
      `⏱️ <i>${new Date().toLocaleTimeString()}</i>`;

    await this.sendMessage(text);
  }

  // 4. Unmatched Bet Auto-Cancelled (TTL Expired)
  async notifyUnmatchedCancelled(data: {
    eventName: string;
    runnerName: string;
    betId?: string;
    ttlSeconds: number;
    odds: number;
    stake: number;
    reason: string;
  }) {
    if (!this.config.enabled) return;

    const text = 
      `⏱️ <b>UNMATCHED BET AUTO-CANCELLED (TTL GUARD)</b>\n\n` +
      `🏆 <b>Match:</b> ${data.eventName}\n` +
      `🎯 <b>Runner:</b> ${data.runnerName} @ ${data.odds.toFixed(2)}\n` +
      `💵 <b>Stake Saved:</b> ₹${data.stake.toLocaleString('en-IN')}\n` +
      `🛡️ <b>Action:</b> Sent <code>/bs/cancel-sap-bet</code> after <b>${data.ttlSeconds}s TTL</b>\n` +
      `💡 <i>Unmatched order was safely cancelled to prevent sudden bad-odds matching later.</i>\n` +
      `⏱️ <i>${new Date().toLocaleTimeString()}</i>`;

    await this.sendMessage(text);
  }

  // 5. "Free-Bet" / Stake Recovery Activated
  async notifyFreeBetActivated(data: {
    eventName: string;
    runnerName: string;
    recoveredStake: number;
    isSimulated: boolean;
  }) {
    if (!this.config.enabled || !this.config.notifyOnCashout) return;

    const modeTag = data.isSimulated ? '🧪 <b>SIMULATION</b>' : '🔴 <b>LIVE EXCHANGE</b>';
    const text = 
      `🛡️ <b>"FREE-BET" STAKE RECOVERY ACTIVATED</b>\n\n` +
      `<b>Mode:</b> ${modeTag}\n` +
      `🏆 <b>Match:</b> ${data.eventName}\n` +
      `🎯 <b>Runner:</b> ${data.runnerName}\n` +
      `💵 <b>Recovered Stake:</b> ₹${data.recoveredStake.toLocaleString('en-IN')} (Returned to Balance)\n` +
      `✨ <b>Risk Status:</b> <b>₹0 LOSS GUARANTEED</b>\n` +
      `🚀 <i>Initial stake secured in your wallet. Remaining profit continues riding 100% risk-free!</i>\n` +
      `⏱️ <i>${new Date().toLocaleTimeString()}</i>`;

    await this.sendMessage(text);
  }

  // 6. Zero-Fee Counter-Hedge Executed
  async notifyZeroFeeHedge(data: {
    eventName: string;
    runnerName: string;
    counterBetType: string;
    counterOdds: number;
    counterStake: number;
    feeSaved: number;
    pnl: number;
    isSimulated: boolean;
  }) {
    if (!this.config.enabled || !this.config.notifyOnCashout) return;

    const modeTag = data.isSimulated ? '🧪 <b>SIMULATION</b>' : '🔴 <b>LIVE EXCHANGE</b>';
    const sign = data.pnl >= 0 ? '+' : '';
    const text = 
      `💎 <b>ZERO-FEE COUNTER-HEDGE EXECUTED</b>\n\n` +
      `<b>Mode:</b> ${modeTag}\n` +
      `🏆 <b>Match:</b> ${data.eventName}\n` +
      `🎯 <b>Counter-Bet:</b> ${data.counterBetType} <b>${data.runnerName}</b> @ ${data.counterOdds.toFixed(2)}\n` +
      `💵 <b>Counter Stake:</b> ₹${data.counterStake.toLocaleString('en-IN')}\n` +
      `📈 <b>Locked Net P&L:</b> <b>${sign}₹${data.pnl.toFixed(2)}</b>\n` +
      `🎉 <b>Exchange Fee Saved:</b> ₹${data.feeSaved.toFixed(2)} (Bypassed King18 3% Haircut)\n` +
      `⏱️ <i>${new Date().toLocaleTimeString()}</i>`;

    await this.sendMessage(text);
  }

  // 7. Test Notification
  async sendTestNotification(): Promise<{ success: boolean; error?: string }> {
    const text = 
      `🔔 <b>MACBOOK365 AUTOTRADER - TEST ALERT</b>\n\n` +
      `✅ Your Telegram notifications are successfully connected!\n` +
      `📱 You will receive instant live alerts for:\n` +
      `• Auto-stake bets placed\n` +
      `• Profit-lock & stop-loss cashouts\n` +
      `• Auto-logout & disconnect warnings\n\n` +
      `⏱️ <i>${new Date().toLocaleTimeString()}</i>`;

    return await this.sendMessage(text, true);
  }
}

export const telegramService = new TelegramService();


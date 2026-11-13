import { Platform, Vibration } from 'react-native';
import { storageService, defaultSoundConfig } from './storage';
import { SoundConfig } from '../types';

class SoundService {
  private config: SoundConfig = defaultSoundConfig;
  private audioCtx: any = null;

  constructor() {
    this.init();
  }

  async init() {
    this.config = await storageService.getSoundConfig();
  }

  async setConfig(config: SoundConfig) {
    this.config = config;
    await storageService.saveSoundConfig(config);
  }

  getConfig(): SoundConfig {
    return this.config;
  }

  private getAudioContext(): any {
    if (Platform.OS !== 'web') return null;
    try {
      if (typeof window !== 'undefined') {
        const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return null;
        if (!this.audioCtx || this.audioCtx.state === 'closed') {
          this.audioCtx = new AudioContextClass();
        }
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume();
        }
        return this.audioCtx;
      }
    } catch {
      return null;
    }
    return null;
  }

  // Synthesize a tone with frequency, duration, type, and volume envelope
  private playTone(freq: number, duration: number, type: 'sine' | 'square' | 'triangle' = 'sine', delay: number = 0) {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      setTimeout(() => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        const vol = Math.max(0.01, (this.config.volume || 0.8) * 0.25);
        gain.gain.setValueAtTime(vol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        osc.stop(ctx.currentTime + duration);
      }, delay * 1000);
    } catch {
      // Audio context error ignored
    }
  }

  // 1. ORDER PLACED SOUND (Crisp modern double-ping chime)
  playOrderPlaced() {
    if (!this.config.enabled || !this.config.soundOnBetPlaced) return;

    // Haptic vibration
    try {
      Vibration.vibrate(100);
    } catch {}

    // Web Audio Chime (440Hz -> 880Hz)
    this.playTone(587.33, 0.12, 'sine', 0); // D5
    this.playTone(880.00, 0.25, 'sine', 0.1); // A5
  }

  // 2. CASHOUT WIN / PROFIT SOUND (Cash Register / Major Chime Arpeggio)
  playCashoutWin() {
    if (!this.config.enabled || !this.config.soundOnCashout) return;

    // Haptic double-pulse
    try {
      Vibration.vibrate([0, 80, 60, 120]);
    } catch {}

    // Major Chime Arpeggio: C5 -> E5 -> G5 -> C6 (Joyful cashout)
    this.playTone(523.25, 0.12, 'sine', 0);     // C5
    this.playTone(659.25, 0.12, 'sine', 0.08);  // E5
    this.playTone(783.99, 0.14, 'sine', 0.16);  // G5
    this.playTone(1046.50, 0.35, 'triangle', 0.24); // C6
  }

  // 3. STOP-LOSS / LOSS CASHOUT SOUND (Gentle Caution Tone)
  playCashoutLoss() {
    if (!this.config.enabled || !this.config.soundOnCashout) return;

    try {
      Vibration.vibrate([0, 150, 80, 150]);
    } catch {}

    this.playTone(440.00, 0.15, 'sine', 0);
    this.playTone(329.63, 0.25, 'sine', 0.12);
  }

  // 4. DANGER / SESSION EXPIRED / ERROR ALARM (Double Warning Buzzer)
  playAlertWarning() {
    if (!this.config.enabled || !this.config.soundOnAlert) return;

    try {
      Vibration.vibrate([0, 300, 150, 300]);
    } catch {}

    this.playTone(880, 0.15, 'triangle', 0);
    this.playTone(440, 0.15, 'triangle', 0.15);
    this.playTone(880, 0.15, 'triangle', 0.30);
    this.playTone(440, 0.25, 'triangle', 0.45);
  }
}

export const soundService = new SoundService();


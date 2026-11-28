import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { UserWallet, ActivePosition, AutoStakeRule } from '../types';
import { botEngine } from '../services/botEngine';
import { cleanJwtToken, isValidFairplayJwt } from '../services/fairplayApi';

export interface RealtimeWebScreenProps {
  onSwitchMode: (mode: 'AUTO' | 'REALTIME') => void;
  wallet: UserWallet;
  positions: ActivePosition[];
  rules: AutoStakeRule[];
  isEngineActive: boolean;
  onEmergencyCashout: () => void;
  topInset?: number;
}

const DEFAULT_PORTAL_URL = 'https://fairplay1.ws/';

export const RealtimeWebScreen: React.FC<RealtimeWebScreenProps> = ({
  onSwitchMode,
  wallet,
  positions,
  rules,
  isEngineActive,
  onEmergencyCashout,
  topInset = 0,
}) => {
  const [currentUrl, setCurrentUrl] = useState(DEFAULT_PORTAL_URL);
  const [iframeKey, setIframeKey] = useState(1);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Big Screen & Display Optimization States
  const [isBigScreen, setIsBigScreen] = useState(false);
  const [isWideView, setIsWideView] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(85); // 85% default fits more markets nicely
  const [hideBanners, setHideBanners] = useState(true);   // Hide big promo ads by default so odds are visible

  useEffect(() => {
    // 1. Listen for cross-window / postMessage events from the embedded web portal
    const handleWindowMessage = (event: MessageEvent) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.type === 'REALTIME_AUTH_SYNC' && data.token) {
          console.log('[RealtimeWebScreen.web] Captured login token from web portal message!');
          botEngine.syncRealtimeSession({
            jwtToken: data.token,
            aid: data.aid,
            username: data.username,
            balance: data.balance,
          });
          setSyncStatus('Synced!');
          setTimeout(() => setSyncStatus(null), 3000);
        }
      } catch {
        // Non-JSON message; ignore
      }
    };

    // 2. Continuous check of browser sessionStorage / localStorage
    const interval = setInterval(() => {
      try {
        if (typeof window !== 'undefined') {
          const rawT = (window.localStorage && (localStorage.getItem('ROYAL_TOKEN') || localStorage.getItem('jwt_token') || localStorage.getItem('token'))) ||
                       (window.sessionStorage && (sessionStorage.getItem('ROYAL_TOKEN') || sessionStorage.getItem('jwt_token') || sessionStorage.getItem('token')));
          const t = cleanJwtToken(rawT || '');
          const a = (window.localStorage && localStorage.getItem('aid')) ||
                    (window.sessionStorage && localStorage.getItem('aid'));
          const u = (window.localStorage && localStorage.getItem('username')) ||
                    (window.sessionStorage && localStorage.getItem('username'));

          if (isValidFairplayJwt(t) && t !== cleanJwtToken(wallet.jwtToken)) {
            botEngine.syncRealtimeSession({
              jwtToken: t,
              aid: a || undefined,
              username: u || undefined,
            });
          }
        }
      } catch {
        // Safe ignore
      }
    }, 800);

    window.addEventListener('message', handleWindowMessage);
    return () => {
      window.removeEventListener('message', handleWindowMessage);
      clearInterval(interval);
    };
  }, [wallet.jwtToken]);

  const handleReload = () => {
    setIframeKey((prev) => prev + 1);
  };

  const handleGoHome = () => {
    setCurrentUrl(DEFAULT_PORTAL_URL);
    setIframeKey((prev) => prev + 1);
  };

  const handleToggleWideView = () => {
    setIsWideView(!isWideView);
  };

  const handleCycleZoom = () => {
    let nextZoom = 100;
    if (zoomLevel === 100) nextZoom = 85;
    else if (zoomLevel === 85) nextZoom = 70;
    else nextZoom = 100;
    setZoomLevel(nextZoom);
  };

  const handleToggleBanners = () => {
    setHideBanners(!hideBanners);
  };

  const handleToggleBigScreen = () => {
    setIsBigScreen(!isBigScreen);
  };

  const handleManualSyncSession = () => {
    const cleanToken = cleanJwtToken(wallet.jwtToken);
    if (!wallet.isLoggedIn || wallet.isSimulationMode || !isValidFairplayJwt(cleanToken)) {
      Alert.alert(
        wallet.isSimulationMode ? 'Demo Mode Active' : 'Log in on Fairplay Below',
        wallet.isSimulationMode
          ? 'Demo tokens cannot authenticate the live Fairplay site. Log in with real Fairplay credentials in Profile Settings first.'
          : 'Log in directly using the Fairplay login button below. Your session will automatically bridge to Auto-Mode with 0 logouts!',
        [{ text: 'OK' }]
      );
      return;
    }

    try {
      if (typeof window !== 'undefined') {
        const tokenJson = JSON.stringify(cleanToken);
        window.sessionStorage.setItem('ROYAL_TOKEN', tokenJson);
        window.sessionStorage.setItem('jwt_token', cleanToken);
        window.sessionStorage.setItem('token', cleanToken);
        if (wallet.aid) window.sessionStorage.setItem('aid', wallet.aid);
        window.localStorage.setItem('ROYAL_TOKEN', tokenJson);
        window.localStorage.setItem('jwt_token', cleanToken);
        window.localStorage.setItem('token', cleanToken);
        if (wallet.aid) window.localStorage.setItem('aid', wallet.aid);
      }
      setSyncStatus('Synced!');
      setTimeout(() => setSyncStatus(null), 3000);
      handleReload();
      Alert.alert(
        'Session Synchronized',
        `Active JWT credentials for @${wallet.username || 'User'} synchronized. Page reloaded!`,
        [{ text: 'OK' }]
      );
    } catch (e) {
      console.warn('Sync session error on web:', e);
    }
  };

  // Iframe scale & viewport styling for Web
  const iframeScale = zoomLevel / 100;
  const iframeWidth = isWideView ? '1200px' : `${100 / iframeScale}%`;
  const iframeHeight = `${100 / iframeScale}%`;

  return (
    <View style={styles.container}>
      {/* 1. Normal View: Compact Single-Row Toolbar */}
      {!isBigScreen && (
        <View style={[styles.compactToolbar, { paddingTop: Math.max(topInset - 4, 4) }]}>
          {/* Left: Auto-Mode Switcher + Nav controls */}
          <View style={styles.leftBarGroup}>
            <TouchableOpacity
              style={styles.switchAutoModeBtn}
              onPress={() => onSwitchMode('AUTO')}
              activeOpacity={0.8}
            >
              <Ionicons name="flash" size={13} color="#111827" />
              <Text style={styles.switchAutoModeBtnText}>AUTO-MODE</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.miniToolBtn} onPress={handleReload} activeOpacity={0.7}>
              <Ionicons name="reload" size={15} color="#f3f4f6" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.miniToolBtn} onPress={handleGoHome} activeOpacity={0.7}>
              <Ionicons name="home-outline" size={15} color="#f3f4f6" />
            </TouchableOpacity>
          </View>

          {/* Right: Screen Expansion & Density Controls */}
          <View style={styles.rightBarGroup}>
            <TouchableOpacity
              style={[styles.chipBtn, isWideView && styles.chipBtnActive]}
              onPress={handleToggleWideView}
              activeOpacity={0.8}
            >
              <Ionicons name="desktop-outline" size={12} color={isWideView ? '#10b981' : '#d1d5db'} />
              <Text style={[styles.chipBtnText, isWideView && styles.chipBtnTextActive]}>
                {isWideView ? 'WIDE' : 'MOBILE'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.chipBtn, zoomLevel !== 100 && styles.chipBtnActive]}
              onPress={handleCycleZoom}
              activeOpacity={0.8}
            >
              <Ionicons name="search-outline" size={12} color={zoomLevel !== 100 ? '#f59e0b' : '#d1d5db'} />
              <Text style={[styles.chipBtnText, zoomLevel !== 100 && { color: '#f59e0b' }]}>
                {zoomLevel}%
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.chipBtn, hideBanners && styles.chipBtnActive]}
              onPress={handleToggleBanners}
              activeOpacity={0.8}
            >
              <Ionicons name="eye-off-outline" size={12} color={hideBanners ? '#34d399' : '#9ca3af'} />
              <Text style={[styles.chipBtnText, hideBanners && { color: '#34d399' }]}>
                NO ADS
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.bigScreenBtn}
              onPress={handleToggleBigScreen}
              activeOpacity={0.8}
            >
              <Ionicons name="scan-outline" size={13} color="#ffffff" />
              <Text style={styles.bigScreenBtnText}>BIG SCREEN</Text>
            </TouchableOpacity>

            {wallet.jwtToken ? (
              <TouchableOpacity style={styles.syncPillBtn} onPress={handleManualSyncSession} activeOpacity={0.8}>
                <Ionicons name="key" size={11} color="#f59e0b" />
                <Text style={styles.syncPillBtnText}>{syncStatus || 'SYNC'}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      )}

      {/* 2. Big Screen Mode: Floating Translucent Corner Capsule (99% Full-Screen Real Estate!) */}
      {isBigScreen && (
        <View style={[styles.floatingFloatingCapsule, { top: Math.max(topInset, 10) }]}>
          <TouchableOpacity
            style={styles.floatingAutoBtn}
            onPress={() => onSwitchMode('AUTO')}
            activeOpacity={0.8}
          >
            <Ionicons name="flash" size={12} color="#111827" />
            <Text style={styles.floatingAutoBtnText}>AUTO</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.floatingExitBtn}
            onPress={handleToggleBigScreen}
            activeOpacity={0.8}
          >
            <Ionicons name="contract-outline" size={12} color="#ffffff" />
            <Text style={styles.floatingExitBtnText}>EXIT BIG SCREEN</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.floatingMiniBtn} onPress={handleToggleWideView} activeOpacity={0.8}>
            <Ionicons name="desktop-outline" size={13} color={isWideView ? '#10b981' : '#ffffff'} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.floatingMiniBtn} onPress={handleCycleZoom} activeOpacity={0.8}>
            <Text style={styles.floatingZoomText}>{zoomLevel}%</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.floatingMiniBtn} onPress={handleReload} activeOpacity={0.8}>
            <Ionicons name="reload" size={13} color="#ffffff" />
          </TouchableOpacity>
        </View>
      )}

      {/* Embedded Iframe Container for Web */}
      <View style={styles.webViewWrapper}>
        <View style={[styles.iframeScalingContainer, { transform: [{ scale: iframeScale }], transformOrigin: 'top left' as any }]}>
          {React.createElement('iframe', {
            key: iframeKey,
            src: currentUrl,
            style: {
              width: iframeWidth,
              height: iframeHeight,
              border: 'none',
              backgroundColor: '#000000',
            },
            allow: 'autoplay; camera; microphone; geolocation',
            title: 'Fairplay Live Portal',
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0c',
  },
  compactToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#16100b',
    borderBottomWidth: 1,
    borderBottomColor: '#2d2218',
    paddingHorizontal: 6,
    paddingBottom: 6,
    zIndex: 20,
  },
  leftBarGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rightBarGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  switchAutoModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  switchAutoModeBtnText: {
    color: '#111827',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  miniToolBtn: {
    padding: 5,
    borderRadius: 5,
    backgroundColor: '#261c14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#261c14',
    paddingHorizontal: 6,
    paddingVertical: 4.5,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#3a2b20',
  },
  chipBtnActive: {
    backgroundColor: '#1a2e22',
    borderColor: '#10b981',
  },
  chipBtnText: {
    color: '#9ca3af',
    fontSize: 9.5,
    fontWeight: '700',
  },
  chipBtnTextActive: {
    color: '#10b981',
  },
  bigScreenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  bigScreenBtnText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  syncPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 5,
  },
  syncPillBtnText: {
    color: '#f59e0b',
    fontSize: 9.5,
    fontWeight: '700',
  },
  floatingFloatingCapsule: {
    position: 'absolute',
    right: 8,
    zIndex: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(18, 13, 9, 0.88)',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.6,
    shadowRadius: 4,
    elevation: 8,
  },
  floatingAutoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 12,
  },
  floatingAutoBtnText: {
    color: '#111827',
    fontSize: 9.5,
    fontWeight: '800',
  },
  floatingExitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#dc2626',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 12,
  },
  floatingExitBtnText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },
  floatingMiniBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    backgroundColor: '#261c14',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingZoomText: {
    color: '#f59e0b',
    fontSize: 9.5,
    fontWeight: '800',
  },
  webViewWrapper: {
    flex: 1,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  iframeScalingContainer: {
    width: '100%',
    height: '100%',
  },
});

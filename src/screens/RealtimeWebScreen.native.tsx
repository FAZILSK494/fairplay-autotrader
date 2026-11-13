import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserWallet, ActivePosition, AutoStakeRule } from '../types';
import { botEngine } from '../services/botEngine';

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

const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MOBILE_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

export const RealtimeWebScreen: React.FC<RealtimeWebScreenProps> = ({
  onSwitchMode,
  wallet,
  positions,
  rules,
  isEngineActive,
  onEmergencyCashout,
  topInset = 0,
}) => {
  const webViewRef = useRef<any>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(DEFAULT_PORTAL_URL);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Big Screen & Display Optimization States
  const [isBigScreen, setIsBigScreen] = useState(false);
  const [isWideView, setIsWideView] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(85); // 85% default fits more markets nicely
  const [hideBanners, setHideBanners] = useState(true);   // Hide big promo ads by default so odds are visible

  // Build the client injection script:
  // 1. Auth sync bridge (sessionStorage <-> Auto-Mode)
  // 2. Banner suppression (removes giant carousel so odds start at top)
  // 3. Wide View & Zoom density scaling
  const getBridgeScript = () => {
    return `
      (function() {
        try {
          var existingToken = ${JSON.stringify(wallet.jwtToken || '')};
          var existingAid = ${JSON.stringify(wallet.aid || '')};
          var existingUser = ${JSON.stringify(wallet.username || '')};
          var noBanners = ${hideBanners ? 'true' : 'false'};
          var isWide = ${isWideView ? 'true' : 'false'};
          var zoom = ${zoomLevel};

          // 1. Pre-seed credentials from Auto-Mode if available
          if (existingToken && existingToken.length > 20) {
            try {
              if (window.sessionStorage) {
                if (!sessionStorage.getItem('ROYAL_TOKEN')) sessionStorage.setItem('ROYAL_TOKEN', existingToken);
                if (!sessionStorage.getItem('jwt_token')) sessionStorage.setItem('jwt_token', existingToken);
                if (!sessionStorage.getItem('token')) sessionStorage.setItem('token', existingToken);
                if (existingAid && !sessionStorage.getItem('aid')) sessionStorage.setItem('aid', existingAid);
                if (existingUser && !sessionStorage.getItem('username')) sessionStorage.setItem('username', existingUser);
              }
              if (window.localStorage) {
                if (!localStorage.getItem('ROYAL_TOKEN')) localStorage.setItem('ROYAL_TOKEN', existingToken);
                if (!localStorage.getItem('jwt_token')) localStorage.setItem('jwt_token', existingToken);
                if (!localStorage.getItem('token')) localStorage.setItem('token', existingToken);
                if (existingAid && !localStorage.getItem('aid')) localStorage.setItem('aid', existingAid);
                if (existingUser && !localStorage.getItem('username')) localStorage.setItem('username', existingUser);
              }
              document.cookie = 'ROYAL_TOKEN=' + existingToken + '; path=/; max-age=86400';
              document.cookie = 'jwt_token=' + existingToken + '; path=/; max-age=86400';
              document.cookie = 'token=' + existingToken + '; path=/; max-age=86400';
            } catch(e) {}
          }

          // 2. Layout & Banner optimizations
          function applyDisplayMods() {
            try {
              // Hide promo banners to free up massive screen space for odds
              var bannerStyleId = '__antigravity_banner_style__';
              var existingStyle = document.getElementById(bannerStyleId);
              if (noBanners) {
                if (!existingStyle) {
                  var style = document.createElement('style');
                  style.id = bannerStyleId;
                  style.innerHTML = '.carousel-root, [class*="carousel"], [class*="Carousel"], [class*="banner-container"], [class*="home-banner"], [class*="Banner"], [class*="slider"], [class*="deposit" i], [class*="withdraw" i], a[href*="deposit" i], a[href*="withdraw" i] { display: none !important; height: 0px !important; min-height: 0px !important; overflow: hidden !important; }';
                  document.head.appendChild(style);
                }
              } else if (existingStyle) {
                existingStyle.remove();
              }

              // Viewport scaling for Wide Markets view
              var meta = document.querySelector('meta[name="viewport"]');
              if (!meta) {
                meta = document.createElement('meta');
                meta.name = 'viewport';
                document.head.appendChild(meta);
              }
              if (isWide) {
                meta.content = 'width=1100, initial-scale=0.38, minimum-scale=0.25, maximum-scale=2.0, user-scalable=yes';
              }

              // Zoom density
              if (zoom && zoom !== 100) {
                document.body.style.zoom = (zoom / 100).toString();
              } else {
                document.body.style.zoom = '1';
              }
            } catch(e) {}
          }

          applyDisplayMods();
          document.addEventListener('DOMContentLoaded', applyDisplayMods);
          setTimeout(applyDisplayMods, 500);
          setTimeout(applyDisplayMods, 1500);

          // 3. Auth Token Bridge
          var lastReported = existingToken || '';

          function sendSyncToNative(token, aid, username, balance) {
            if (!token || token.length < 20 || (token === lastReported && !balance)) return;
            lastReported = token;
            var payload = JSON.stringify({
              type: 'REALTIME_AUTH_SYNC',
              token: token,
              aid: aid || '',
              username: username || '',
              balance: typeof balance === 'number' ? balance : undefined
            });
            try {
              if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                window.ReactNativeWebView.postMessage(payload);
              }
            } catch(e) {}
          }

          function scanForAuth() {
            try {
              var rawT = (window.sessionStorage && (sessionStorage.getItem('ROYAL_TOKEN') || sessionStorage.getItem('jwt_token') || sessionStorage.getItem('token'))) ||
                         (window.localStorage && (localStorage.getItem('ROYAL_TOKEN') || localStorage.getItem('jwt_token') || localStorage.getItem('token')));
              var t = rawT;
              if (t && typeof t === 'string') {
                if (t.startsWith('"') && t.endsWith('"')) {
                  try { t = JSON.parse(t); } catch(_) {}
                }
                if (t.startsWith('Bearer ')) {
                  t = t.slice(7).trim();
                }
              }

              var a = (window.sessionStorage && sessionStorage.getItem('aid')) ||
                      (window.localStorage && localStorage.getItem('aid')) || '';
              var u = (window.sessionStorage && sessionStorage.getItem('username')) ||
                      (window.localStorage && localStorage.getItem('username')) || '';
              var bal = undefined;

              try {
                var upd = localStorage.getItem('userProfileDetails');
                if (upd) {
                  var p = JSON.parse(upd);
                  if (p) {
                    if (p.memberCode) a = p.memberCode;
                    if (p.balance !== undefined) bal = Number(p.balance);
                    else if (p.mainBalance !== undefined) bal = Number(p.mainBalance);

                    var candidate = p.userName || p.loginName || p.mobile || p.memberCode;
                    if (candidate) {
                      candidate = String(candidate);
                      if (candidate.indexOf('.') !== -1) candidate = candidate.split('.').pop();
                      if (candidate.indexOf('91_') === 0) candidate = candidate.replace('91_', '');
                      u = candidate;
                    }
                  }
                }
              } catch(_) {}

              if (t && t.length > 20) {
                sendSyncToNative(t, a, u, bal);
              }
            } catch(e) {}
          }

          // Hook sessionStorage.setItem
          try {
            var origSessionSet = window.sessionStorage.setItem;
            window.sessionStorage.setItem = function(k, v) {
              origSessionSet.apply(this, arguments);
              if (k === 'ROYAL_TOKEN' || k === 'userProfileDetails' || k === 'jwt_token' || k === 'token' || k === 'aid' || k === 'username') {
                scanForAuth();
              }
            };
          } catch(e) {}

          // Hook localStorage.setItem
          try {
            var origLocalSet = window.localStorage.setItem;
            window.localStorage.setItem = function(k, v) {
              origLocalSet.apply(this, arguments);
              if (k === 'ROYAL_TOKEN' || k === 'userProfileDetails' || k === 'jwt_token' || k === 'token' || k === 'aid' || k === 'username') {
                scanForAuth();
              }
            };
          } catch(e) {}

          // Hook window.fetch to capture /account/.../balance responses dynamically
          try {
            if (window.fetch) {
              var origFetch = window.fetch;
              window.fetch = function() {
                var args = arguments;
                var url = args[0];
                var urlStr = typeof url === 'string' ? url : ((url && url.url) || '');
                var promise = origFetch.apply(this, args);
                if (urlStr && (urlStr.indexOf('/balance') !== -1 || urlStr.indexOf('/account/') !== -1 || urlStr.indexOf('/wallet/') !== -1)) {
                  promise.then(function(res) {
                    try {
                      var clone = res.clone();
                      clone.json().then(function(data) {
                        try {
                          var payload = data.result || data.data || data;
                          if (payload && typeof payload === 'object') {
                            var capturedBal = undefined;
                            if (payload.useBWallet && payload.bWallet && payload.bWallet.availBalance != null) {
                              capturedBal = Number(payload.bWallet.availBalance);
                            } else if (payload.useSWallet && payload.sWallet && payload.sWallet.availBalance != null) {
                              capturedBal = Number(payload.sWallet.availBalance);
                            } else if (payload.availBalance != null) {
                              capturedBal = Number(payload.availBalance);
                            } else if (payload.balance != null) {
                              capturedBal = Number(payload.balance);
                            } else if (payload.bWallet && payload.bWallet.availBalance != null) {
                              capturedBal = Number(payload.bWallet.availBalance);
                            } else if (payload.mainBalance != null) {
                              capturedBal = Number(payload.mainBalance);
                            }

                            if (capturedBal !== undefined && !isNaN(capturedBal)) {
                              var t = (window.sessionStorage && (sessionStorage.getItem('ROYAL_TOKEN') || sessionStorage.getItem('jwt_token'))) ||
                                      (window.localStorage && (localStorage.getItem('ROYAL_TOKEN') || localStorage.getItem('jwt_token')));
                              if (t) {
                                if (t.startsWith('"') && t.endsWith('"')) {
                                  try { t = JSON.parse(t); } catch(_) {}
                                }
                                if (t.startsWith('Bearer ')) t = t.slice(7).trim();
                              }
                              var a = (window.sessionStorage && sessionStorage.getItem('aid')) ||
                                      (window.localStorage && localStorage.getItem('aid')) || '';
                              var u = (window.sessionStorage && sessionStorage.getItem('username')) ||
                                      (window.localStorage && localStorage.getItem('username')) || '';
                              sendSyncToNative(t, a, u, capturedBal);
                            }
                          }
                        } catch(_) {}
                      }).catch(function() {});
                    } catch(_) {}
                  }).catch(function() {});
                }
                return promise;
              };
            }
          } catch(e) {}

          // Hook XHR to capture login requests
          try {
            var origOpen = XMLHttpRequest.prototype.open;
            var origSend = XMLHttpRequest.prototype.send;
            XMLHttpRequest.prototype.open = function(method, url) {
              this._url = url;
              return origOpen.apply(this, arguments);
            };
            XMLHttpRequest.prototype.send = function() {
              this.addEventListener('load', function() {
                if (this._url && (this._url.indexOf('login') !== -1 || this._url.indexOf('auth') !== -1 || this._url.indexOf('balance') !== -1)) {
                  setTimeout(scanForAuth, 250);
                }
              });
              return origSend.apply(this, arguments);
            };
          } catch(e) {}

          // Continuous background scan every 600ms
          setInterval(scanForAuth, 600);
          scanForAuth();
        } catch(err) {
          console.warn('Realtime bridge error:', err);
        }
      })();
      true;
    `;
  };

  const applyLiveDisplayMods = (wide: boolean, zoom: number, noBanners: boolean) => {
    if (!webViewRef.current) return;
    const script = `
      (function() {
        try {
          var bannerStyleId = '__antigravity_banner_style__';
          var existingStyle = document.getElementById(bannerStyleId);
          if (${noBanners ? 'true' : 'false'}) {
            if (!existingStyle) {
              var style = document.createElement('style');
              style.id = bannerStyleId;
              style.innerHTML = '.carousel-root, [class*="carousel"], [class*="Carousel"], [class*="banner-container"], [class*="home-banner"], [class*="Banner"], [class*="slider"], [class*="deposit" i], [class*="withdraw" i], a[href*="deposit" i], a[href*="withdraw" i] { display: none !important; height: 0px !important; min-height: 0px !important; overflow: hidden !important; }';
              document.head.appendChild(style);
            }
          } else if (existingStyle) {
            existingStyle.remove();
          }

          var meta = document.querySelector('meta[name="viewport"]');
          if (!meta) {
            meta = document.createElement('meta');
            meta.name = 'viewport';
            document.head.appendChild(meta);
          }
          if (${wide ? 'true' : 'false'}) {
            meta.content = 'width=1100, initial-scale=0.38, minimum-scale=0.25, maximum-scale=2.0, user-scalable=yes';
          } else {
            meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=2.0, user-scalable=yes';
          }

          document.body.style.zoom = (${zoom} / 100).toString();
        } catch(e) {}
      })();
      true;
    `;
    webViewRef.current.injectJavaScript(script);
  };

  const handleToggleWideView = () => {
    const next = !isWideView;
    setIsWideView(next);
    applyLiveDisplayMods(next, zoomLevel, hideBanners);
  };

  const handleCycleZoom = () => {
    let nextZoom = 100;
    if (zoomLevel === 100) nextZoom = 85;
    else if (zoomLevel === 85) nextZoom = 70;
    else nextZoom = 100;

    setZoomLevel(nextZoom);
    applyLiveDisplayMods(isWideView, nextZoom, hideBanners);
  };

  const handleToggleBanners = () => {
    const next = !hideBanners;
    setHideBanners(next);
    applyLiveDisplayMods(isWideView, zoomLevel, next);
  };

  const handleToggleBigScreen = () => {
    setIsBigScreen(!isBigScreen);
  };

  const handleWebViewMessage = (event: any) => {
    try {
      const rawData = event.nativeEvent?.data;
      if (!rawData) return;
      const parsed = JSON.parse(rawData);
      if (parsed.type === 'REALTIME_AUTH_SYNC' && parsed.token) {
        console.log('[RealtimeWebScreen] Captured login token from live web session!');
        botEngine.syncRealtimeSession({
          jwtToken: parsed.token,
          aid: parsed.aid,
          username: parsed.username,
          balance: parsed.balance,
        });
        setSyncStatus('Synced!');
        setTimeout(() => setSyncStatus(null), 3000);
      }
    } catch {
      // Non-JSON message from webview; safe to ignore
    }
  };

  const handleReload = () => {
    webViewRef.current?.reload();
  };

  const handleGoHome = () => {
    setCurrentUrl(DEFAULT_PORTAL_URL);
    webViewRef.current?.reload();
  };

  const handleManualSyncSession = () => {
    if (!wallet.jwtToken) {
      Alert.alert(
        'Log in on Fairplay Below',
        'Log in directly using the Fairplay login button below. Your session will automatically bridge to Auto-Mode with 0 logouts!',
        [{ text: 'OK' }]
      );
      return;
    }

    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(getBridgeScript());
      setSyncStatus('Synced!');
      setTimeout(() => setSyncStatus(null), 3000);
      Alert.alert(
        'Session Synchronized',
        `Active credentials for @${wallet.username || 'User'} synchronized. Both modes share the active session!`,
        [
          { text: 'Reload Page', onPress: () => webViewRef.current?.reload() },
          { text: 'Done', style: 'cancel' },
        ]
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Normal View: Ultra-Compact Single-Row Toolbar (Replaces all stacked headers!) */}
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

            <TouchableOpacity
              style={[styles.miniToolBtn, !canGoBack && styles.miniToolBtnDisabled]}
              onPress={() => webViewRef.current?.goBack()}
              disabled={!canGoBack}
              activeOpacity={0.7}
            >
              <Ionicons name="chevron-back" size={16} color={canGoBack ? '#f3f4f6' : '#6b7280'} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.miniToolBtn, !canGoForward && styles.miniToolBtnDisabled]}
              onPress={() => webViewRef.current?.goForward()}
              disabled={!canGoForward}
              activeOpacity={0.7}
            >
              <Ionicons name="chevron-forward" size={16} color={canGoForward ? '#f3f4f6' : '#6b7280'} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.miniToolBtn} onPress={handleReload} activeOpacity={0.7}>
              <Ionicons name="reload" size={15} color="#f3f4f6" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.miniToolBtn} onPress={handleGoHome} activeOpacity={0.7}>
              <Ionicons name="home-outline" size={15} color="#f3f4f6" />
            </TouchableOpacity>
          </View>

          {/* Center / Right: Screen Expansion & Market Density Controls */}
          <View style={styles.rightBarGroup}>
            {/* Wide Multi-Column Markets Toggle */}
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

            {/* Zoom / Density Toggle */}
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

            {/* Hide Ads / Promo Banners Toggle */}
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

            {/* Big Screen / Maximize Button */}
            <TouchableOpacity
              style={styles.bigScreenBtn}
              onPress={handleToggleBigScreen}
              activeOpacity={0.8}
            >
              <Ionicons name="scan-outline" size={13} color="#ffffff" />
              <Text style={styles.bigScreenBtnText}>BIG SCREEN</Text>
            </TouchableOpacity>

            {/* Sync Credentials */}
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

      {/* Embedded Native WebView Container */}
      <View style={styles.webViewWrapper}>
        <WebView
          ref={webViewRef}
          source={{ uri: currentUrl }}
          style={styles.webView}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          allowsBackForwardNavigationGestures={true}
          sharedCookiesEnabled={true}
          thirdPartyCookiesEnabled={true}
          allowsInlineMediaPlayback={true}
          cacheEnabled={true}
          scalesPageToFit={true}
          useWideViewPort={isWideView}
          userAgent={isWideView ? DESKTOP_USER_AGENT : MOBILE_USER_AGENT}
          injectedJavaScriptBeforeContentLoaded={getBridgeScript()}
          injectedJavaScript={getBridgeScript()}
          onMessage={handleWebViewMessage}
          onNavigationStateChange={(navState: any) => {
            setCanGoBack(navState.canGoBack);
            setCanGoForward(navState.canGoForward);
          }}
          renderLoading={() => (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingTitle}>Connecting to Fairplay Live...</Text>
              <Text style={styles.loadingSubtitle}>Optimizing layout to maximize visible betting markets...</Text>
            </View>
          )}
          renderError={(errorDomain?: string, errorCode?: number, errorDesc?: string) => (
            <View style={styles.errorContainer}>
              <Ionicons name="cloud-offline-outline" size={48} color="#ef4444" />
              <Text style={styles.errorTitle}>Connection Error ({errorCode})</Text>
              <Text style={styles.errorDesc}>{errorDesc || 'Unable to connect to fairplay1.ws'}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={handleReload}>
                <Ionicons name="refresh" size={16} color="#ffffff" style={{ marginRight: 6 }} />
                <Text style={styles.retryBtnText}>Retry Connection</Text>
              </TouchableOpacity>
            </View>
          )}
        />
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
  miniToolBtnDisabled: {
    opacity: 0.35,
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
  },
  webView: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#16100b',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 10,
  },
  loadingTitle: {
    color: '#f3f4f6',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  loadingSubtitle: {
    color: '#9ca3af',
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  errorContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#16100b',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    color: '#ef4444',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  errorDesc: {
    color: '#9ca3af',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
});

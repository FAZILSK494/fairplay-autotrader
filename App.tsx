import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, Alert, Vibration, Platform, StatusBar as NativeStatusBar } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from './src/theme/colors';
import { Header } from './src/components/Header';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { AutoStakeScreen } from './src/screens/AutoStakeScreen';
import { AutoCashoutScreen } from './src/screens/AutoCashoutScreen';
import { LiveMarketsScreen } from './src/screens/LiveMarketsScreen';
import { LogsScreen } from './src/screens/LogsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { RealtimeWebScreen } from './src/screens/RealtimeWebScreen';
import { botEngine } from './src/services/botEngine';
import { storageService } from './src/services/storage';
import { BetType, MarketCategory } from './src/types';

function MainApp() {
  const insets = useSafeAreaInsets();

  // Dynamic top padding to prevent overlap with status bar, clock, notch, camera cutouts, network & battery indicators
  const topPadding = Platform.select({
    android: Math.max(insets.top, NativeStatusBar.currentHeight || 28),
    ios: insets.top,
    default: 0,
  });

  // Dynamic bottom padding to elevate navigation items cleanly above Android gesture lines & iOS home pills
  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 8);

  const [activeTab, setActiveTab] = useState<'home' | 'sportsbook' | 'inplay' | 'autobot' | 'profile' | 'cashout' | 'logs'>('home');
  const [appMode, setAppMode] = useState<'AUTO' | 'REALTIME'>('AUTO');
  const [wallet, setWallet] = useState(botEngine.getWallet());
  const [positions, setPositions] = useState(botEngine.getPositions());
  const [rules, setRules] = useState(botEngine.getRules());
  const [logs, setLogs] = useState(botEngine.getLogs());
  const [isEngineActive, setIsEngineActive] = useState(botEngine.isEngineActive());

  const [prefill, setPrefill] = useState<{
    eventId?: string;
    marketId?: string;
    runnerId?: string;
    betType?: BetType;
    odds?: number;
    marketCategory?: MarketCategory;
    targetRuns?: number;
    runsCondition?: '<=' | '>=' | '==';
    goalsLine?: string;
  } | undefined>(undefined);

  useEffect(() => {
    (async () => {
      const savedMode = await storageService.getAppMode();
      setAppMode(savedMode);
      botEngine.setAppMode(savedMode);
    })();
  }, []);

  const handleToggleAppMode = (mode: 'AUTO' | 'REALTIME') => {
    setAppMode(mode);
    botEngine.setAppMode(mode);
    storageService.saveAppMode(mode);
  };

  useEffect(() => {
    // Subscribe to real-time updates from Bot Engine
    const unsubscribe = botEngine.subscribe(() => {
      setWallet({ ...botEngine.getWallet() });
      setPositions([...botEngine.getPositions()]);
      setRules([...botEngine.getRules()]);
      setLogs([...botEngine.getLogs()]);
      setIsEngineActive(botEngine.isEngineActive());
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const lastAlertedExpiryRef = useRef<boolean>(false);

  useEffect(() => {
    // Alert user immediately when session is terminated from another browser
    if (wallet.sessionExpired && !lastAlertedExpiryRef.current) {
      lastAlertedExpiryRef.current = true;

      // 1. Phone Vibration Alert (distinctive double-buzz alert pattern)
      try {
        Vibration.vibrate([0, 400, 200, 400]);
      } catch {
        // Ignored on unsupported devices
      }

      // 2. Desktop Web Notification (if running in browser)
      try {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            new Notification('⚠️ MacBook365 Session Terminated', {
              body: 'You were logged out because your account was opened in another browser. Auto-trading paused.',
            });
          } else if (Notification.permission === 'default') {
            Notification.requestPermission();
          }
        }
      } catch {
        // Ignored if notifications blocked
      }

      // 3. High-Priority Native Alert Dialog
      Alert.alert(
        '⚠️ Session Terminated / Auto-Logged Out',
        'Your MacBook365 account was opened in another browser or tab. The previous session has been logged out.\n\nAuto-trading has been PAUSED to protect your account. Please log in again to resume.',
        [
          { text: 'Dismiss', style: 'cancel' },
          { 
            text: 'Re-Login Now', 
            onPress: () => {
              botEngine.dismissSessionExpired();
              setActiveTab('profile');
            } 
          }
        ]
      );
    } else if (!wallet.sessionExpired) {
      lastAlertedExpiryRef.current = false;
    }
  }, [wallet.sessionExpired]);

  const handleSelectOddsPrefill = (data: {
    eventId: string;
    marketId: string;
    runnerId: string;
    betType: BetType;
    odds: number;
    marketCategory?: MarketCategory;
    targetRuns?: number;
    runsCondition?: '<=' | '>=' | '==';
    goalsLine?: string;
  }) => {
    setPrefill(data);
    setActiveTab('autobot');
  };

  return (
    <View style={[styles.container, { paddingTop: appMode === 'REALTIME' ? 0 : topPadding }]}>
      <StatusBar style="light" />
      
      {/* Top Authentic MacBook365 Header (only shown in AUTO-MODE to maximize screen real estate!) */}
      {appMode === 'AUTO' && (
        <Header
          wallet={wallet}
          isEngineActive={isEngineActive}
          onToggleEngine={() => botEngine.setEngineActive(!isEngineActive)}
          onEmergencyCashout={() => botEngine.emergencyCashoutAll()}
          onToggleSimMode={() => botEngine.setSimulationMode(!wallet.isSimulationMode)}
          onMenuPress={() => setActiveTab('profile')}
          appMode={appMode}
          onToggleAppMode={handleToggleAppMode}
        />
      )}

      {appMode === 'REALTIME' ? (
        <RealtimeWebScreen
          onSwitchMode={handleToggleAppMode}
          wallet={wallet}
          positions={positions}
          rules={rules}
          isEngineActive={isEngineActive}
          onEmergencyCashout={() => botEngine.emergencyCashoutAll()}
          topInset={topPadding}
        />
      ) : (
        <>
          {/* Prominent Session Termination / Auto-Logout Banner */}
          {wallet.sessionExpired && (
            <View style={styles.sessionAlertBanner}>
              <Ionicons name="warning" size={20} color="#fca5a5" style={{ marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionAlertTitle}>
                  SESSION TERMINATED (AUTO-LOGGED OUT)
                </Text>
                <Text style={styles.sessionAlertText}>
                  MacBook365 logged you out because your account was opened in another browser. Auto-trading is paused.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.sessionAlertBtn}
                onPress={() => {
                  botEngine.dismissSessionExpired();
                  setActiveTab('profile');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.sessionAlertBtnText}>RE-LOGIN</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Main Tab Screen Content */}
          <View style={styles.mainContent}>
            {activeTab === 'home' && (
              <DashboardScreen
                onNavigateTab={(tab: string) => {
                  if (tab === 'markets') setActiveTab('inplay');
                  else if (tab === 'autostake') setActiveTab('autobot');
                  else setActiveTab(tab as any);
                }}
                positions={positions}
                rules={rules}
                logs={logs}
                events={botEngine.getEvents()}
                onSelectOddsPrefill={handleSelectOddsPrefill}
              />
            )}

            {activeTab === 'sportsbook' && (
              <LiveMarketsScreen 
                onSelectOddsPrefill={handleSelectOddsPrefill} 
                onNavigateTab={(tab: string) => {
                  if (tab === 'autostake') setActiveTab('autobot');
                  else setActiveTab(tab as any);
                }}
              />
            )}

            {activeTab === 'inplay' && (
              <LiveMarketsScreen 
                onSelectOddsPrefill={handleSelectOddsPrefill} 
                onNavigateTab={(tab: string) => {
                  if (tab === 'autostake') setActiveTab('autobot');
                  else setActiveTab(tab as any);
                }}
              />
            )}

            {activeTab === 'autobot' && (
              <AutoStakeScreen
                onSuccess={() => {
                  setPrefill(undefined);
                }}
                onNavigateTab={(tab: string) => {
                  if (tab === 'markets') setActiveTab('inplay');
                  else setActiveTab(tab as any);
                }}
                initialPrefill={prefill}
              />
            )}

            {activeTab === 'cashout' && (
              <AutoCashoutScreen positions={positions} />
            )}

            {activeTab === 'logs' && (
              <LogsScreen logs={logs} />
            )}

            {activeTab === 'profile' && (
              <SettingsScreen wallet={wallet} />
            )}
          </View>

          {/* Bottom MacBook365 Navigation Bar (Matching Screenshot 1-to-1) */}
          <View style={[styles.bottomNav, { paddingBottom: bottomPadding }]}>
            {/* 1. Sportsbook */}
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => setActiveTab('sportsbook')}
              activeOpacity={0.8}
            >
              <Ionicons
                name="baseball-outline"
                size={18}
                color={activeTab === 'sportsbook' ? Colors.accent : '#9e8f82'}
              />
              <Text style={[styles.navText, activeTab === 'sportsbook' && styles.navTextActive]}>
                Sportsbook
              </Text>
            </TouchableOpacity>

            {/* 2. InPlay */}
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => setActiveTab('inplay')}
              activeOpacity={0.8}
            >
              <Ionicons
                name="radio-outline"
                size={18}
                color={activeTab === 'inplay' ? Colors.accent : '#9e8f82'}
              />
              <Text style={[styles.navText, activeTab === 'inplay' && styles.navTextActive]}>
                InPlay
              </Text>
            </TouchableOpacity>

            {/* 3. Home (Active Amber Rounded Pill Frame) */}
            <TouchableOpacity
              style={styles.homeNavItem}
              onPress={() => setActiveTab('home')}
              activeOpacity={0.8}
            >
              <View style={[styles.homePill, activeTab === 'home' && styles.homePillActive]}>
                <Ionicons
                  name="home"
                  size={18}
                  color={activeTab === 'home' ? '#f59e0b' : '#9e8f82'}
                />
              </View>
              <Text style={[styles.navText, activeTab === 'home' && styles.navTextActive]}>
                Home
              </Text>
            </TouchableOpacity>

            {/* 4. Auto-Bot / Casino Engine */}
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => setActiveTab('autobot')}
              activeOpacity={0.8}
            >
              <View>
                <Ionicons
                  name="flash-outline"
                  size={18}
                  color={activeTab === 'autobot' ? Colors.accent : '#9e8f82'}
                />
                {rules.filter((r) => r.enabled).length > 0 && (
                  <View style={styles.badgeDot} />
                )}
              </View>
              <Text style={[styles.navText, activeTab === 'autobot' && styles.navTextActive]}>
                Auto-Bot
              </Text>
            </TouchableOpacity>

            {/* 5. Profile / Settings */}
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => setActiveTab('profile')}
              activeOpacity={0.8}
            >
              <Ionicons
                name="person-outline"
                size={18}
                color={activeTab === 'profile' ? Colors.accent : '#9e8f82'}
              />
              <Text style={[styles.navText, activeTab === 'profile' && styles.navTextActive]}>
                Profile
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#120d09',
  },
  mainContent: {
    flex: 1,
  },
  sessionAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7f1d1d',
    borderBottomWidth: 1.5,
    borderBottomColor: '#b91c1c',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sessionAlertTitle: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  sessionAlertText: {
    color: '#fecaca',
    fontSize: 9,
    marginTop: 2,
    lineHeight: 12,
  },
  sessionAlertBtn: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    marginLeft: 8,
  },
  sessionAlertBtnText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
  },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#16100b',
    borderTopWidth: 1,
    borderTopColor: '#2b1f16',
    paddingTop: 8,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  homeNavItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  homePill: {
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 8,
  },
  homePillActive: {
    borderWidth: 1.5,
    borderColor: '#e06c28',
    backgroundColor: '#26160d',
  },
  navText: {
    color: '#9e8f82',
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 2,
  },
  navTextActive: {
    color: '#f59e0b',
    fontWeight: '800',
  },
  badgeDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ea580c',
  },
});

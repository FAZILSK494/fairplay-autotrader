import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserWallet } from '../types';

interface HeaderProps {
  wallet: UserWallet;
  isEngineActive: boolean;
  onToggleEngine: () => void;
  onEmergencyCashout: () => void;
  onToggleSimMode: () => void;
  onMenuPress?: () => void;
  appMode?: 'AUTO' | 'REALTIME';
  onToggleAppMode?: (mode: 'AUTO' | 'REALTIME') => void;
}

export const Header: React.FC<HeaderProps> = ({
  wallet,
  isEngineActive,
  onToggleEngine,
  onEmergencyCashout,
  onToggleSimMode,
  onMenuPress,
  appMode = 'AUTO',
  onToggleAppMode,
}) => {
  const rawUser = wallet.username ? wallet.username.trim() : '';
  let cleanUser = rawUser;
  if (cleanUser.includes('.')) cleanUser = cleanUser.split('.').pop() || cleanUser;
  if (cleanUser.startsWith('91_')) cleanUser = cleanUser.replace('91_', '');
  if (cleanUser.startsWith('user_')) cleanUser = cleanUser.replace('user_', '');

  const displayUsername = wallet.isLoggedIn && cleanUser
    ? cleanUser.toUpperCase()
    : (wallet.isSimulationMode ? 'DEMO SIMULATOR' : 'NOT LOGGED IN');

  const formattedBal = wallet.isLoggedIn || wallet.isSimulationMode
    ? (wallet.balance || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : '--';

  const formattedExp = (wallet.exposure || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <View style={styles.container}>
      {/* Top Fairplay Navbar */}
      <View style={styles.topRow}>
        {/* Left: Hamburger + FAIRPLAY Logo */}
        <View style={styles.leftSection}>
          <TouchableOpacity 
            style={styles.hamburgerBtn}
            onPress={onMenuPress}
            activeOpacity={0.8}
          >
            <View style={styles.hamburgerBar} />
            <View style={styles.hamburgerBar} />
            <View style={styles.hamburgerBar} />
          </TouchableOpacity>

          <View style={styles.logoRow}>
            <Text style={[styles.logoText, { color: '#ffb80c', fontWeight: '900' }]}>FAIR</Text>
            <Text style={[styles.logoText, { color: '#ffffff', fontWeight: '900' }]}>PLAY</Text>
          </View>
        </View>

        {/* Right: User Account Summary Box */}
        <View style={styles.accountBox}>
          <View style={styles.accountRowTop}>
            <Text style={styles.usernameText} numberOfLines={1}>
              {displayUsername}
            </Text>
            <Text style={styles.balText}>
              Bal <Text style={styles.balNumber}>{formattedBal}</Text>
            </Text>
          </View>
          <View style={styles.accountRowBottom}>
            <Text style={styles.bonusText}>Bonus 0.00</Text>
            <Text style={styles.expText}>
              Exp <Text style={styles.expNumber}>{formattedExp}</Text>
            </Text>
          </View>
        </View>
      </View>

      {/* Primary Mode Switcher: AUTO-MODE (Bot) vs REALTIME MODE (Live Site) */}
      {onToggleAppMode && (
        <View style={styles.modeSwitcherContainer}>
          <TouchableOpacity
            style={[styles.modeTab, appMode === 'AUTO' && styles.modeTabActive]}
            onPress={() => onToggleAppMode('AUTO')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="flash"
              size={13}
              color={appMode === 'AUTO' ? '#111827' : '#9ca3af'}
            />
            <Text
              style={[
                styles.modeTabText,
                appMode === 'AUTO' && styles.modeTabTextActive,
              ]}
            >
              ⚡ AUTO-MODE
            </Text>
            {appMode === 'AUTO' && <View style={styles.activePillDot} />}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modeTab,
              appMode === 'REALTIME' && styles.modeTabRealtimeActive,
            ]}
            onPress={() => onToggleAppMode('REALTIME')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="globe"
              size={13}
              color={appMode === 'REALTIME' ? '#ffffff' : '#9ca3af'}
            />
            <Text
              style={[
                styles.modeTabText,
                appMode === 'REALTIME' && styles.modeTabTextRealtimeActive,
              ]}
            >
              🌐 REALTIME MODE
            </Text>
            {appMode === 'REALTIME' && (
              <View style={[styles.activePillDot, { backgroundColor: '#ffffff' }]} />
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* AutoTrader Bot Engine Control Strip */}
      <View style={styles.engineStrip}>
        <TouchableOpacity 
          style={[styles.engineStatusBadge, isEngineActive ? styles.engineActive : styles.enginePaused]}
          onPress={onToggleEngine}
          activeOpacity={0.8}
        >
          <View style={[styles.pulseDot, { backgroundColor: isEngineActive ? Colors.profit : Colors.warning }]} />
          <Text style={[styles.engineStatusText, { color: isEngineActive ? Colors.profit : Colors.warning }]}>
            {isEngineActive ? 'AUTOTRADER ACTIVE' : 'BOT PAUSED'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.simBadge} 
          onPress={onToggleSimMode}
          activeOpacity={0.8}
        >
          <Text style={styles.simBadgeText}>
            {wallet.isSimulationMode ? 'DEMO PAPER MODE' : 'LIVE FAIRPLAY'}
          </Text>
        </TouchableOpacity>

        {wallet.exposure > 0 && (
          <TouchableOpacity 
            style={styles.emergencyBtn} 
            onPress={onEmergencyCashout}
            activeOpacity={0.8}
          >
            <Ionicons name="shield" size={11} color="#ffffff" />
            <Text style={styles.emergencyText}>PANIC CASHOUT</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#16100b',
    borderBottomWidth: 1,
    borderBottomColor: '#2b1f16',
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hamburgerBtn: {
    width: 32,
    height: 30,
    backgroundColor: '#e67324',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 7,
    gap: 3.5,
  },
  hamburgerBar: {
    width: '100%',
    height: 2.5,
    backgroundColor: '#26170d',
    borderRadius: 2,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoText: {
    color: '#ffcc00',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.5,
    textShadowColor: 'rgba(255, 180, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  tennisBall: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#d8e520',
    borderWidth: 1.5,
    borderColor: '#b2c010',
    marginHorizontal: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  tennisLine1: {
    position: 'absolute',
    width: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 1,
    borderColor: '#ffffff',
    left: -7,
  },
  tennisLine2: {
    position: 'absolute',
    width: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 1,
    borderColor: '#ffffff',
    right: -7,
  },
  accountBox: {
    backgroundColor: '#211812',
    borderWidth: 1,
    borderColor: '#38281d',
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 8,
    minWidth: 160,
  },
  accountRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  usernameText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    maxWidth: 80,
  },
  balText: {
    color: '#9e9185',
    fontSize: 10,
    fontWeight: '600',
  },
  balNumber: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 11,
  },
  accountRowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
  },
  bonusText: {
    color: '#8a7d72',
    fontSize: 9.5,
    fontWeight: '600',
  },
  expText: {
    color: '#8a7d72',
    fontSize: 9.5,
    fontWeight: '600',
  },
  expNumber: {
    color: '#ffffff',
    fontWeight: '700',
  },
  engineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1b140f',
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#2d1f17',
  },
  engineStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderRadius: 4,
  },
  engineActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
  },
  enginePaused: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  engineStatusText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  simBadge: {
    backgroundColor: '#261b14',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#3a2a1f',
  },
  simBadgeText: {
    color: '#c4b5a7',
    fontSize: 9,
    fontWeight: '700',
  },
  emergencyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dc2626',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 4,
    gap: 3,
  },
  emergencyText: {
    color: '#ffffff',
    fontSize: 8.5,
    fontWeight: '800',
  },
  modeSwitcherContainer: {
    flexDirection: 'row',
    backgroundColor: '#0c0805',
    marginHorizontal: 0,
    marginTop: 4,
    marginBottom: 6,
    borderRadius: 8,
    padding: 3,
    borderWidth: 1,
    borderColor: '#261b11',
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 6,
    gap: 6,
  },
  modeTabActive: {
    backgroundColor: '#f59e0b',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 2,
  },
  modeTabRealtimeActive: {
    backgroundColor: '#059669',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 2,
  },
  modeTabText: {
    color: '#9ca3af',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  modeTabTextActive: {
    color: '#111827',
    fontWeight: '800',
  },
  modeTabTextRealtimeActive: {
    color: '#ffffff',
    fontWeight: '800',
  },
  activePillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#111827',
  },
});

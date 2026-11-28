import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Switch, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { botEngine } from '../services/botEngine';
import { fairplayApi, safeBase64Decode, decodeJwtPayload, cleanJwtToken, buildFairplayUserProfileDetails } from '../services/fairplayApi';
import { telegramService } from '../services/telegramService';
import { soundService } from '../services/soundService';
import { storageService, defaultProRiskGuardsConfig } from '../services/storage';
import { UserWallet, TelegramConfig, SoundConfig, ProRiskGuardsConfig, StealthTrafficConfig, EngineStatus } from '../types';

interface SettingsScreenProps {
  wallet: UserWallet;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ wallet }) => {
  const [username, setUsername] = useState(wallet.username || '');
  const [password, setPassword] = useState('');
  const [rememberCredentials, setRememberCredentials] = useState(true);
  const [credentialsError, setCredentialsError] = useState<string | null>(null);
  const [credentialsSuccess, setCredentialsSuccess] = useState<string | null>(null);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [hasSavedCredentials, setHasSavedCredentials] = useState(false);
  const [jwtToken, setJwtToken] = useState(wallet.jwtToken || '');
  const [isConnecting, setIsConnecting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Telegram Config State
  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig>(telegramService.getConfig());
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState<string | null>(null);

  // Sound Config State
  const [soundConfig, setSoundConfig] = useState<SoundConfig>(soundService.getConfig());

  // Pro Risk Guards Config State
  const [proGuards, setProGuards] = useState<ProRiskGuardsConfig>(defaultProRiskGuardsConfig);

  // Stealth Traffic & Anti-Detection State
  const [stealthConfig, setStealthConfig] = useState<StealthTrafficConfig>(botEngine.getStealthConfig());
  const [engineStatus, setEngineStatus] = useState<EngineStatus>(botEngine.getEngineStatus());

  // Polling Custom & Random Range States
  const [customSecInput, setCustomSecInput] = useState<string>(
    ((botEngine.getStealthConfig().pollIntervalMs || 5000) / 1000).toString()
  );
  const [randomMinInput, setRandomMinInput] = useState<string>(
    (((botEngine.getStealthConfig().randomIntervalMinMs ?? 3000)) / 1000).toString()
  );
  const [randomMaxInput, setRandomMaxInput] = useState<string>(
    (((botEngine.getStealthConfig().randomIntervalMaxMs ?? 10000)) / 1000).toString()
  );
  const [customSecToast, setCustomSecToast] = useState<string | null>(null);

  const showNotificationAlert = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      try {
        window.alert(`${title}\n\n${message}`);
      } catch {
        alert(`${title}\n\n${message}`);
      }
    } else {
      Alert.alert(title, message, [{ text: 'OK' }]);
    }
  };

  useEffect(() => {
    (async () => {
      // Load saved credentials
      const savedCreds = await storageService.getSavedCredentials();
      if (savedCreds.username) {
        setUsername(savedCreds.username);
        if (savedCreds.password) {
          setPassword(savedCreds.password);
        }
        setRememberCredentials(savedCreds.rememberCredentials ?? true);
        setHasSavedCredentials(true);
      }

      const tc = telegramService.getConfig();
      setTelegramConfig(tc);
      const sc = soundService.getConfig();
      setSoundConfig(sc);
      const pg = await storageService.getProRiskGuardsConfig();
      setProGuards(pg);
      const st = botEngine.getStealthConfig();
      setStealthConfig(st);
      setCustomSecInput((st.pollIntervalMs / 1000).toString());
      setRandomMinInput(((st.randomIntervalMinMs ?? 3000) / 1000).toString());
      setRandomMaxInput(((st.randomIntervalMaxMs ?? 10000) / 1000).toString());
      setEngineStatus(botEngine.getEngineStatus());
    })();

    const unsub = botEngine.subscribe(() => {
      const cfg = botEngine.getStealthConfig();
      setStealthConfig(cfg);
      setEngineStatus(botEngine.getEngineStatus());
    });

    return () => {
      unsub();
    };
  }, []);

  const handleUpdateStealthConfig = async (updated: Partial<StealthTrafficConfig>) => {
    const next = { ...stealthConfig, ...updated };
    setStealthConfig(next);
    await botEngine.setStealthConfig(updated);
  };

  const handleStepCustomSec = (delta: number) => {
    const cur = parseFloat(customSecInput) || (stealthConfig.pollIntervalMs / 1000) || 5;
    const nextVal = Math.max(1, Math.round((cur + delta) * 10) / 10);
    setCustomSecInput(nextVal.toString());
    handleUpdateStealthConfig({ pollIntervalMs: Math.round(nextVal * 1000), randomIntervalEnabled: false });
    setCustomSecToast(`✅ Saved: Polling set to ${nextVal}s`);
    setTimeout(() => setCustomSecToast(null), 3500);
  };

  const handleApplyCustomSec = () => {
    const val = parseFloat(customSecInput);
    if (!isNaN(val) && val >= 0.5) {
      const ms = Math.round(val * 1000);
      handleUpdateStealthConfig({ pollIntervalMs: ms, randomIntervalEnabled: false });
      setCustomSecToast(`✅ Saved: Polling set to ${val}s`);
      setTimeout(() => setCustomSecToast(null), 3500);
    }
  };

  const handleApplyRandomRange = (minSec?: number, maxSec?: number) => {
    const minVal = minSec !== undefined ? minSec : parseFloat(randomMinInput);
    const maxVal = maxSec !== undefined ? maxSec : parseFloat(randomMaxInput);
    if (!isNaN(minVal) && !isNaN(maxVal) && minVal >= 1 && maxVal > minVal) {
      if (minSec !== undefined) setRandomMinInput(minSec.toString());
      if (maxSec !== undefined) setRandomMaxInput(maxSec.toString());
      handleUpdateStealthConfig({
        randomIntervalMinMs: Math.round(minVal * 1000),
        randomIntervalMaxMs: Math.round(maxVal * 1000),
        randomIntervalEnabled: true,
      });
      setCustomSecToast(`🎲 Auto-Random range saved: ${minVal}s to ${maxVal}s`);
      setTimeout(() => setCustomSecToast(null), 3500);
    }
  };

  const handleUpdateProGuards = async (updated: Partial<ProRiskGuardsConfig>) => {
    const next = { ...proGuards, ...updated };
    setProGuards(next);
    await storageService.saveProRiskGuardsConfig(next);
    await botEngine.setProGuards(next);
  };

  const handleSaveTelegram = async () => {
    await telegramService.setConfig(telegramConfig);
    setTelegramStatus('Telegram notification settings saved successfully!');
    setTimeout(() => setTelegramStatus(null), 4000);
  };

  const handleTestTelegram = async () => {
    setIsTestingTelegram(true);
    setTelegramStatus('Sending test message to Telegram...');
    await telegramService.setConfig(telegramConfig);
    const res = await telegramService.sendTestNotification();
    setIsTestingTelegram(false);
    if (res.success) {
      setTelegramStatus('Test message sent successfully! Check your Telegram chat.');
    } else {
      setTelegramStatus('Telegram Error: ' + (res.error || 'Failed to send message. Please check Bot Token and Chat ID.'));
    }
  };

  const handleUpdateSound = async (updated: Partial<SoundConfig>) => {
    const next = { ...soundConfig, ...updated };
    setSoundConfig(next);
    await soundService.setConfig(next);
  };

  const handleOneTapDemoLogin = async () => {
    setIsConnecting(true);
    setStatusMessage('Authenticating official demo session with api.king18.co...');

    const res = await fairplayApi.loginDemo();
    setIsConnecting(false);

    if (res.success && res.token) {
      const aid = res.aid || 'demo_user';
      const demoUser = res.username || 'DemoUser';

      // Fetch live wallet balance
      const balanceRes = await fairplayApi.getBalance(aid, res.token);
      
      // If fresh demo account starts at ₹0, prefill ₹25,000 demo bankroll for testing
      const liveBal = balanceRes.balance > 0 ? balanceRes.balance : 25000;
      const liveAvail = balanceRes.availableBalance > 0 ? balanceRes.availableBalance : 25000;

      botEngine.updateWallet({
        username: demoUser,
        jwtToken: res.token,
        aid,
        isLoggedIn: true,
        sessionExpired: false,
        sessionExpiredReason: undefined,
        balance: liveBal,
        availableBalance: liveAvail,
        exposure: balanceRes.exposure || 0,
        isSimulationMode: true,
      });

      setUsername(demoUser);
      setJwtToken(res.token);
      setStatusMessage(`Connected via Fairplay Demo account: @${demoUser}! Active token loaded.`);
    } else {
      setStatusMessage('Demo login error: ' + (res.error || 'Failed to connect to demo account'));
    }
  };

  const handleConnectWithCredentials = async () => {
    setCredentialsError(null);
    setCredentialsSuccess(null);

    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (!cleanUser || !cleanPass) {
      const err = 'Please enter both your Fairplay Mobile Number / Username and Password.';
      setCredentialsError(err);
      showNotificationAlert('Missing Credentials', err);
      return;
    }

    botEngine.dismissSessionExpired();
    setIsConnecting(true);
    setStatusMessage('Authenticating with Fairplay...');

    try {
      const res = await fairplayApi.login(cleanUser, cleanPass);
      setIsConnecting(false);

      const rawToken = res.token || (typeof res.data === 'string' ? res.data : (res.data?.token || res.data?.jwt_token));
      const token = cleanJwtToken(rawToken);

      if (res.success && token) {
        let aid = res.memberCode || ('user_' + cleanUser);
        const cleanUserDisplay = res.username || cleanUser;

        // Auto-save credentials if remember toggle is checked
        if (rememberCredentials) {
          await storageService.saveCredentials({
            username: cleanUser,
            password: cleanPass,
            rememberCredentials: true,
          });
          setHasSavedCredentials(true);
        } else {
          await storageService.clearSavedCredentials();
          setHasSavedCredentials(false);
        }

        setStatusMessage('Syncing live wallet balance...');

        // Fetch real balance from Fairplay wallet
        const balanceRes = await fairplayApi.getBalance(aid, token);
        const realBal = balanceRes.success
          ? balanceRes.balance
          : (res.balance || botEngine.getWallet().balance || 0);
        const realExp = balanceRes.success
          ? (balanceRes.exposure || 0)
          : (botEngine.getWallet().exposure || 0);
        const realAvail = balanceRes.success
          ? balanceRes.availableBalance
          : Math.max(0, realBal - realExp);

        botEngine.updateWallet({
          username: cleanUserDisplay,
          jwtToken: token,
          aid,
          fairplayProfile: res.userProfileDetails || buildFairplayUserProfileDetails(res.data?.result, token, aid, cleanUserDisplay),
          isLoggedIn: true,
          sessionExpired: false,
          sessionExpiredReason: undefined,
          balance: realBal,
          availableBalance: realAvail,
          exposure: realExp,
          isSimulationMode: false,
        });
        setJwtToken(token);

        botEngine.fetchRealLiveEvents();

        const successMsg = `Connected successfully! Welcome @${cleanUserDisplay}. Real balance: ₹${realBal.toLocaleString('en-IN')}`;
        setStatusMessage(successMsg);
        setCredentialsSuccess(successMsg);
        showNotificationAlert('Login Successful', `Authenticated as @${cleanUserDisplay}\nLive Balance: ₹${realBal.toLocaleString('en-IN')}`);
      } else {
        const errorMsg = res.error || 'Login failed. Invalid credentials or rejected by Fairplay.';
        setCredentialsError(errorMsg);
        setStatusMessage('Error: ' + errorMsg);
        showNotificationAlert('Login Failed', errorMsg);
      }
    } catch (err: any) {
      setIsConnecting(false);
      const errorMsg = err.message || 'Authentication error. Please check your network connection.';
      setCredentialsError(errorMsg);
      setStatusMessage('Error: ' + errorMsg);
      showNotificationAlert('Login Error', errorMsg);
    }
  };

  const handleSaveCredentialsOnly = async () => {
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (!cleanUser) {
      const err = 'Please enter your Mobile Number or Username to save.';
      setCredentialsError(err);
      showNotificationAlert('Cannot Save', err);
      return;
    }

    await storageService.saveCredentials({
      username: cleanUser,
      password: cleanPass,
      rememberCredentials: true,
    });
    setRememberCredentials(true);
    setHasSavedCredentials(true);
    setCredentialsError(null);
    setCredentialsSuccess('Credentials saved on device! Auto-fill enabled for future logins.');
    showNotificationAlert('Credentials Saved', 'Username and password have been saved securely on this device.');
  };

  const handleClearCredentials = async () => {
    await storageService.clearSavedCredentials();
    setUsername('');
    setPassword('');
    setHasSavedCredentials(false);
    setCredentialsError(null);
    setCredentialsSuccess('Saved credentials have been removed from this device.');
    showNotificationAlert('Cleared', 'Saved credentials have been cleared.');
  };

  const handleSaveDirectToken = async () => {
    if (!jwtToken) {
      alert('Please enter a valid JWT token');
      return;
    }

    let token = jwtToken.trim();
    if (token.startsWith('"') && token.endsWith('"')) {
      try { token = JSON.parse(token); } catch {}
    }
    if (token.startsWith('Bearer ')) {
      token = token.slice(7).trim();
    }

    let aid = wallet.aid || '';
    let extractedUser = wallet.username || '';
    let extractedBal = 0;
    const decoded = decodeJwtPayload(token);
    if (decoded) {
      if (decoded.memberCode) aid = decoded.memberCode;
      else if (decoded.loginName) aid = decoded.loginName;
      if (decoded.loginName && !extractedUser) {
        let ln = decoded.loginName;
        if (ln.startsWith('b') && ln.includes('.')) ln = ln.slice(ln.indexOf('.') + 1);
        if (ln.startsWith('91_')) ln = ln.slice(3);
        extractedUser = ln;
      }
      if (decoded.balance != null) extractedBal = Number(decoded.balance);
    }

    const balanceRes = await fairplayApi.getBalance(aid, token);
    const finalBal = balanceRes.success ? balanceRes.balance : (extractedBal || botEngine.getWallet().balance || 0);
    const finalAvail = balanceRes.success ? balanceRes.availableBalance : (extractedBal || botEngine.getWallet().availableBalance || 0);

    botEngine.updateWallet({
      jwtToken: token,
      aid,
      username: extractedUser || wallet.username,
      fairplayProfile: buildFairplayUserProfileDetails(undefined, token, aid, extractedUser || wallet.username),
      balance: finalBal,
      availableBalance: finalAvail,
      exposure: balanceRes.exposure || 0,
      isLoggedIn: true,
      sessionExpired: false,
      sessionExpiredReason: undefined,
      isSimulationMode: false,
    });

    botEngine.fetchRealLiveEvents();
    setStatusMessage('JWT Token saved. Real money trading enabled.');
  };

  const handleResetDemo = () => {
    botEngine.updateWallet({
      balance: 25000,
      availableBalance: 25000,
      exposure: 0,
      isSimulationMode: true,
    });
    setStatusMessage('Demo virtual bankroll reset to ₹25,000.');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Ionicons name="settings-sharp" size={20} color={Colors.primary} />
        <View style={styles.headerTitles}>
          <Text style={styles.title}>EXCHANGE CONNECTION & SETTINGS</Text>
          <Text style={styles.subtitle}>Configure Fairplay API & Trading Parameters</Text>
        </View>
      </View>

      {/* Connection Status Box */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>CONNECTION STATUS</Text>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: wallet.isLoggedIn ? Colors.profit : Colors.warning }]} />
          <Text style={styles.statusText}>
            {wallet.isLoggedIn ? `Authenticated as @${wallet.username}` : (wallet.isSimulationMode && wallet.username ? `Demo Simulator (@${wallet.username})` : 'Not Logged In (Please log in below)')}
          </Text>
        </View>

        {wallet.sessionExpired && (
          <View style={[styles.alertBox, { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.4)' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
              <Ionicons name="warning" size={16} color="#ef4444" style={{ marginRight: 6 }} />
              <Text style={{ color: '#ef4444', fontWeight: '800', fontSize: 11 }}>SESSION INVALIDATED</Text>
            </View>
            <Text style={[styles.alertText, { color: '#fca5a5' }]}>
              {wallet.sessionExpiredReason || 'You were logged out because your Fairplay account was opened in another browser or tab. Please log in below to resume live auto-trading.'}
            </Text>
          </View>
        )}

        {statusMessage && (
          <View style={styles.alertBox}>
            <Text style={styles.alertText}>{statusMessage}</Text>
          </View>
        )}

        {/* 1-Tap Simulation Test for Auto-Logout Notification */}
        <TouchableOpacity
          style={styles.testAlertBtn}
          onPress={() => {
            botEngine.handleSessionExpired('Simulated Test: Logged out because account opened in another browser.');
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="notifications" size={13} color="#f59e0b" />
          <Text style={styles.testAlertBtnText}>🧪 TEST AUTO-LOGOUT NOTIFICATION</Text>
        </TouchableOpacity>
      </View>

      {/* 1-Tap Demo Login from Fairplay Exchange */}
      <View style={[styles.card, styles.demoCard]}>
        <View style={styles.demoHeaderRow}>
          <Ionicons name="flash" size={18} color={Colors.accent} />
          <Text style={[styles.sectionHeader, { color: Colors.accent, marginBottom: 0 }]}>
            1-TAP DEMO LOGIN (FAIRPLAY SIMULATOR)
          </Text>
        </View>
        <Text style={styles.sectionDesc}>
          Instantly authenticate with Fairplay simulator session. Test auto-staking, real session runs, and live exchange cashout with zero risk.
        </Text>

        <TouchableOpacity 
          style={styles.demoLoginBtn}
          onPress={handleOneTapDemoLogin}
          disabled={isConnecting}
        >
          <Ionicons name="sparkles" size={16} color="#000" />
          <Text style={styles.demoLoginBtnText}>
            {isConnecting ? 'CONNECTING DEMO SESSION...' : 'CONNECT WITH 1-TAP DEMO LOGIN'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Fairplay Credentials Login */}
      <View style={styles.card}>
        <View style={styles.credsHeaderRow}>
          <Text style={[styles.sectionHeader, { marginBottom: 0 }]}>FAIRPLAY1.WS CREDENTIALS</Text>
          {hasSavedCredentials && (
            <View style={styles.savedBadge}>
              <Ionicons name="checkmark-circle" size={12} color={Colors.profit} />
              <Text style={styles.savedBadgeText}>Saved on device</Text>
            </View>
          )}
        </View>
        <Text style={styles.sectionDesc}>
          Log in with your existing fairplay1.ws player credentials to automate real exchange bets, instant runs, and auto-cashout.
        </Text>

        {/* Dedicated In-Card Error Banner */}
        {credentialsError && (
          <View style={styles.cardErrorBox}>
            <Ionicons name="alert-circle" size={18} color="#ef4444" style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardErrorTitle}>LOGIN FAILED</Text>
              <Text style={styles.cardErrorText}>{credentialsError}</Text>
            </View>
          </View>
        )}

        {/* Dedicated In-Card Success Banner */}
        {credentialsSuccess && (
          <View style={styles.cardSuccessBox}>
            <Ionicons name="checkmark-circle" size={18} color="#10b981" style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardSuccessTitle}>AUTHENTICATED</Text>
              <Text style={styles.cardSuccessText}>{credentialsSuccess}</Text>
            </View>
          </View>
        )}

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>USERNAME / MOBILE NUMBER</Text>
          <TextInput
            style={styles.textInput}
            value={username}
            onChangeText={(val) => {
              setUsername(val);
              setCredentialsError(null);
            }}
            placeholder="Mobile Number (e.g. 8885671943) or User ID"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={{ color: Colors.textMuted, fontSize: 10, marginTop: 4 }}>
            💡 Indian 10-digit mobile numbers are automatically formatted with country code (91_xxxxxxxxxx)
          </Text>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>PASSWORD</Text>
          <View style={styles.passwordInputRow}>
            <TextInput
              style={styles.passwordInput}
              value={password}
              onChangeText={(val) => {
                setPassword(val);
                setCredentialsError(null);
              }}
              placeholder="••••••••••••"
              placeholderTextColor={Colors.textMuted}
              secureTextEntry={!isPasswordVisible}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={styles.passwordToggleBtn}
              onPress={() => setIsPasswordVisible(!isPasswordVisible)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons
                name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={Colors.primary}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Save / Remember Credentials Toggle */}
        <View style={styles.rememberRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.rememberTitle}>Save Username & Password</Text>
            <Text style={styles.rememberSubtitle}>Keep credentials securely stored on device for fast auto-fill</Text>
          </View>
          <Switch
            value={rememberCredentials}
            onValueChange={async (val) => {
              setRememberCredentials(val);
              if (!val) {
                await storageService.clearSavedCredentials();
                setHasSavedCredentials(false);
              } else if (username.trim()) {
                await storageService.saveCredentials({
                  username: username.trim(),
                  password: password.trim(),
                  rememberCredentials: true,
                });
                setHasSavedCredentials(true);
              }
            }}
            trackColor={{ false: '#374151', true: Colors.primary }}
            thumbColor="#fff"
          />
        </View>

        {/* Primary Connect Button */}
        <TouchableOpacity 
          style={styles.connectBtn}
          onPress={handleConnectWithCredentials}
          disabled={isConnecting}
          activeOpacity={0.8}
        >
          <Ionicons name="log-in-outline" size={16} color="#000" />
          <Text style={styles.connectBtnText}>
            {isConnecting ? 'AUTHENTICATING...' : 'CONNECT & SYNC ACCOUNT'}
          </Text>
        </TouchableOpacity>

        {/* Secondary Save & Clear Options */}
        <View style={styles.credsActionRow}>
          <TouchableOpacity
            style={styles.saveCredsBtn}
            onPress={handleSaveCredentialsOnly}
            activeOpacity={0.8}
          >
            <Ionicons name="save-outline" size={14} color={Colors.primary} />
            <Text style={styles.saveCredsBtnText}>SAVE CREDENTIALS</Text>
          </TouchableOpacity>

          {(username.length > 0 || password.length > 0 || hasSavedCredentials) && (
            <TouchableOpacity
              style={styles.clearCredsBtn}
              onPress={handleClearCredentials}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={14} color="#ef4444" />
              <Text style={styles.clearCredsBtnText}>CLEAR</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Direct JWT Token Input */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>ADVANCED: DIRECT JWT SESSION TOKEN</Text>
        <Text style={styles.sectionDesc}>
          Paste an active `jwt_token` from your browser session storage if you use 2FA / OTP.
        </Text>

        <TextInput
          style={[styles.textInput, styles.tokenInput]}
          value={jwtToken}
          onChangeText={setJwtToken}
          placeholder="Bearer eyJhbGciOiJIUzI1Ni..."
          placeholderTextColor={Colors.textMuted}
          multiline
          numberOfLines={3}
        />

        <TouchableOpacity style={styles.secondaryBtn} onPress={handleSaveDirectToken}>
          <Text style={styles.secondaryBtnText}>SAVE DIRECT JWT TOKEN</Text>
        </TouchableOpacity>
      </View>

      {/* Telegram Bot Notifications */}
      <View style={[styles.card, styles.telegramCard]}>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="paper-plane" size={17} color="#38bdf8" />
          <Text style={[styles.sectionHeader, { color: '#38bdf8', marginBottom: 0 }]}>
            TELEGRAM BOT NOTIFICATIONS
          </Text>
        </View>
        <Text style={styles.sectionDesc}>
          Receive instant real-time Telegram messages when auto-bets are executed, cashout executes (take-profit/stop-loss), or when your Fairplay session logs out in another browser.
        </Text>

        {/* Master Telegram Toggle */}
        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Enable Telegram Alerts</Text>
            <Text style={styles.toggleSub}>Push trading & security events directly to your phone</Text>
          </View>
          <Switch
            value={telegramConfig.enabled}
            onValueChange={(val) => setTelegramConfig(prev => ({ ...prev, enabled: val }))}
            trackColor={{ false: '#374151', true: '#0284c7' }}
            thumbColor={telegramConfig.enabled ? '#38bdf8' : '#9ca3af'}
          />
        </View>

        {/* Telegram Credentials */}
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>TELEGRAM BOT TOKEN</Text>
          <TextInput
            style={styles.textInput}
            value={telegramConfig.botToken}
            onChangeText={(val) => setTelegramConfig(prev => ({ ...prev, botToken: val }))}
            placeholder="e.g. 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
          />
          <Text style={styles.inputHelper}>
            Create a bot on Telegram via @BotFather to get your token.
          </Text>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>TELEGRAM CHAT ID / CHANNEL ID</Text>
          <TextInput
            style={styles.textInput}
            value={telegramConfig.chatId}
            onChangeText={(val) => setTelegramConfig(prev => ({ ...prev, chatId: val }))}
            placeholder="e.g. 987654321 or @your_channel"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
          />
          <Text style={styles.inputHelper}>
            Get your Chat ID by messaging @userinfobot or @GetIDsBot on Telegram.
          </Text>
        </View>

        {/* Event Toggles */}
        <Text style={[styles.inputLabel, { marginTop: 6, marginBottom: 4 }]}>ALERT TRIGGERS</Text>
        
        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Auto-Bet Placed Alerts</Text>
            <Text style={styles.toggleSub}>Match, runner, odds, stake & liability details</Text>
          </View>
          <Switch
            value={telegramConfig.notifyOnBetPlaced}
            onValueChange={(val) => setTelegramConfig(prev => ({ ...prev, notifyOnBetPlaced: val }))}
            trackColor={{ false: '#374151', true: '#0284c7' }}
            thumbColor={telegramConfig.notifyOnBetPlaced ? '#38bdf8' : '#9ca3af'}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Auto-Cashout Executed</Text>
            <Text style={styles.toggleSub}>Profit locked or stop-loss triggered with net P&L</Text>
          </View>
          <Switch
            value={telegramConfig.notifyOnCashout}
            onValueChange={(val) => setTelegramConfig(prev => ({ ...prev, notifyOnCashout: val }))}
            trackColor={{ false: '#374151', true: '#0284c7' }}
            thumbColor={telegramConfig.notifyOnCashout ? '#38bdf8' : '#9ca3af'}
          />
        </View>

        <View style={[styles.toggleRow, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Session Expired / Auto-Logout</Text>
            <Text style={styles.toggleSub}>Alert if account is opened elsewhere and trading pauses</Text>
          </View>
          <Switch
            value={telegramConfig.notifyOnSessionExpired}
            onValueChange={(val) => setTelegramConfig(prev => ({ ...prev, notifyOnSessionExpired: val }))}
            trackColor={{ false: '#374151', true: '#0284c7' }}
            thumbColor={telegramConfig.notifyOnSessionExpired ? '#38bdf8' : '#9ca3af'}
          />
        </View>

        {telegramStatus && (
          <View style={[styles.alertBox, { backgroundColor: 'rgba(56, 189, 248, 0.1)', borderColor: 'rgba(56, 189, 248, 0.3)' }]}>
            <Text style={[styles.alertText, { color: '#38bdf8' }]}>{telegramStatus}</Text>
          </View>
        )}

        <View style={styles.buttonRow}>
          <TouchableOpacity 
            style={[styles.saveBtn, { flex: 1 }]} 
            onPress={handleSaveTelegram}
          >
            <Ionicons name="checkmark" size={14} color="#000" />
            <Text style={styles.saveBtnText}>SAVE TELEGRAM SETTINGS</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.testTgBtn, { flex: 1 }]} 
            onPress={handleTestTelegram}
            disabled={isTestingTelegram}
          >
            <Ionicons name="send" size={13} color="#38bdf8" />
            <Text style={styles.testTgBtnText}>
              {isTestingTelegram ? 'SENDING...' : 'SEND TEST ALERT'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Trading Audio & Sound Effects */}
      <View style={[styles.card, styles.soundCard]}>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="volume-high" size={18} color={Colors.accent} />
          <Text style={[styles.sectionHeader, { color: Colors.accent, marginBottom: 0 }]}>
            TRADING AUDIO & SOUND EFFECTS
          </Text>
        </View>
        <Text style={styles.sectionDesc}>
          Audio chimes and tactile haptics keep you informed without having to constantly stare at the screen.
        </Text>

        {/* Master Sound Toggle */}
        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Enable Audio Chimes & Haptics</Text>
            <Text style={styles.toggleSub}>Synthesizer chimes on web & device vibration</Text>
          </View>
          <Switch
            value={soundConfig.enabled}
            onValueChange={(val) => handleUpdateSound({ enabled: val })}
            trackColor={{ false: '#374151', true: '#d97706' }}
            thumbColor={soundConfig.enabled ? Colors.accent : '#9ca3af'}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Bet Placed Double-Ping Chime</Text>
            <Text style={styles.toggleSub}>High-frequency alert whenever an auto-stake executes</Text>
          </View>
          <Switch
            value={soundConfig.soundOnBetPlaced}
            onValueChange={(val) => handleUpdateSound({ soundOnBetPlaced: val })}
            trackColor={{ false: '#374151', true: '#d97706' }}
            thumbColor={soundConfig.soundOnBetPlaced ? Colors.accent : '#9ca3af'}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Cashout Major Arpeggio Chime</Text>
            <Text style={styles.toggleSub}>Upbeat tone for take-profit, warning tone for stop-loss</Text>
          </View>
          <Switch
            value={soundConfig.soundOnCashout}
            onValueChange={(val) => handleUpdateSound({ soundOnCashout: val })}
            trackColor={{ false: '#374151', true: '#d97706' }}
            thumbColor={soundConfig.soundOnCashout ? Colors.accent : '#9ca3af'}
          />
        </View>

        <View style={[styles.toggleRow, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.toggleLabel}>Security & Auto-Logout Alarm Buzzer</Text>
            <Text style={styles.toggleSub}>Audible alarm when session is invalidated or disconnected</Text>
          </View>
          <Switch
            value={soundConfig.soundOnAlert}
            onValueChange={(val) => handleUpdateSound({ soundOnAlert: val })}
            trackColor={{ false: '#374151', true: '#d97706' }}
            thumbColor={soundConfig.soundOnAlert ? Colors.accent : '#9ca3af'}
          />
        </View>

        {/* Audio Preview Buttons */}
        <Text style={[styles.inputLabel, { marginTop: 12, marginBottom: 6 }]}>PREVIEW AUDIO SOUNDS</Text>
        <View style={styles.soundGrid}>
          <TouchableOpacity 
            style={styles.soundPreviewBtn}
            onPress={() => soundService.playOrderPlaced()}
            activeOpacity={0.7}
          >
            <Ionicons name="flash" size={13} color={Colors.primary} />
            <Text style={styles.soundPreviewText}>Bet Placed</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.soundPreviewBtn}
            onPress={() => soundService.playCashoutWin()}
            activeOpacity={0.7}
          >
            <Ionicons name="trophy" size={13} color={Colors.profit} />
            <Text style={[styles.soundPreviewText, { color: Colors.profit }]}>Cashout Win</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.soundPreviewBtn}
            onPress={() => soundService.playCashoutLoss()}
            activeOpacity={0.7}
          >
            <Ionicons name="shield" size={13} color={Colors.loss} />
            <Text style={[styles.soundPreviewText, { color: Colors.loss }]}>Stop Loss</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.soundPreviewBtn}
            onPress={() => soundService.playAlertWarning()}
            activeOpacity={0.7}
          >
            <Ionicons name="alarm" size={13} color="#ef4444" />
            <Text style={[styles.soundPreviewText, { color: '#ef4444' }]}>Alarm Buzzer</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Pro Execution Risk Guards: Order TTL & Slippage Buffer */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="shield-checkmark" size={17} color={Colors.primary} />
          <Text style={[styles.sectionHeader, { color: Colors.primary, marginBottom: 0 }]}>
            PRO RISK GUARDS (TTL & SLIPPAGE)
          </Text>
        </View>
        <Text style={styles.sectionDesc}>
          Protects your capital against stagnant unmatched orders and rapid market price drift during Betfair in-play countdowns. Toggle ON or OFF anytime.
        </Text>

        {/* 1. TTL Auto-Cancel Toggle */}
        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.toggleLabel}>Auto-Cancel Unmatched Order (TTL)</Text>
              <View style={[styles.statusBadgeSmall, proGuards.orderTtlEnabled ? styles.statusBadgeActive : styles.statusBadgeInactive]}>
                <Text style={[styles.statusBadgeText, { color: proGuards.orderTtlEnabled ? '#10b981' : '#9ca3af' }]}>
                  {proGuards.orderTtlEnabled ? 'ACTIVE' : 'OFF'}
                </Text>
              </View>
            </View>
            <Text style={styles.toggleSub}>
              {proGuards.orderTtlEnabled 
                ? `Sends /bs/cancel-sap-bet if order doesn't match within ${proGuards.defaultTtlSeconds}s`
                : 'Orders will remain unmatched in the order book indefinitely'}
            </Text>
          </View>
          <Switch
            value={proGuards.orderTtlEnabled}
            onValueChange={(val) => handleUpdateProGuards({ orderTtlEnabled: val })}
            trackColor={{ false: Colors.surfaceBorder, true: 'rgba(245, 158, 11, 0.4)' }}
            thumbColor={proGuards.orderTtlEnabled ? '#f59e0b' : Colors.textMuted}
          />
        </View>

        {proGuards.orderTtlEnabled && (
          <View style={styles.subSettingsChipsRow}>
            <Text style={styles.subSettingsChipsLabel}>DEFAULT TTL WINDOW:</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[4, 6, 8, 12].map((sec) => (
                <TouchableOpacity
                  key={sec}
                  style={[styles.smallChip, proGuards.defaultTtlSeconds === sec && styles.smallChipActive]}
                  onPress={() => handleUpdateProGuards({ defaultTtlSeconds: sec })}
                >
                  <Text style={[styles.smallChipText, proGuards.defaultTtlSeconds === sec && styles.smallChipTextActive]}>
                    {sec}s
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* 2. Slippage Tolerance Guard Toggle */}
        <View style={[styles.toggleRow, { borderBottomWidth: proGuards.slippageToleranceEnabled ? 1 : 0 }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.toggleLabel}>Max Slippage Tolerance Guard</Text>
              <View style={[styles.statusBadgeSmall, proGuards.slippageToleranceEnabled ? styles.statusBadgeActive : styles.statusBadgeInactive]}>
                <Text style={[styles.statusBadgeText, { color: proGuards.slippageToleranceEnabled ? '#10b981' : '#9ca3af' }]}>
                  {proGuards.slippageToleranceEnabled ? 'ACTIVE' : 'OFF'}
                </Text>
              </View>
            </View>
            <Text style={styles.toggleSub}>
              {proGuards.slippageToleranceEnabled
                ? `Aborts placement if market odds drift worse than ${proGuards.defaultSlippageTicks} ticks`
                : 'Bets will be placed regardless of market price drift'}
            </Text>
          </View>
          <Switch
            value={proGuards.slippageToleranceEnabled}
            onValueChange={(val) => handleUpdateProGuards({ slippageToleranceEnabled: val })}
            trackColor={{ false: Colors.surfaceBorder, true: 'rgba(245, 158, 11, 0.4)' }}
            thumbColor={proGuards.slippageToleranceEnabled ? '#f59e0b' : Colors.textMuted}
          />
        </View>

        {proGuards.slippageToleranceEnabled && (
          <View style={styles.subSettingsChipsRow}>
            <Text style={styles.subSettingsChipsLabel}>DEFAULT SLIPPAGE BUFFER:</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[1, 2, 3, 5].map((ticks) => (
                <TouchableOpacity
                  key={ticks}
                  style={[styles.smallChip, proGuards.defaultSlippageTicks === ticks && styles.smallChipActive]}
                  onPress={() => handleUpdateProGuards({ defaultSlippageTicks: ticks })}
                >
                  <Text style={[styles.smallChipText, proGuards.defaultSlippageTicks === ticks && styles.smallChipTextActive]}>
                    {ticks}T
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* API Traffic & Anti-Detection Controls */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="finger-print" size={17} color="#10b981" />
            <Text style={[styles.sectionHeader, { color: '#10b981', marginBottom: 0 }]}>
              API TRAFFIC & STEALTH CONTROLS
            </Text>
          </View>
          <View style={[styles.statusBadgeSmall, engineStatus.isIdle ? styles.statusBadgeIdle : styles.statusBadgeActive]}>
            <View style={[styles.liveDot, { backgroundColor: engineStatus.isIdle ? '#9ca3af' : '#10b981' }]} />
            <Text style={[styles.statusBadgeText, { color: engineStatus.isIdle ? '#9ca3af' : '#10b981' }]}>
              {engineStatus.isIdle ? '💤 IDLE SLEEP (0 CALLS)' : '🟢 MONITORING'}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionDesc}>
          Prevents account flags and rate limits by eliminating unnecessary API requests. At 5s–10s polling, traffic looks completely identical to normal human browsing.
        </Text>

        {/* Traffic Load Estimate Meter */}
        <View style={styles.trafficMeterBox}>
          <View style={styles.trafficMeterRow}>
            <Text style={styles.trafficMeterTitle}>CURRENT API FOOTPRINT:</Text>
            <Text style={styles.trafficMeterValue}>
              {engineStatus.isIdle
                ? '0 req/min (Sleeping)'
                : stealthConfig.randomIntervalEnabled
                  ? `~${Math.round(60 / ((stealthConfig.randomIntervalMaxMs || 10000) / 1000))}–${Math.round(60 / ((stealthConfig.randomIntervalMinMs || 3000) / 1000))} req/m (Dynamic Jitter)`
                  : `~${(60 / (stealthConfig.pollIntervalMs / 1000)).toFixed(1)} req/m (${(stealthConfig.pollIntervalMs / 1000)}s Fixed)`}
            </Text>
          </View>
          <Text style={styles.trafficMeterSub}>
            {engineStatus.isIdle
              ? 'No active rules or cashout positions. Background requests are 100% suspended.'
              : stealthConfig.randomIntervalEnabled
                ? `${engineStatus.activeWatchingRulesCount} rule(s) watching • 🎲 Next tick: ${(engineStatus.currentTickIntervalMs ? (engineStatus.currentTickIntervalMs / 1000).toFixed(1) : ((stealthConfig.randomIntervalMinMs || 3000) / 1000).toFixed(1))}s (Randomized between ${((stealthConfig.randomIntervalMinMs || 3000) / 1000)}s – ${((stealthConfig.randomIntervalMaxMs || 10000) / 1000)}s)`
                : `${engineStatus.activeWatchingRulesCount} rule(s) watching • Polling every ${(stealthConfig.pollIntervalMs / 1000).toFixed(1)}s (Fixed)`}
          </Text>
        </View>

        {/* 1. Fixed Polling Speed Profiles & Custom Seconds Input */}
        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.toggleLabel}>Fixed Refresh Interval</Text>
              {!stealthConfig.randomIntervalEnabled && (
                <View style={[styles.statusBadgeSmall, styles.statusBadgeActive]}>
                  <Text style={[styles.statusBadgeText, { color: '#10b981' }]}>ACTIVE</Text>
                </View>
              )}
            </View>
            <Text style={styles.toggleSub}>
              Select a quick preset or type any custom seconds below (e.g. 4s, 5s, 6s, 7s, 10s).
            </Text>
          </View>
        </View>

        {/* Preset Interval Buttons */}
        <View style={styles.stealthProfileGrid}>
          {[
            { ms: 10000, label: '🛡️ 10s', sub: 'Ultra (~6/m)' },
            { ms: 6000, label: '🛡️ 6s', sub: 'Safe (~10/m)' },
            { ms: 5000, label: '🚶 5s', sub: 'Relaxed (~12/m)' },
            { ms: 4000, label: '⚡ 4s', sub: 'Optimal (~15/m)' },
            { ms: 3000, label: '⚡ 3s', sub: 'Std (~20/m)' },
            { ms: 1500, label: '🚀 1.5s', sub: 'Sniper (~40/m)' },
          ].map((prof) => {
            const isSelected = !stealthConfig.randomIntervalEnabled && stealthConfig.pollIntervalMs === prof.ms;
            return (
              <TouchableOpacity
                key={prof.ms}
                style={[
                  styles.stealthProfileCard,
                  isSelected && styles.stealthProfileCardActive,
                ]}
                onPress={() => {
                  setCustomSecInput((prof.ms / 1000).toString());
                  handleUpdateStealthConfig({
                    pollIntervalMs: prof.ms,
                    randomIntervalEnabled: false,
                  });
                  setCustomSecToast(`✅ Saved: Polling set to ${prof.ms / 1000}s`);
                  setTimeout(() => setCustomSecToast(null), 3500);
                }}
              >
                <Text
                  style={[
                    styles.stealthProfileText,
                    isSelected && styles.stealthProfileTextActive,
                  ]}
                >
                  {prof.label}
                </Text>
                <Text
                  style={[
                    styles.stealthProfileSub,
                    isSelected && { color: '#ffffff' },
                  ]}
                >
                  {prof.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Custom Seconds Input & Stepper */}
        {(() => {
          const parsedVal = parseFloat(customSecInput);
          const isPreset = [10000, 6000, 5000, 4000, 3000, 1500].includes(stealthConfig.pollIntervalMs);
          const isCustomActive = !stealthConfig.randomIntervalEnabled && !isPreset;
          const isSaved =
            !stealthConfig.randomIntervalEnabled &&
            !isNaN(parsedVal) &&
            stealthConfig.pollIntervalMs === Math.round(parsedVal * 1000);

          return (
            <View style={[styles.customStepperContainer, isCustomActive && styles.customStepperContainerActive]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="options-outline" size={13} color={isCustomActive ? '#10b981' : '#f59e0b'} />
                  <Text style={[styles.customStepperLabel, isCustomActive && { color: '#10b981' }]}>
                    CUSTOM INTERVAL (ANY SECONDS):
                  </Text>
                </View>
                {!stealthConfig.randomIntervalEnabled && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={[styles.liveDot, { backgroundColor: '#10b981', width: 6, height: 6 }]} />
                    <Text style={{ color: '#10b981', fontSize: 10, fontWeight: '900' }}>
                      ACTIVE: {(stealthConfig.pollIntervalMs / 1000).toFixed(1)}s
                    </Text>
                  </View>
                )}
              </View>
              <View style={styles.customStepperRow}>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleStepCustomSec(-1)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="remove" size={18} color="#f59e0b" />
                </TouchableOpacity>

                <View style={styles.customInputWrap}>
                  <TextInput
                    style={styles.customSecTextInput}
                    value={customSecInput}
                    onChangeText={(text) => {
                      const cleaned = text.replace(/[^0-9.]/g, '');
                      setCustomSecInput(cleaned);
                    }}
                    keyboardType="numeric"
                    placeholder="5"
                    placeholderTextColor={Colors.textMuted}
                    onSubmitEditing={handleApplyCustomSec}
                    returnKeyType="done"
                  />
                  <Text style={styles.customSecUnit}>sec</Text>
                </View>

                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleStepCustomSec(1)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="add" size={18} color="#f59e0b" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.applyCustomBtn,
                    isSaved ? styles.applyCustomBtnSaved : styles.applyCustomBtnPending,
                  ]}
                  onPress={handleApplyCustomSec}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={isSaved ? 'checkmark-circle' : 'save-outline'}
                    size={14}
                    color={isSaved ? '#ffffff' : '#000000'}
                  />
                  <Text
                    style={[
                      styles.applyCustomBtnText,
                      isSaved ? styles.applyCustomBtnTextSaved : styles.applyCustomBtnTextPending,
                    ]}
                  >
                    {isSaved ? 'SAVED' : `SET ${customSecInput || '5'}s`}
                  </Text>
                </TouchableOpacity>
              </View>

              {customSecToast && (
                <View style={styles.customSecToastBanner}>
                  <Ionicons name="checkmark-circle" size={13} color="#10b981" />
                  <Text style={styles.customSecToastText}>{customSecToast}</Text>
                </View>
              )}
            </View>
          );
        })()}

        {/* 2. Auto-Random Polling (Dynamic Jitter Mode) */}
        <View style={[styles.toggleRow, { marginTop: 14, borderTopWidth: 1, borderTopColor: '#2b1c13', paddingTop: 14 }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.toggleLabel}>🎲 Auto-Random Polling (Jitter)</Text>
              <View style={[styles.statusBadgeSmall, stealthConfig.randomIntervalEnabled ? styles.statusBadgeActive : styles.statusBadgeInactive]}>
                <Text style={[styles.statusBadgeText, { color: stealthConfig.randomIntervalEnabled ? '#10b981' : '#9ca3af' }]}>
                  {stealthConfig.randomIntervalEnabled ? 'ACTIVE' : 'OFF'}
                </Text>
              </View>
            </View>
            <Text style={styles.toggleSub}>
              Varies polling delay on every cycle (e.g. 3s → 5s → 4s → 10s) to mimic natural human browsing and eliminate bot signatures.
            </Text>
          </View>
          <Switch
            value={!!stealthConfig.randomIntervalEnabled}
            onValueChange={(val) => handleUpdateStealthConfig({ randomIntervalEnabled: val })}
            trackColor={{ false: Colors.surfaceBorder, true: 'rgba(16, 185, 129, 0.4)' }}
            thumbColor={stealthConfig.randomIntervalEnabled ? '#10b981' : Colors.textMuted}
          />
        </View>

        {stealthConfig.randomIntervalEnabled && (
          <View style={styles.randomRangeBox}>
            {/* Live scheduled countdown pill */}
            <View style={styles.liveTickBanner}>
              <Ionicons name="dice-outline" size={15} color="#10b981" />
              <Text style={styles.liveTickBannerText}>
                CURRENT CYCLE DELAY: <Text style={{ color: '#10b981', fontWeight: '900' }}>
                  {(engineStatus.currentTickIntervalMs ? (engineStatus.currentTickIntervalMs / 1000).toFixed(1) : ((stealthConfig.randomIntervalMinMs || 3000) / 1000).toFixed(1))}s
                </Text> (Randomized each tick)
              </Text>
            </View>

            {/* Preset Random Ranges */}
            <Text style={styles.randomRangeHeader}>PRESET RANDOM RANGES:</Text>
            <View style={styles.randomRangeChipsRow}>
              {[
                { min: 3, max: 6, label: '3s – 6s', sub: 'Fast' },
                { min: 3, max: 8, label: '3s – 8s', sub: 'Dynamic' },
                { min: 3, max: 10, label: '3s – 10s', sub: 'Recommended' },
                { min: 4, max: 12, label: '4s – 12s', sub: 'Stealth' },
                { min: 5, max: 15, label: '5s – 15s', sub: 'Ghost' },
              ].map((range) => {
                const isSelected =
                  stealthConfig.randomIntervalMinMs === range.min * 1000 &&
                  stealthConfig.randomIntervalMaxMs === range.max * 1000;
                return (
                  <TouchableOpacity
                    key={range.label}
                    style={[
                      styles.randomChip,
                      isSelected && styles.randomChipActive,
                    ]}
                    onPress={() => handleApplyRandomRange(range.min, range.max)}
                  >
                    <Text style={[styles.randomChipText, isSelected && styles.randomChipTextActive]}>
                      {range.label}
                    </Text>
                    <Text style={[styles.randomChipSub, isSelected && { color: '#f59e0b' }]}>
                      {range.sub}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom Min / Max Inputs */}
            <View style={styles.customRangeInputsRow}>
              <View style={styles.rangeInputBlock}>
                <Text style={styles.rangeInputLabel}>MIN DELAY:</Text>
                <View style={styles.rangeInputWrap}>
                  <TextInput
                    style={styles.rangeTextInput}
                    value={randomMinInput}
                    onChangeText={(t) => setRandomMinInput(t.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                    placeholder="3"
                    placeholderTextColor={Colors.textMuted}
                  />
                  <Text style={styles.customSecUnit}>sec</Text>
                </View>
              </View>

              <View style={styles.rangeDivider}>
                <Ionicons name="arrow-forward" size={14} color="#8a796b" />
              </View>

              <View style={styles.rangeInputBlock}>
                <Text style={styles.rangeInputLabel}>MAX DELAY:</Text>
                <View style={styles.rangeInputWrap}>
                  <TextInput
                    style={styles.rangeTextInput}
                    value={randomMaxInput}
                    onChangeText={(t) => setRandomMaxInput(t.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                    placeholder="10"
                    placeholderTextColor={Colors.textMuted}
                  />
                  <Text style={styles.customSecUnit}>sec</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.applyRangeBtn}
                onPress={() => handleApplyRandomRange()}
              >
                <Text style={styles.applyRangeBtnText}>APPLY</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 2. Sleep When Idle Toggle */}
        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.toggleLabel}>Auto-Pause When Idle (Sleep Mode)</Text>
              <View style={[styles.statusBadgeSmall, stealthConfig.autoPauseWhenIdle ? styles.statusBadgeActive : styles.statusBadgeInactive]}>
                <Text style={[styles.statusBadgeText, { color: stealthConfig.autoPauseWhenIdle ? '#10b981' : '#9ca3af' }]}>
                  {stealthConfig.autoPauseWhenIdle ? 'ACTIVE' : 'OFF'}
                </Text>
              </View>
            </View>
            <Text style={styles.toggleSub}>
              Shuts down all background polling when no rules or positions are active. Makes exactly 0 API calls while idle.
            </Text>
          </View>
          <Switch
            value={stealthConfig.autoPauseWhenIdle}
            onValueChange={(val) => handleUpdateStealthConfig({ autoPauseWhenIdle: val })}
            trackColor={{ false: Colors.surfaceBorder, true: 'rgba(16, 185, 129, 0.4)' }}
            thumbColor={stealthConfig.autoPauseWhenIdle ? '#10b981' : Colors.textMuted}
          />
        </View>

        {/* 3. Targeted Single-Market Sniping */}
        <View style={[styles.toggleRow, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.toggleLabel}>Targeted Single-Market Sniping</Text>
              <View style={[styles.statusBadgeSmall, stealthConfig.targetedMarketOnly ? styles.statusBadgeActive : styles.statusBadgeInactive]}>
                <Text style={[styles.statusBadgeText, { color: stealthConfig.targetedMarketOnly ? '#10b981' : '#9ca3af' }]}>
                  {stealthConfig.targetedMarketOnly ? 'ACTIVE' : 'OFF'}
                </Text>
              </View>
            </View>
            <Text style={styles.toggleSub}>
              Only queries the specific match in your active rule. Stops requesting 50+ matches across cricket, tennis, and football.
            </Text>
          </View>
          <Switch
            value={stealthConfig.targetedMarketOnly}
            onValueChange={(val) => handleUpdateStealthConfig({ targetedMarketOnly: val })}
            trackColor={{ false: Colors.surfaceBorder, true: 'rgba(16, 185, 129, 0.4)' }}
            thumbColor={stealthConfig.targetedMarketOnly ? '#10b981' : Colors.textMuted}
          />
        </View>
      </View>

      {/* Paper Trading Controls */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>PAPER TRADING (SIMULATION)</Text>
        <Text style={styles.sectionDesc}>
          Practice testing your auto-staking conditions and cashout formulas with zero risk before using real funds.
        </Text>

        <TouchableOpacity style={styles.resetBtn} onPress={handleResetDemo}>
          <Ionicons name="refresh" size={14} color={Colors.warning} />
          <Text style={styles.resetBtnText}>RESET VIRTUAL BANKROLL (₹25,000)</Text>
        </TouchableOpacity>
      </View>

      {/* Reverse Engineered API Endpoints Information */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>REVERSE-ENGINEERED ENDPOINTS</Text>
        <View style={styles.endpointList}>
          <Text style={styles.endpointItem}>• REST API: https://api.king18.co/api/v1</Text>
          <Text style={styles.endpointItem}>• Catalog Feed: https://catalog.king18.co</Text>
          <Text style={styles.endpointItem}>• WebSocket: https://feed.mysportsfeed.io/hypex-ws</Text>
          <Text style={styles.endpointItem}>• Cashout Endpoint: POST /bs/cashout</Text>
          <Text style={styles.endpointItem}>• Bet Endpoint: POST /bs/place-matchodds-bet</Text>
          <Text style={styles.endpointItem}>• Cancel Unmatched Bet: POST /bs/cancel-sap-bet</Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  headerTitles: {
    flex: 1,
  },
  title: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  card: {
    backgroundColor: Colors.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    marginBottom: 16,
  },
  sectionHeader: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sectionDesc: {
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 3,
    marginBottom: 12,
    lineHeight: 14,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  alertBox: {
    backgroundColor: Colors.backgroundElevated,
    padding: 10,
    borderRadius: 6,
    marginTop: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  alertText: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '600',
  },
  testAlertBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#261910',
    borderWidth: 1,
    borderColor: '#4d321f',
    borderRadius: 8,
    paddingVertical: 7,
    marginTop: 10,
  },
  testAlertBtnText: {
    color: '#f59e0b',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  inputGroup: {
    marginBottom: 10,
  },
  inputLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
    marginBottom: 4,
  },
  textInput: {
    backgroundColor: Colors.backgroundElevated,
    color: Colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    fontSize: 13,
  },
  tokenInput: {
    fontSize: 11,
    height: 70,
    textAlignVertical: 'top',
  },
  credsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
  },
  savedBadgeText: {
    color: Colors.profit,
    fontSize: 10,
    fontWeight: '700',
  },
  cardErrorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    gap: 8,
  },
  cardErrorTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 2,
    letterSpacing: 0.5,
  },
  cardErrorText: {
    color: '#fca5a5',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
  cardSuccessBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    gap: 8,
  },
  cardSuccessTitle: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 2,
    letterSpacing: 0.5,
  },
  cardSuccessText: {
    color: '#a7f3d0',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
  passwordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundElevated,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  passwordInput: {
    flex: 1,
    color: Colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  passwordToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  rememberTitle: {
    color: Colors.text,
    fontSize: 11.5,
    fontWeight: '700',
  },
  rememberSubtitle: {
    color: Colors.textMuted,
    fontSize: 9.5,
    marginTop: 2,
  },
  credsActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  saveCredsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    paddingVertical: 9,
    borderRadius: 8,
    gap: 6,
  },
  saveCredsBtnText: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  clearCredsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 8,
    gap: 5,
  },
  clearCredsBtnText: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '700',
  },
  connectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 6,
    marginTop: 4,
  },
  connectBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '900',
  },
  secondaryBtn: {
    backgroundColor: Colors.backgroundElevated,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    marginTop: 8,
  },
  secondaryBtnText: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  resetBtnText: {
    color: Colors.warning,
    fontSize: 11,
    fontWeight: '800',
  },
  endpointList: {
    marginTop: 8,
    gap: 4,
  },
  endpointItem: {
    color: Colors.textMuted,
    fontSize: 10,
    fontFamily: 'monospace',
  },
  demoCard: {
    borderColor: 'rgba(245, 158, 11, 0.35)',
    backgroundColor: 'rgba(245, 158, 11, 0.04)',
  },
  demoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  demoLoginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 6,
    marginTop: 6,
  },
  demoLoginBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  telegramCard: {
    borderColor: 'rgba(56, 189, 248, 0.35)',
    backgroundColor: 'rgba(56, 189, 248, 0.03)',
  },
  soundCard: {
    borderColor: 'rgba(245, 158, 11, 0.35)',
    backgroundColor: 'rgba(245, 158, 11, 0.03)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  toggleLabel: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  toggleSub: {
    color: Colors.textMuted,
    fontSize: 9.5,
    marginTop: 2,
  },
  inputHelper: {
    color: Colors.textMuted,
    fontSize: 8.5,
    marginTop: 3,
    fontStyle: 'italic',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#38bdf8',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 5,
  },
  saveBtnText: {
    color: '#000',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  testTgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: '#38bdf8',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 5,
  },
  testTgBtnText: {
    color: '#38bdf8',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  soundGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  soundPreviewBtn: {
    flex: 1,
    minWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.backgroundElevated,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    gap: 5,
  },
  soundPreviewText: {
    color: Colors.text,
    fontSize: 10.5,
    fontWeight: '800',
  },
  statusBadgeSmall: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
  },
  statusBadgeActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  statusBadgeInactive: {
    backgroundColor: 'rgba(156, 163, 175, 0.12)',
    borderColor: 'rgba(156, 163, 175, 0.3)',
  },
  statusBadgeIdle: {
    backgroundColor: 'rgba(107, 114, 128, 0.15)',
    borderColor: 'rgba(107, 114, 128, 0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  trafficMeterBox: {
    backgroundColor: '#0d1813',
    borderRadius: 8,
    padding: 10,
    marginTop: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#183626',
  },
  trafficMeterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trafficMeterTitle: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  trafficMeterValue: {
    color: '#10b981',
    fontSize: 10.5,
    fontWeight: '900',
  },
  trafficMeterSub: {
    color: '#9e9185',
    fontSize: 9,
    marginTop: 3,
  },
  stealthProfileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  stealthProfileCard: {
    flexBasis: '30%',
    flexGrow: 1,
    minWidth: 88,
    backgroundColor: '#1b130e',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#38281d',
    alignItems: 'center',
  },
  stealthProfileCardActive: {
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  stealthProfileText: {
    color: '#c4b5a7',
    fontSize: 10,
    fontWeight: '800',
  },
  stealthProfileTextActive: {
    color: '#10b981',
    fontWeight: '900',
  },
  stealthProfileSub: {
    color: '#8a796b',
    fontSize: 7.5,
    marginTop: 2,
    textAlign: 'center',
  },
  customStepperContainer: {
    backgroundColor: '#150f0b',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#2d1b11',
    marginBottom: 6,
  },
  customStepperContainerActive: {
    borderColor: '#10b981',
    backgroundColor: '#0c1611',
  },
  customStepperLabel: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  customStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperButton: {
    width: 38,
    height: 38,
    borderRadius: 7,
    backgroundColor: '#26170d',
    borderWidth: 1,
    borderColor: '#4d301b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1c130d',
    borderWidth: 1,
    borderColor: '#3d2516',
    borderRadius: 7,
    height: 38,
    paddingHorizontal: 8,
  },
  customSecTextInput: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
    minWidth: 40,
    padding: 0,
  },
  customSecUnit: {
    color: '#8a796b',
    fontSize: 11,
    fontWeight: '800',
    marginLeft: 4,
  },
  applyCustomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 7,
    height: 38,
    minWidth: 90,
    paddingHorizontal: 12,
    justifyContent: 'center',
    flexShrink: 0,
  },
  applyCustomBtnSaved: {
    backgroundColor: '#059669',
    borderWidth: 1,
    borderColor: '#10b981',
  },
  applyCustomBtnPending: {
    backgroundColor: '#f59e0b',
    borderWidth: 1,
    borderColor: '#d97706',
  },
  applyCustomBtnText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  applyCustomBtnTextSaved: {
    color: '#ffffff',
  },
  applyCustomBtnTextPending: {
    color: '#000000',
  },
  customSecToastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0c1a13',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: '#18422d',
    marginTop: 8,
  },
  customSecToastText: {
    color: '#10b981',
    fontSize: 10,
    fontWeight: '800',
  },
  randomRangeBox: {
    backgroundColor: '#140e0a',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#2b1b11',
    marginTop: 10,
    marginBottom: 6,
  },
  liveTickBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0c1a13',
    borderRadius: 6,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: '#18422d',
    gap: 6,
    marginBottom: 10,
  },
  liveTickBannerText: {
    color: '#9eaf9f',
    fontSize: 9.5,
    fontWeight: '700',
    flex: 1,
  },
  randomRangeHeader: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  randomRangeChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  randomChip: {
    flexBasis: '18%',
    flexGrow: 1,
    minWidth: 62,
    backgroundColor: '#1f140e',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#382518',
    alignItems: 'center',
  },
  randomChipActive: {
    borderColor: '#f59e0b',
    backgroundColor: 'rgba(245, 158, 11, 0.22)',
  },
  randomChipText: {
    color: '#c4b5a7',
    fontSize: 9.5,
    fontWeight: '800',
  },
  randomChipTextActive: {
    color: '#f59e0b',
    fontWeight: '900',
  },
  randomChipSub: {
    color: '#8a796b',
    fontSize: 7.5,
    marginTop: 2,
  },
  customRangeInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1a110b',
    borderRadius: 7,
    padding: 8,
    borderWidth: 1,
    borderColor: '#331f13',
  },
  rangeInputBlock: {
    flex: 1,
  },
  rangeInputLabel: {
    color: '#8a796b',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.3,
    marginBottom: 3,
  },
  rangeInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#24170f',
    borderWidth: 1,
    borderColor: '#422818',
    borderRadius: 6,
    paddingHorizontal: 6,
    height: 32,
  },
  rangeTextInput: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
    flex: 1,
    padding: 0,
  },
  rangeDivider: {
    paddingHorizontal: 2,
    paddingTop: 12,
  },
  applyRangeBtn: {
    backgroundColor: '#f59e0b',
    borderRadius: 6,
    height: 32,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  applyRangeBtnText: {
    color: '#000000',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  statusBadgeText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  subSettingsChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#16100b',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#2e1e12',
  },
  subSettingsChipsLabel: {
    color: '#8a796b',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  smallChip: {
    backgroundColor: '#261b13',
    borderWidth: 1,
    borderColor: '#3d2b1f',
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 4,
  },
  smallChipActive: {
    borderColor: '#f59e0b',
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
  },
  smallChipText: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '700',
  },
  smallChipTextActive: {
    color: '#f59e0b',
    fontWeight: '900',
  },
});

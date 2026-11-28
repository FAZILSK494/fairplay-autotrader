import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { botEngine, calculateAcceptableOdds } from '../services/botEngine';
import { storageService } from '../services/storage';
import { AutoStakeRuleCard } from '../components/AutoStakeRuleCard';
import { EditRuleModal } from '../components/EditRuleModal';
import { EditCashoutModal } from '../components/EditCashoutModal';
import {
  BetType,
  ConditionOperator,
  StakeType,
  MarketCategory,
  AutoStakeRule,
  ActivePosition,
  CashoutMethod,
} from '../types';

const createRuleTimestamp = () => Date.now();

interface AutoStakeProps {
  onSuccess: () => void;
  onNavigateTab?: (tab: string) => void;
  initialPrefill?: {
    eventId?: string;
    marketId?: string;
    runnerId?: string;
    betType?: BetType;
    odds?: number;
    marketCategory?: MarketCategory;
    targetRuns?: number;
    runsCondition?: '<=' | '>=' | '==';
    goalsLine?: string;
  };
}

export const AutoStakeScreen: React.FC<AutoStakeProps> = ({
  onSuccess,
  onNavigateTab,
  initialPrefill,
}) => {
  const [events, setEvents] = useState(botEngine.getEvents());
  const [rules, setRules] = useState(botEngine.getRules());
  const [wallet, setWallet] = useState(botEngine.getWallet());

  // Top Sub-Tab: 'bots' (Active List) vs 'create' (Step-by-Step Wizard)
  const [activeSubTab, setActiveSubTab] = useState<'bots' | 'create'>(
    initialPrefill ? 'create' : rules.length > 0 ? 'bots' : 'create'
  );
  const [editingRule, setEditingRule] = useState<AutoStakeRule | null>(null);
  const [editingCashoutPosition, setEditingCashoutPosition] = useState<ActivePosition | null>(null);

  const handleConfigureCashoutForRule = (rule: AutoStakeRule) => {
    const positions = botEngine.getPositions();
    const match = positions.find(
      (p) => (rule.placedBetId && p.betId === rule.placedBetId) || p.runnerId === rule.runnerId
    ) || positions.find(
      (p) => p.marketId === rule.marketId
    );

    if (match) {
      setEditingCashoutPosition(match);
    } else {
      Alert.alert(
        'Position Closed or Settled',
        'No active open position was found for this rule. It may have already been cashed out or settled.'
      );
    }
  };

  useEffect(() => {
    const unsubscribe = botEngine.subscribe(() => {
      setEvents([...botEngine.getEvents()]);
      setRules([...botEngine.getRules()]);
      setWallet({ ...botEngine.getWallet() });
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Strategy Mode Selector: 'CRICKET_RUNS' | 'FOOTBALL_GOALS' | 'MATCH_ODDS' | 'BOOKMAKER'
  const [strategyMode, setStrategyMode] = useState<MarketCategory>(
    initialPrefill?.marketCategory || 'CRICKET_RUNS'
  );

  // Filter events strictly for Cricket Runs & Football Goals so Cricket matches never masquerade as Football
  const eligibleEvents = events.filter((e) => {
    if (strategyMode === 'CRICKET_RUNS') return String(e.sportId) === '4';
    if (strategyMode === 'FOOTBALL_GOALS') return String(e.sportId) === '1';
    if (strategyMode === 'BOOKMAKER') return String(e.sportId) === '4' || (e.markets || []).some((m) => m.category === 'BOOKMAKER' || m.marketType === 'BM');
    return true;
  });

  const availableEvents =
    strategyMode === 'CRICKET_RUNS' || strategyMode === 'FOOTBALL_GOALS'
      ? eligibleEvents
      : (eligibleEvents.length > 0 ? eligibleEvents : events);

  // Selected Event
  const [selectedEventId, setSelectedEventId] = useState<string>(
    initialPrefill?.eventId || (availableEvents[0]?.eventId ?? '')
  );

  const selectedEvent = availableEvents.find((e) => e.eventId === selectedEventId) || availableEvents[0];

  // Filter markets strictly for the chosen strategy (never silently fall back to Match Odds when in Runs/Goals/Bookmaker)
  const eligibleMarkets = (selectedEvent?.markets || []).filter((m) => {
    if (strategyMode === 'BOOKMAKER') return m.category === 'BOOKMAKER' || m.marketType === 'BM';
    if (strategyMode === 'CRICKET_RUNS') return m.category === 'CRICKET_RUNS';
    if (strategyMode === 'FOOTBALL_GOALS') return m.category === 'FOOTBALL_GOALS';
    return m.category === 'MATCH_ODDS' || m.marketType === 'MO' || !m.category;
  });

  const availableMarkets = eligibleMarkets;

  // Selected Market
  const [selectedMarketId, setSelectedMarketId] = useState<string>(
    initialPrefill?.marketId || (availableMarkets[0]?.marketId ?? '')
  );

  const selectedMarket = availableMarkets.find((m) => m.marketId === selectedMarketId) || availableMarkets[0];
  const runners = selectedMarket?.runners || [];

  // Fancy & Bet Type States (declared before selectedRunner so Cricket Runs selects YES/NO side accurately)
  const [fancySide, setFancySide] = useState<'YES' | 'NO'>('YES');
  const [betType, setBetType] = useState<BetType>(initialPrefill?.betType || 'BACK');

  // Selected Runner
  const [selectedRunnerId, setSelectedRunnerId] = useState<string>(
    initialPrefill?.runnerId || (runners[0]?.runnerId ?? '')
  );

  const selectedRunner =
    strategyMode === 'CRICKET_RUNS'
      ? runners.find((r) => r.fancySide === fancySide) || runners.find((r) => r.runnerId === selectedRunnerId) || runners[0]
      : runners.find((r) => r.runnerId === selectedRunnerId) || runners[0];

  const liveSelectedRunsLine =
    typeof selectedRunner?.runsLine === 'number' && !isNaN(selectedRunner.runsLine)
      ? selectedRunner.runsLine
      : typeof selectedMarket?.runsLine === 'number' && !isNaN(selectedMarket.runsLine)
        ? selectedMarket.runsLine
        : undefined;

  const liveSelectedRunnerOdds =
    betType === 'BACK'
      ? (selectedRunner?.back?.[0]?.price ?? selectedRunner?.lay?.[0]?.price ?? undefined)
      : (selectedRunner?.lay?.[0]?.price ?? selectedRunner?.back?.[0]?.price ?? undefined);

  // Cricket Runs States
  const [runsCondition, setRunsCondition] = useState<'<=' | '>=' | '=='>(
    initialPrefill?.runsCondition || '<='
  );
  const [targetRuns, setTargetRuns] = useState<string>(
    initialPrefill?.targetRuns !== undefined
      ? String(initialPrefill.targetRuns)
      : (liveSelectedRunsLine !== undefined ? String(liveSelectedRunsLine) : '')
  );

  // Football Goals & Match Odds States
  const [oddsOperator, setOddsOperator] = useState<ConditionOperator>('>=');
  const [triggerOdds, setTriggerOdds] = useState<string>(
    initialPrefill?.odds
      ? initialPrefill.odds.toFixed(2)
      : (liveSelectedRunnerOdds && liveSelectedRunnerOdds >= 1.01 ? liveSelectedRunnerOdds.toFixed(2) : '')
  );

  const [isLoadingMarkets, setIsLoadingMarkets] = useState<boolean>(false);
  const [hasEditedRuns, setHasEditedRuns] = useState<boolean>(initialPrefill?.targetRuns !== undefined);
  const [hasEditedOdds, setHasEditedOdds] = useState<boolean>(initialPrefill?.odds !== undefined);

  // Common Staking States
  const [stakeAmount, setStakeAmount] = useState<string>('1000');
  const [stakeType] = useState<StakeType>('FIXED');

  // Linked Auto-Cashout Settings (Separate Toggles for TP and SL)
  const [takeProfitEnabled, setTakeProfitEnabled] = useState<boolean>(true);
  const [stopLossEnabled, setStopLossEnabled] = useState<boolean>(true);
  const [targetProfitPercent, setTargetProfitPercent] = useState<string>('25');
  const [stopLossPercent, setStopLossPercent] = useState<string>('15');
  const [trailingStopLossEnabled, setTrailingStopLossEnabled] = useState<boolean>(false);
  const [cashoutMethod, setCashoutMethod] = useState<CashoutMethod>('SPEED_CASHOUT');

  const autoCashoutAttached = takeProfitEnabled || stopLossEnabled;

  // Pro Risk & Execution Guards
  const [orderTtlEnabled, setOrderTtlEnabled] = useState<boolean>(false);
  const [orderTtlSeconds, setOrderTtlSeconds] = useState<number>(6);
  const [slippageToleranceEnabled, setSlippageToleranceEnabled] = useState<boolean>(false);
  const [maxSlippageTicks, setMaxSlippageTicks] = useState<number>(3);

  useEffect(() => {
    (async () => {
      const guards = await storageService.getProRiskGuardsConfig();
      setOrderTtlEnabled(guards.orderTtlEnabled ?? false);
      if (guards.defaultTtlSeconds) setOrderTtlSeconds(guards.defaultTtlSeconds);
      setSlippageToleranceEnabled(guards.slippageToleranceEnabled ?? false);
      if (guards.defaultSlippageTicks) setMaxSlippageTicks(guards.defaultSlippageTicks);
    })();
  }, []);

  // Automatically fetch & live-poll sub-markets (Fancy Runs, Football Goals, Bookmaker) for selected match in Bot Wizard
  const activeEventId = selectedEvent?.eventId;
  useEffect(() => {
    if (activeSubTab !== 'create' || !activeEventId || activeEventId.startsWith('sim_')) {
      setIsLoadingMarkets(false);
      return;
    }

    let cancelled = false;
    setIsLoadingMarkets(true);

    botEngine.refreshEventMarkets(activeEventId).finally(() => {
      if (!cancelled) setIsLoadingMarkets(false);
    });

    const interval = setInterval(() => {
      botEngine.refreshEventMarkets(activeEventId);
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeSubTab, activeEventId]);

  // Keep event / market / runner aligned with loaded events, and auto-sync live Runs / Odds until user edits manually
  useEffect(() => {
    if (selectedEvent && selectedEvent.eventId !== selectedEventId) {
      setSelectedEventId(selectedEvent.eventId);
    }
    if (selectedMarket && selectedMarket.marketId !== selectedMarketId) {
      setSelectedMarketId(selectedMarket.marketId);
    } else if (!selectedMarket && selectedMarketId !== '') {
      setSelectedMarketId('');
    }
    if (selectedRunner && selectedRunner.runnerId !== selectedRunnerId) {
      setSelectedRunnerId(selectedRunner.runnerId);
    } else if (!selectedRunner && selectedRunnerId !== '') {
      setSelectedRunnerId('');
    }
  }, [selectedEvent, selectedEventId, selectedMarket, selectedMarketId, selectedRunner, selectedRunnerId]);

  useEffect(() => {
    if (strategyMode === 'CRICKET_RUNS') {
      if (!hasEditedRuns) {
        const nextRuns = liveSelectedRunsLine !== undefined ? String(liveSelectedRunsLine) : '';
        setTargetRuns((prev) => (prev === nextRuns ? prev : nextRuns));
      }
    } else if (!hasEditedOdds) {
      const nextOdds = liveSelectedRunnerOdds && liveSelectedRunnerOdds >= 1.01
        ? liveSelectedRunnerOdds.toFixed(2)
        : '';
      setTriggerOdds((prev) => (prev === nextOdds ? prev : nextOdds));
    }
  }, [strategyMode, hasEditedRuns, hasEditedOdds, liveSelectedRunsLine, liveSelectedRunnerOdds]);

  useEffect(() => {
    if (initialPrefill) {
      setActiveSubTab('create');
      if (initialPrefill.marketCategory) {
        setStrategyMode(initialPrefill.marketCategory);
      }
      if (initialPrefill.eventId) {
        setSelectedEventId(initialPrefill.eventId);
      }
      if (initialPrefill.marketId) {
        setSelectedMarketId(initialPrefill.marketId);
      }
      if (initialPrefill.runnerId) {
        setSelectedRunnerId(initialPrefill.runnerId);
      }
      if (initialPrefill.targetRuns !== undefined) {
        setHasEditedRuns(true);
        setTargetRuns(String(initialPrefill.targetRuns));
      } else {
        setHasEditedRuns(false);
      }
      if (initialPrefill.runsCondition) {
        setRunsCondition(initialPrefill.runsCondition);
      }
      if (initialPrefill.betType) {
        setBetType(initialPrefill.betType);
      }
      if (initialPrefill.odds) {
        setHasEditedOdds(true);
        setTriggerOdds(initialPrefill.odds.toFixed(2));
      } else {
        setHasEditedOdds(false);
      }
    }
  }, [initialPrefill]);

  // Switch Strategy handler
  const handleSwitchStrategy = (mode: MarketCategory) => {
    setHasEditedRuns(false);
    setHasEditedOdds(false);
    setStrategyMode(mode);

    const newEligible = events.filter((e) => {
      if (mode === 'CRICKET_RUNS') return String(e.sportId) === '4';
      if (mode === 'FOOTBALL_GOALS') return String(e.sportId) === '1';
      if (mode === 'BOOKMAKER') return String(e.sportId) === '4' || (e.markets || []).some((m) => m.category === 'BOOKMAKER' || m.marketType === 'BM');
      return true;
    });
    const firstEvt =
      mode === 'CRICKET_RUNS' || mode === 'FOOTBALL_GOALS'
        ? newEligible[0]
        : (newEligible[0] || events[0]);

    if (firstEvt) {
      setSelectedEventId(firstEvt.eventId);
      const mkts = (firstEvt.markets || []).filter((m) => {
        if (mode === 'BOOKMAKER') return m.category === 'BOOKMAKER' || m.marketType === 'BM';
        if (mode === 'CRICKET_RUNS') return m.category === 'CRICKET_RUNS';
        if (mode === 'FOOTBALL_GOALS') return m.category === 'FOOTBALL_GOALS';
        return m.category === 'MATCH_ODDS' || m.marketType === 'MO';
      });
      if (mkts.length > 0) {
        const firstMkt = mkts[0];
        setSelectedMarketId(firstMkt.marketId);
        if (mode === 'CRICKET_RUNS') {
          const line = typeof firstMkt.runsLine === 'number' ? firstMkt.runsLine : firstMkt.runners?.[0]?.runsLine;
          setTargetRuns(typeof line === 'number' ? String(line) : '');
        }
        if (firstMkt.runners.length > 0) {
          setSelectedRunnerId(firstMkt.runners[0].runnerId);
          const r0 = firstMkt.runners[0];
          const bestPrice = betType === 'BACK' ? (r0.back?.[0]?.price ?? r0.lay?.[0]?.price) : (r0.lay?.[0]?.price ?? r0.back?.[0]?.price);
          setTriggerOdds(bestPrice && bestPrice >= 1.01 ? bestPrice.toFixed(2) : '');
        } else {
          setSelectedRunnerId('');
          setTriggerOdds('');
        }
      } else {
        setSelectedMarketId('');
        setSelectedRunnerId('');
        setTargetRuns('');
        setTriggerOdds('');
      }
    } else {
      setSelectedEventId('');
      setSelectedMarketId('');
      setSelectedRunnerId('');
      setTargetRuns('');
      setTriggerOdds('');
    }
  };

  const [isPlacingInstant, setIsPlacingInstant] = useState(false);

  const handlePlaceInstantBet = async () => {
    const amount = parseFloat(stakeAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid stake amount (min ₹100)');
      return;
    }

    if (!selectedEvent || !selectedMarket) {
      alert('No matching live market is loaded for this strategy yet. Wait a moment for sub-markets to load or choose another match.');
      return;
    }

    setIsPlacingInstant(true);
    try {
      let runnerId = selectedRunner?.runnerId || '';
      let runnerName = selectedRunner?.runnerName || '';
      const executedOdds = parseFloat(triggerOdds) || liveSelectedRunnerOdds || 1.95;
      let executedRuns: number | undefined = undefined;

      if (strategyMode === 'CRICKET_RUNS') {
        const parsedInputRuns = parseInt(targetRuns, 10);
        const runsVal = !isNaN(parsedInputRuns) && parsedInputRuns > 0 ? parsedInputRuns : liveSelectedRunsLine;
        if (runsVal === undefined || isNaN(runsVal)) {
          alert('No live runs line available for this market right now (market may be suspended).');
          setIsPlacingInstant(false);
          return;
        }
        executedRuns = runsVal;
        runnerName = `${fancySide} (${runsVal} Runs)`;
        runnerId = selectedRunner?.runnerId || `fancy_${selectedMarket.marketId}_${fancySide}`;
      } else if (!executedOdds || executedOdds < 1.01) {
        alert('No valid live odds available for this selection.');
        setIsPlacingInstant(false);
        return;
      }

      const tp = parseFloat(targetProfitPercent);
      const sl = parseFloat(stopLossPercent);

      const res = await botEngine.placeInstantBet({
        sportId: selectedEvent.sportId,
        eventId: selectedEvent.eventId,
        eventName: selectedEvent.eventName,
        marketId: selectedMarket.marketId,
        marketName: selectedMarket.marketName,
        marketType: strategyMode === 'BOOKMAKER' ? 'BM' : strategyMode === 'CRICKET_RUNS' ? 'FANCY' : selectedMarket.marketType || 'MO',
        marketCategory: strategyMode === 'CRICKET_RUNS' ? 'CRICKET_RUNS' : strategyMode === 'FOOTBALL_GOALS' ? 'FOOTBALL_GOALS' : 'MATCH_ODDS',
        runnerId,
        runnerName,
        betType: strategyMode === 'CRICKET_RUNS' ? (fancySide === 'YES' ? 'BACK' : 'LAY') : betType,
        oddValue: strategyMode === 'CRICKET_RUNS' ? 100 : executedOdds,
        runValue: executedRuns,
        stake: amount,
        autoCashoutAttached,
        takeProfitEnabled,
        stopLossEnabled,
        targetProfitPercent: takeProfitEnabled ? tp : undefined,
        stopLossPercent: stopLossEnabled ? sl : undefined,
        cashoutMethod: 'SPEED_CASHOUT',
      });

      if (!res.success) {
        alert(res.error || 'Failed to place instant bet');
      } else {
        alert(`✅ Instant bet placed successfully on exchange! Order #${res.betId}. Position is live under Open Bets. Zero bot rules were activated.`);
      }
    } catch (e: any) {
      alert(e.message || 'Error executing instant bet');
    } finally {
      setIsPlacingInstant(false);
    }
  };

  const handleCreateRule = async () => {
    const amount = parseFloat(stakeAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid stake amount (min ₹100)');
      return;
    }

    if (!selectedEvent || !selectedMarket) {
      alert('Please select an active in-play event and market');
      return;
    }

    // 1. CRICKET RUNS RULE CREATION
    if (strategyMode === 'CRICKET_RUNS') {
      const runsVal = parseInt(targetRuns, 10);
      if (isNaN(runsVal) || runsVal <= 0) {
        alert('Please enter a valid target runs value');
        return;
      }

      const ruleName = `${selectedMarket.marketName}: Runs ${runsCondition} ${runsVal} (${fancySide})`;

      const nowTs = createRuleTimestamp();

      await botEngine.addRule({
        id: 'rule_runs_' + nowTs,
        name: ruleName,
        enabled: true,
        sportId: selectedEvent.sportId,
        eventId: selectedEvent.eventId,
        eventName: selectedEvent.eventName,
        marketId: selectedMarket.marketId,
        marketName: selectedMarket.marketName,
        marketType: 'FANCY',
        marketCategory: 'CRICKET_RUNS',
        btype: selectedMarket.btype,
        oddsType: selectedMarket.oddsType,
        betDelay: selectedMarket.betDelay,
        runnerId: selectedRunner?.runnerId || `${selectedMarket.marketId}_runner`,
        runnerName: `${fancySide} (${runsVal} Runs)`,
        betType: fancySide === 'YES' ? 'BACK' : 'LAY',
        fancySide,
        targetRuns: runsVal,
        runsCondition,
        currentRuns: selectedMarket.runsLine || runsVal,
        conditionOperator: runsCondition,
        triggerOdds: selectedRunner?.rate || 100,
        stakeType,
        stakeAmount: amount,
        autoCashoutAttached: false,
        isSimulated: wallet.isSimulationMode,
        status: 'WATCHING',
        createdAt: nowTs,
      });

      setActiveSubTab('bots');
      onSuccess();
      return;
    }

    // 2. FOOTBALL GOALS OR MATCH ODDS RULE CREATION
    const odds = parseFloat(triggerOdds);
    if (isNaN(odds) || odds < 1.01) {
      alert('Please enter valid trigger odds (minimum 1.01)');
      return;
    }

    const tp = parseFloat(targetProfitPercent);
    const sl = parseFloat(stopLossPercent);
    const isGoals = strategyMode === 'FOOTBALL_GOALS';
    const isBm = strategyMode === 'BOOKMAKER' || selectedMarket.marketType === 'BM';
    const minAcceptableOdds = calculateAcceptableOdds(odds, betType, maxSlippageTicks);

    const ruleName = isBm
      ? `⚡ BM 1s: ${betType} ${selectedRunner?.runnerName || 'Selection'} @ ${oddsOperator} ${odds}`
      : isGoals
        ? `Goals: ${selectedRunner?.runnerName || selectedMarket.marketName} @ ${oddsOperator} ${odds}`
        : `${betType} ${selectedRunner?.runnerName || 'Selection'} @ ${oddsOperator} ${odds}`;

    const oddsNowTs = createRuleTimestamp();

    await botEngine.addRule({
      id: 'rule_odds_' + oddsNowTs,
      name: ruleName,
      enabled: true,
      sportId: selectedEvent.sportId,
      eventId: selectedEvent.eventId,
      eventName: selectedEvent.eventName,
      marketId: selectedMarket.marketId,
      marketName: selectedMarket.marketName,
      marketType: isBm ? 'BM' : (selectedMarket.marketType || 'MO'),
      marketCategory: strategyMode,
      btype: selectedMarket.btype,
      oddsType: selectedMarket.oddsType,
      betDelay: selectedMarket.betDelay,
      runnerId: selectedRunner?.runnerId || `${selectedMarket.marketId}_runner`,
      runnerName: selectedRunner?.runnerName || selectedMarket.marketName,
      goalsLine: isGoals ? selectedRunner?.runnerName : undefined,
      betType,
      conditionOperator: oddsOperator,
      triggerOdds: odds,
      orderTtlEnabled,
      orderTtlSeconds: orderTtlEnabled ? orderTtlSeconds : undefined,
      slippageToleranceEnabled,
      maxSlippageTicks: slippageToleranceEnabled ? maxSlippageTicks : undefined,
      minAcceptableOdds: slippageToleranceEnabled ? minAcceptableOdds : undefined,
      stakeType,
      stakeAmount: amount,
      autoCashoutAttached,
      takeProfitEnabled,
      stopLossEnabled,
      targetProfitPercent: takeProfitEnabled ? tp : undefined,
      stopLossPercent: stopLossEnabled ? sl : undefined,
      trailingStopLossEnabled: stopLossEnabled ? trailingStopLossEnabled : false,
      trailingDistancePercent: 15,
      cashoutMethod,
      isSimulated: wallet.isSimulationMode,
      status: 'WATCHING',
      createdAt: oddsNowTs,
    });

    setActiveSubTab('bots');
    onSuccess();
  };

  const watchingCount = rules.filter((r) => r.enabled && r.status === 'WATCHING').length;
  const failedCount = rules.filter((r) => r.status === 'FAILED').length;

  const wizStake = parseFloat(stakeAmount) || 0;
  const wizOdds = parseFloat(triggerOdds) || 2.0;
  const wizPotentialProfit = betType === 'BACK' ? +(wizStake * Math.max(0, wizOdds - 1)).toFixed(2) : wizStake;
  const wizLiability = betType === 'LAY' ? +(wizStake * Math.max(0, wizOdds - 1)).toFixed(2) : wizStake;
  const wizTp = parseFloat(targetProfitPercent) || 25;
  const wizSl = parseFloat(stopLossPercent) || 15;
  const wizProjectedTp = +((wizPotentialProfit * wizTp) / 100).toFixed(2);
  const wizProjectedSl = -+((wizLiability * wizSl) / 100).toFixed(2);

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
        showsVerticalScrollIndicator={true}
      >
        {/* Top Segmented Navigation: Active Bots vs New Bot Wizard */}
      <View style={styles.segmentBar}>
        <TouchableOpacity
          style={[styles.segmentBtn, activeSubTab === 'bots' && styles.segmentBtnActive]}
          onPress={() => setActiveSubTab('bots')}
        >
          <Ionicons
            name="hardware-chip"
            size={15}
            color={activeSubTab === 'bots' ? Colors.primary : Colors.textMuted}
          />
          <Text style={[styles.segmentBtnText, activeSubTab === 'bots' && styles.segmentBtnTextActive]}>
            Active Bots ({rules.length})
          </Text>
          {failedCount > 0 && (
            <View style={styles.failedBadgeDot}>
              <Text style={styles.failedBadgeText}>{failedCount}</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.segmentBtn, activeSubTab === 'create' && styles.segmentBtnActive]}
          onPress={() => setActiveSubTab('create')}
        >
          <Ionicons
            name="flash"
            size={15}
            color={activeSubTab === 'create' ? Colors.primary : Colors.textMuted}
          />
          <Text style={[styles.segmentBtnText, activeSubTab === 'create' && styles.segmentBtnTextActive]}>
            ➕ Bot Wizard
          </Text>
        </TouchableOpacity>
      </View>

      {/* SUB-TAB 1: ACTIVE BOTS LIST */}
      {activeSubTab === 'bots' && (
        <View>
          {/* Bots Stats Row */}
          <View style={styles.statsRow}>
            <View style={styles.miniStat}>
              <Text style={styles.miniStatLabel}>WATCHING</Text>
              <Text style={[styles.miniStatValue, { color: Colors.primary }]}>{watchingCount}</Text>
            </View>
            <View style={styles.miniStatDivider} />
            <View style={styles.miniStat}>
              <Text style={styles.miniStatLabel}>TOTAL BOTS</Text>
              <Text style={styles.miniStatValue}>{rules.length}</Text>
            </View>
            <View style={styles.miniStatDivider} />
            <View style={styles.miniStat}>
              <Text style={styles.miniStatLabel}>ISSUES</Text>
              <Text style={[styles.miniStatValue, { color: failedCount > 0 ? Colors.loss : Colors.textMuted }]}>
                {failedCount}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.newBotQuickBtn}
              onPress={() => setActiveSubTab('create')}
            >
              <Ionicons name="add" size={14} color="#000" />
              <Text style={styles.newBotQuickBtnText}>NEW BOT</Text>
            </TouchableOpacity>
          </View>

          {rules.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="flash-outline" size={32} color={Colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No Active Trading Bots</Text>
              <Text style={styles.emptySubtitle}>
                Deploy an automated bot to monitor live overs/runs or odds thresholds 24/7 without watching the screen.
              </Text>

              <View style={styles.emptyActionsRow}>
                <TouchableOpacity
                  style={styles.emptyPrimaryBtn}
                  onPress={() => setActiveSubTab('create')}
                >
                  <Ionicons name="flash" size={15} color="#000" />
                  <Text style={styles.emptyPrimaryBtnText}>Launch Bot Wizard</Text>
                </TouchableOpacity>

                {onNavigateTab && (
                  <TouchableOpacity
                    style={styles.emptySecondaryBtn}
                    onPress={() => onNavigateTab('markets')}
                  >
                    <Ionicons name="stats-chart" size={15} color={Colors.primary} />
                    <Text style={styles.emptySecondaryBtnText}>1-Tap From Markets</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ) : (
            rules.map((rule) => (
              <AutoStakeRuleCard
                key={rule.id}
                rule={rule}
                onToggle={(id) => botEngine.toggleRule(id)}
                onDelete={(id) => botEngine.deleteRule(id)}
                onRearm={(id) => botEngine.rearmRule(id)}
                onEdit={(r) => setEditingRule(r)}
                onConfigureCashout={handleConfigureCashoutForRule}
                onViewCashout={() => onNavigateTab?.('cashout')}
              />
            ))
          )}
        </View>
      )}

      {/* SUB-TAB 2: GUIDED 3-STEP BOT WIZARD */}
      {activeSubTab === 'create' && (
        <View>
          {/* Strategy Tabs */}
          <View style={styles.strategyTabsRow}>
            <TouchableOpacity
              style={[styles.strategyTab, strategyMode === 'BOOKMAKER' && styles.strategyTabActiveBm]}
              onPress={() => handleSwitchStrategy('BOOKMAKER')}
            >
              <Text style={[styles.strategyTabText, strategyMode === 'BOOKMAKER' && styles.strategyTabTextActiveBm]}>
                ⚡ Bookmaker (1s)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.strategyTab, strategyMode === 'CRICKET_RUNS' && styles.strategyTabActiveRuns]}
              onPress={() => handleSwitchStrategy('CRICKET_RUNS')}
            >
              <Text style={[styles.strategyTabText, strategyMode === 'CRICKET_RUNS' && styles.strategyTabTextActiveRuns]}>
                🏏 Cricket Runs
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.strategyTab, strategyMode === 'FOOTBALL_GOALS' && styles.strategyTabActiveGoals]}
              onPress={() => handleSwitchStrategy('FOOTBALL_GOALS')}
            >
              <Text style={[styles.strategyTabText, strategyMode === 'FOOTBALL_GOALS' && styles.strategyTabTextActiveGoals]}>
                ⚽ Football Goals
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.strategyTab, strategyMode === 'MATCH_ODDS' && styles.strategyTabActiveOdds]}
              onPress={() => handleSwitchStrategy('MATCH_ODDS')}
            >
              <Text style={[styles.strategyTabText, strategyMode === 'MATCH_ODDS' && styles.strategyTabTextActiveOdds]}>
                📊 Match Odds
              </Text>
            </TouchableOpacity>
          </View>

          {/* Bookmaker 1-Second Notice Banner */}
          {strategyMode === 'BOOKMAKER' && (
            <View style={styles.bmNoticeBanner}>
              <Ionicons name="flash" size={16} color="#f59e0b" />
              <View style={{ flex: 1 }}>
                <Text style={styles.bmNoticeTitle}>⚡ INSTANT 1-SECOND EXECUTION</Text>
                <Text style={styles.bmNoticeText}>
                  Bookmaker bets and auto-cashouts execute immediately in &lt;1 second against the house with ZERO in-play delay (vs 3–6s wait on Match Odds).
                </Text>
              </View>
            </View>
          )}

          {/* STEP 1: MATCH & MARKET SELECTION */}
          <View style={styles.card}>
            <View style={styles.stepHeaderRow}>
              <View style={styles.stepBadge}>
                <Text style={styles.stepBadgeText}>1</Text>
              </View>
              <Text style={styles.stepTitle}>SELECT IN-PLAY MATCH & MARKET</Text>
            </View>

            <Text style={styles.subLabel}>SELECT IN-PLAY MATCH</Text>
            {availableEvents.length === 0 ? (
              <View style={styles.marketLoadingBox}>
                <Text style={styles.marketEmptyText}>
                  {strategyMode === 'FOOTBALL_GOALS'
                    ? 'No live Football matches available in the current feed.'
                    : strategyMode === 'CRICKET_RUNS'
                      ? 'No live Cricket matches available in the current feed.'
                      : 'No live matches loaded yet.'}
                </Text>
              </View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
                {availableEvents.map((evt) => {
                  const isSelected = selectedEventId === evt.eventId;
                  return (
                    <TouchableOpacity
                      key={evt.eventId}
                      style={[styles.eventChip, isSelected && styles.eventChipActive]}
                      onPress={() => {
                        setHasEditedRuns(false);
                        setHasEditedOdds(false);
                        setSelectedEventId(evt.eventId);
                        const mkts = (evt.markets || []).filter((m) => {
                          if (strategyMode === 'BOOKMAKER') return m.category === 'BOOKMAKER' || m.marketType === 'BM';
                          if (strategyMode === 'CRICKET_RUNS') return m.category === 'CRICKET_RUNS';
                          if (strategyMode === 'FOOTBALL_GOALS') return m.category === 'FOOTBALL_GOALS';
                          return m.category === 'MATCH_ODDS' || m.marketType === 'MO';
                        });
                        if (mkts.length > 0) {
                          const firstMkt = mkts[0];
                          setSelectedMarketId(firstMkt.marketId);
                          if (strategyMode === 'CRICKET_RUNS') {
                            const line = typeof firstMkt.runsLine === 'number' ? firstMkt.runsLine : firstMkt.runners?.[0]?.runsLine;
                            setTargetRuns(typeof line === 'number' ? String(line) : '');
                          }
                          if (firstMkt.runners.length > 0) {
                            const r0 = firstMkt.runners[0];
                            setSelectedRunnerId(r0.runnerId);
                            const liveP = betType === 'BACK' ? (r0.back?.[0]?.price ?? r0.lay?.[0]?.price) : (r0.lay?.[0]?.price ?? r0.back?.[0]?.price);
                            setTriggerOdds(liveP && liveP >= 1.01 ? liveP.toFixed(2) : '');
                          } else {
                            setSelectedRunnerId('');
                            setTriggerOdds('');
                          }
                        } else {
                          setSelectedMarketId('');
                          setSelectedRunnerId('');
                          setTargetRuns('');
                          setTriggerOdds('');
                        }
                      }}
                    >
                      <Text style={[styles.eventChipText, isSelected && styles.eventChipTextActive]}>
                        {evt.eventName}
                      </Text>
                      <Text style={styles.competitionText}>{evt.competitionName}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <View style={{ height: 12 }} />

            <View style={styles.cardHeaderRow}>
              <Text style={styles.subLabel}>
                {strategyMode === 'CRICKET_RUNS'
                  ? 'SELECT RUNS MARKET'
                  : strategyMode === 'FOOTBALL_GOALS'
                    ? 'SELECT GOALS MARKET'
                    : 'SELECT MARKET'}
              </Text>
              {strategyMode === 'CRICKET_RUNS' ? (
                liveSelectedRunsLine !== undefined ? (
                  <View style={styles.liveLineIndicator}>
                    <Text style={styles.liveLineText}>Live Line: {liveSelectedRunsLine} Runs</Text>
                  </View>
                ) : selectedMarket ? (
                  <View style={styles.liveLineSuspended}>
                    <Text style={styles.liveLineSuspendedText}>Suspended / Waiting Line</Text>
                  </View>
                ) : null
              ) : liveSelectedRunnerOdds ? (
                <View style={styles.liveLineIndicator}>
                  <Text style={styles.liveLineText}>Live {betType}: {liveSelectedRunnerOdds.toFixed(2)}</Text>
                </View>
              ) : null}
            </View>

            {availableMarkets.length === 0 ? (
              <View style={styles.marketLoadingBox}>
                {isLoadingMarkets ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color={Colors.primary} />
                    <Text style={styles.marketEmptyText}>Fetching live Fairplay sub-markets...</Text>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <Text style={styles.marketEmptyText}>
                      {strategyMode === 'CRICKET_RUNS'
                        ? 'No open Cricket Runs / Fancy markets available for this match right now.'
                        : strategyMode === 'FOOTBALL_GOALS'
                          ? 'No open Football Goals (Over/Under) markets available for this match right now.'
                          : strategyMode === 'BOOKMAKER'
                            ? 'No Bookmaker market available for this match.'
                            : 'No active markets found for this match.'}
                    </Text>
                    {selectedEvent && (
                      <TouchableOpacity
                        style={styles.syncMarketsBtn}
                        onPress={() => {
                          setIsLoadingMarkets(true);
                          botEngine.refreshEventMarkets(selectedEvent.eventId).finally(() => setIsLoadingMarkets(false));
                        }}
                      >
                        <Ionicons name="refresh" size={12} color={Colors.primary} />
                        <Text style={styles.syncMarketsBtnText}>SYNC LIVE MARKETS</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.marketsGrid}>
                {availableMarkets.map((m) => {
                  const isSelected = selectedMarketId === m.marketId;
                  const firstBack = m.runners?.[0]?.back?.[0]?.price;
                  const firstLay = m.runners?.[0]?.lay?.[0]?.price;
                  const mHasRuns = typeof m.runsLine === 'number' && !isNaN(m.runsLine);
                  return (
                    <TouchableOpacity
                      key={m.marketId}
                      style={[styles.marketSelectBtn, isSelected && styles.marketSelectBtnActive]}
                      onPress={() => {
                        setHasEditedRuns(false);
                        setHasEditedOdds(false);
                        setSelectedMarketId(m.marketId);
                        if (strategyMode === 'CRICKET_RUNS') {
                          const targetR = m.runners?.find((rr) => rr.fancySide === fancySide) || m.runners?.[0];
                          const line = typeof targetR?.runsLine === 'number' ? targetR.runsLine : m.runsLine;
                          setTargetRuns(typeof line === 'number' && !isNaN(line) ? String(line) : '');
                          if (targetR) setSelectedRunnerId(targetR.runnerId);
                        } else if (m.runners.length > 0) {
                          const r0 = m.runners[0];
                          setSelectedRunnerId(r0.runnerId);
                          const liveP = betType === 'BACK' ? (r0.back?.[0]?.price ?? r0.lay?.[0]?.price) : (r0.lay?.[0]?.price ?? r0.back?.[0]?.price);
                          setTriggerOdds(liveP && liveP >= 1.01 ? liveP.toFixed(2) : '');
                        }
                      }}
                    >
                      <Text style={[styles.marketSelectName, isSelected && styles.marketSelectNameActive]} numberOfLines={2}>
                        {m.marketName}
                      </Text>
                      {strategyMode === 'CRICKET_RUNS' ? (
                        <Text style={[styles.marketSelectRuns, !mHasRuns && { color: Colors.textMuted }]}>
                          {mHasRuns ? `Live: ${m.runsLine} runs` : 'Suspended'}
                        </Text>
                      ) : firstBack || firstLay ? (
                        <Text style={styles.marketSelectOdds}>
                          {m.runners?.[0]?.runnerName}: {firstBack ? firstBack.toFixed(2) : '-'} / {firstLay ? firstLay.toFixed(2) : '-'}
                        </Text>
                      ) : (
                        <Text style={[styles.marketSelectRuns, { color: Colors.textMuted }]}>Suspended</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* STEP 2: TRIGGER CONDITION */}
          <View style={[styles.card, strategyMode === 'CRICKET_RUNS' && styles.runsCardHighlight]}>
            <View style={styles.stepHeaderRow}>
              <View style={[styles.stepBadge, { backgroundColor: Colors.accent }]}>
                <Text style={[styles.stepBadgeText, { color: '#000' }]}>2</Text>
              </View>
              <Text style={styles.stepTitle}>
                {strategyMode === 'CRICKET_RUNS' ? 'TRIGGER CONDITION (RUNS)' : 'TRIGGER CONDITION (ODDS)'}
              </Text>
            </View>

            {strategyMode === 'CRICKET_RUNS' ? (
              /* CRICKET RUNS BUILDER */
              <View>
                {/* Operator Selector */}
                <Text style={styles.subLabel}>WHEN LIVE RUNS VALUE</Text>
                <View style={styles.opBtnGroup}>
                  {[
                    { op: '<=', label: '<= Drops To / Below' },
                    { op: '>=', label: '>= Reaches / Exceeds' },
                    { op: '==', label: '== Exact Target' },
                  ].map((item) => (
                    <TouchableOpacity
                      key={item.op}
                      style={[styles.opBtn, runsCondition === item.op && styles.opBtnActive]}
                      onPress={() => setRunsCondition(item.op as any)}
                    >
                      <Text style={[styles.opBtnText, runsCondition === item.op && styles.opBtnTextActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Target Runs Stepper */}
                <View style={styles.stepperContainer}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={[styles.subLabel, { marginBottom: 0 }]}>TARGET RUNS LINE</Text>
                    {liveSelectedRunsLine !== undefined && hasEditedRuns && (
                      <TouchableOpacity
                        style={styles.liveResetChip}
                        onPress={() => {
                          setHasEditedRuns(false);
                          setTargetRuns(String(liveSelectedRunsLine));
                        }}
                      >
                        <Text style={styles.liveResetChipText}>Use Live ({liveSelectedRunsLine})</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <View style={styles.stepperRow}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        setHasEditedRuns(true);
                        const parsed = parseInt(targetRuns, 10);
                        const base = !isNaN(parsed) ? parsed : (liveSelectedRunsLine ?? 1);
                        setTargetRuns(String(Math.max(1, base - 1)));
                      }}
                    >
                      <Ionicons name="remove" size={18} color="#fff" />
                    </TouchableOpacity>
                    <View style={styles.stepperInputBox}>
                      <TextInput
                        style={styles.runsTextInput}
                        value={targetRuns}
                        onChangeText={(txt) => {
                          setHasEditedRuns(true);
                          setTargetRuns(txt);
                        }}
                        keyboardType="numeric"
                        placeholder="--"
                        placeholderTextColor={Colors.textMuted}
                      />
                      <Text style={styles.inputSubUnit}>Runs</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        setHasEditedRuns(true);
                        const parsed = parseInt(targetRuns, 10);
                        const base = !isNaN(parsed) ? parsed : (liveSelectedRunsLine ?? 0);
                        setTargetRuns(String(base + 1));
                      }}
                    >
                      <Ionicons name="add" size={18} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Choice: YES or NO */}
                <Text style={styles.subLabel}>CHOOSE RUNS SIDE</Text>
                <View style={styles.yesNoButtonGroup}>
                  <TouchableOpacity
                    style={[styles.yesNoBtn, styles.yesBtn, fancySide === 'YES' && styles.yesBtnActive]}
                    onPress={() => {
                      setHasEditedRuns(false);
                      setFancySide('YES');
                    }}
                  >
                    <Ionicons name="trending-up" size={16} color={fancySide === 'YES' ? '#000' : Colors.profit} />
                    <Text style={[styles.yesNoText, fancySide === 'YES' && styles.yesNoTextActive]}>
                      YES (OVER {targetRuns || liveSelectedRunsLine || '--'})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.yesNoBtn, styles.noBtn, fancySide === 'NO' && styles.noBtnActive]}
                    onPress={() => {
                      setHasEditedRuns(false);
                      setFancySide('NO');
                    }}
                  >
                    <Ionicons name="trending-down" size={16} color={fancySide === 'NO' ? '#fff' : Colors.lay} />
                    <Text style={[styles.yesNoText, fancySide === 'NO' && styles.yesNoTextActive]}>
                      NO (UNDER {targetRuns || liveSelectedRunsLine || '--'})
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              /* MATCH ODDS OR GOALS BUILDER */
              <View>
                {/* Runners */}
                <Text style={styles.subLabel}>
                  {strategyMode === 'FOOTBALL_GOALS' ? 'SELECT GOAL LINE OPTION' : 'SELECT SELECTION'}
                </Text>
                <View style={styles.runnersRow}>
                  {runners.map((r) => {
                    const isSelected = selectedRunnerId === r.runnerId;
                    const bestBack = r.back[0]?.price;
                    const bestLay = r.lay[0]?.price;
                    return (
                      <TouchableOpacity
                        key={r.runnerId}
                        style={[styles.runnerSelectBox, isSelected && styles.runnerSelectBoxActive]}
                        onPress={() => {
                          setHasEditedOdds(false);
                          setSelectedRunnerId(r.runnerId);
                          const liveP = betType === 'BACK' ? (bestBack ?? bestLay) : (bestLay ?? bestBack);
                          setTriggerOdds(liveP && liveP >= 1.01 ? liveP.toFixed(2) : '');
                        }}
                      >
                        <Text style={[styles.runnerSelectName, isSelected && styles.runnerSelectNameActive]}>
                          {r.runnerName}
                        </Text>
                        <View style={styles.miniOddsRow}>
                          <Text style={styles.miniBack}>B: {bestBack ? bestBack.toFixed(2) : '-'}</Text>
                          <Text style={styles.miniLay}>L: {bestLay ? bestLay.toFixed(2) : '-'}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Bet Type */}
                <Text style={styles.subLabel}>BET ACTION</Text>
                <View style={styles.betTypeRow}>
                  <TouchableOpacity
                    style={[styles.betTypeBtn, styles.backBtn, betType === 'BACK' && styles.backBtnActive]}
                    onPress={() => {
                      setHasEditedOdds(false);
                      setBetType('BACK');
                    }}
                  >
                    <Text style={[styles.betTypeText, betType === 'BACK' && styles.betTypeTextActive]}>
                      BACK (Bet FOR)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.betTypeBtn, styles.layBtn, betType === 'LAY' && styles.layBtnActive]}
                    onPress={() => {
                      setHasEditedOdds(false);
                      setBetType('LAY');
                    }}
                  >
                    <Text style={[styles.betTypeText, betType === 'LAY' && styles.betTypeTextActive]}>
                      LAY (Bet AGAINST)
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Operator and Odds */}
                <Text style={styles.subLabel}>WHEN ODDS</Text>
                <View style={styles.opBtnGroup}>
                  {[
                    { op: '>=', label: '>= Greater or Equal' },
                    { op: '<=', label: '<= Lower or Equal' },
                    { op: '==', label: '== Exact Odds' },
                  ].map((item) => (
                    <TouchableOpacity
                      key={item.op}
                      style={[styles.opBtn, oddsOperator === item.op && styles.opBtnActive]}
                      onPress={() => setOddsOperator(item.op as any)}
                    >
                      <Text style={[styles.opBtnText, oddsOperator === item.op && styles.opBtnTextActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.stepperContainer}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={[styles.subLabel, { marginBottom: 0 }]}>TRIGGER ODDS VALUE</Text>
                    {liveSelectedRunnerOdds && hasEditedOdds && (
                      <TouchableOpacity
                        style={styles.liveResetChip}
                        onPress={() => {
                          setHasEditedOdds(false);
                          setTriggerOdds(liveSelectedRunnerOdds.toFixed(2));
                        }}
                      >
                        <Text style={styles.liveResetChipText}>Use Live ({liveSelectedRunnerOdds.toFixed(2)})</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <View style={styles.stepperRow}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        setHasEditedOdds(true);
                        const cur = parseFloat(triggerOdds) || liveSelectedRunnerOdds || 1.95;
                        setTriggerOdds(Math.max(1.01, +(cur - 0.05).toFixed(2)).toFixed(2));
                      }}
                    >
                      <Ionicons name="remove" size={18} color="#fff" />
                    </TouchableOpacity>
                    <View style={styles.stepperInputBox}>
                      <TextInput
                        style={styles.runsTextInput}
                        value={triggerOdds}
                        onChangeText={(txt) => {
                          setHasEditedOdds(true);
                          setTriggerOdds(txt);
                        }}
                        keyboardType="numeric"
                        placeholder={liveSelectedRunnerOdds ? liveSelectedRunnerOdds.toFixed(2) : '--'}
                        placeholderTextColor={Colors.textMuted}
                      />
                      <Text style={styles.inputSubUnit}>Odds</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        setHasEditedOdds(true);
                        const cur = parseFloat(triggerOdds) || liveSelectedRunnerOdds || 1.95;
                        setTriggerOdds((cur + 0.05).toFixed(2));
                      }}
                    >
                      <Ionicons name="add" size={18} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* STEP 3: STAKE & PROTECTION */}
          <View style={styles.card}>
            <View style={styles.stepHeaderRow}>
              <View style={[styles.stepBadge, { backgroundColor: Colors.profit }]}>
                <Text style={[styles.stepBadgeText, { color: '#000' }]}>3</Text>
              </View>
              <Text style={styles.stepTitle}>STAKE AMOUNT & CASH-OUT</Text>
            </View>

            <View style={styles.stakeHeaderRow}>
              <Text style={styles.subLabel}>STAKE AMOUNT (₹ INR)</Text>
              <Text style={styles.availText}>Avail: ₹{wallet.availableBalance.toLocaleString('en-IN')}</Text>
            </View>

            <TextInput
              style={styles.stakeInput}
              value={stakeAmount}
              onChangeText={setStakeAmount}
              keyboardType="numeric"
              placeholder="1000"
              placeholderTextColor={Colors.textMuted}
            />

            {/* Quick Chips */}
            <View style={styles.quickAmountsRow}>
              {['500', '1000', '2500', '5000', '10000'].map((amt) => (
                <TouchableOpacity
                  key={amt}
                  style={[styles.quickAmtBtn, stakeAmount === amt && styles.quickAmtBtnActive]}
                  onPress={() => setStakeAmount(amt)}
                >
                  <Text style={[styles.quickAmtText, stakeAmount === amt && styles.quickAmtTextActive]}>
                    ₹{amt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* LAY Bet Liability Exposure Notice */}
            {strategyMode !== 'CRICKET_RUNS' && betType === 'LAY' && (
              <View style={styles.layExplainerBox}>
                <Ionicons name="information-circle" size={15} color={Colors.lay} />
                <View style={styles.layExplainerCol}>
                  <Text style={styles.layExplainerTitle}>
                    LAY Bet: Backer Stake ₹{stakeAmount || '0'} | Liability (Deducted): ₹{((parseFloat(stakeAmount) || 0) * (Math.max(1, parseFloat(triggerOdds) || 1.10) - 1)).toFixed(2)}
                  </Text>
                  <Text style={styles.layExplainerDesc}>
                    Only the ₹{((parseFloat(stakeAmount) || 0) * (Math.max(1, parseFloat(triggerOdds) || 1.10) - 1)).toFixed(2)} liability is deducted from your balance. If the runner loses, you win the full ₹{stakeAmount || '0'}!
                  </Text>
                </View>
              </View>
            )}

            {/* Linked Auto-Cashout for Non-Runs */}
            {strategyMode !== 'CRICKET_RUNS' && (
              <View style={styles.cashoutBox}>
                <View style={styles.cashoutHeaderRow}>
                  <View style={styles.cashoutHeaderTitle}>
                    <Ionicons name="shield-checkmark" size={16} color={Colors.profit} />
                    <Text style={styles.cashoutLabel}>AUTO-CASHOUT PROTECTION</Text>
                  </View>
                </View>

                {/* Separate Take Profit (TP) Toggle Card */}
                <View style={styles.individualCard}>
                  <View style={styles.individualHeader}>
                    <View style={styles.individualLabelRow}>
                      <Ionicons name="trending-up" size={14} color={Colors.profit} />
                      <Text style={[styles.individualTitle, { color: Colors.profit }]}>
                        🎯 TAKE PROFIT TARGET (TP)
                      </Text>
                    </View>
                    <Switch
                      value={takeProfitEnabled}
                      onValueChange={setTakeProfitEnabled}
                      trackColor={{ false: Colors.surfaceBorder, true: 'rgba(16, 185, 129, 0.4)' }}
                      thumbColor={takeProfitEnabled ? Colors.profit : Colors.textMuted}
                    />
                  </View>
                  {takeProfitEnabled && (
                    <View style={styles.individualBody}>
                      <View style={styles.inputWithSuffix}>
                        <Text style={[styles.inputPrefix, { color: Colors.profit }]}>+</Text>
                        <TextInput
                          style={styles.individualInput}
                          value={targetProfitPercent}
                          onChangeText={setTargetProfitPercent}
                          keyboardType="numeric"
                          placeholder="25"
                          placeholderTextColor={Colors.textMuted}
                        />
                        <Text style={styles.inputSuffix}>% Profit</Text>
                      </View>
                      <Text style={styles.individualProjection}>
                        Trigger at <Text style={{ color: Colors.profit, fontWeight: '800' }}>+₹{wizProjectedTp}</Text> ({wizTp}% of ₹{wizPotentialProfit} potential profit)
                      </Text>
                    </View>
                  )}
                </View>

                {/* Separate Stop Loss (SL) Toggle Card */}
                <View style={[styles.individualCard, { marginTop: 10 }]}>
                  <View style={styles.individualHeader}>
                    <View style={styles.individualLabelRow}>
                      <Ionicons name="shield-outline" size={14} color={Colors.loss} />
                      <Text style={[styles.individualTitle, { color: Colors.loss }]}>
                        🛡️ STOP LOSS LIMIT (SL)
                      </Text>
                    </View>
                    <Switch
                      value={stopLossEnabled}
                      onValueChange={setStopLossEnabled}
                      trackColor={{ false: Colors.surfaceBorder, true: 'rgba(239, 68, 68, 0.4)' }}
                      thumbColor={stopLossEnabled ? Colors.loss : Colors.textMuted}
                    />
                  </View>
                  {stopLossEnabled && (
                    <View style={styles.individualBody}>
                      <View style={styles.inputWithSuffix}>
                        <Text style={[styles.inputPrefix, { color: Colors.loss }]}>-</Text>
                        <TextInput
                          style={styles.individualInput}
                          value={stopLossPercent}
                          onChangeText={setStopLossPercent}
                          keyboardType="numeric"
                          placeholder="15"
                          placeholderTextColor={Colors.textMuted}
                        />
                        <Text style={styles.inputSuffix}>% Loss</Text>
                      </View>
                      <Text style={styles.individualProjection}>
                        Cut loss at <Text style={{ color: Colors.loss, fontWeight: '800' }}>{wizProjectedSl}</Text> ({wizSl}% of ₹{wizLiability} liability risk)
                      </Text>

                      {/* Dynamic Trailing Stop-Loss Switch inside SL */}
                      <View style={styles.trailingSwitchRow}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.trailingSwitchLabel}>Dynamic Trailing Stop-Loss</Text>
                          <Text style={styles.trailingSwitchDesc}>
                            Moves SL to 0% Break-Even at +15% profit, and ratchets to +15% at +30% profit.
                          </Text>
                        </View>
                        <Switch
                          value={trailingStopLossEnabled}
                          onValueChange={setTrailingStopLossEnabled}
                          trackColor={{ false: Colors.surfaceBorder, true: 'rgba(56, 189, 248, 0.4)' }}
                          thumbColor={trailingStopLossEnabled ? '#38bdf8' : Colors.textMuted}
                        />
                      </View>
                    </View>
                  )}
                </View>

                {/* Cashout Method Selector (Active if either TP or SL is enabled) */}
                {autoCashoutAttached && (
                  <View style={styles.cashoutMethodRow}>
                    <Text style={styles.cashoutMethodLabel}>CASHOUT METHOD</Text>
                    <View style={styles.cashoutMethodChips}>
                      <TouchableOpacity
                        style={[
                          styles.cashoutMethodChip,
                          cashoutMethod === 'SPEED_CASHOUT' && styles.cashoutMethodChipActive
                        ]}
                        onPress={() => setCashoutMethod('SPEED_CASHOUT')}
                      >
                        <Ionicons name="flash" size={11} color={cashoutMethod === 'SPEED_CASHOUT' ? '#ffcc00' : Colors.textMuted} />
                        <Text style={[
                          styles.cashoutMethodChipText,
                          cashoutMethod === 'SPEED_CASHOUT' && styles.cashoutMethodChipTextActive
                        ]}>
                          SPEED (3% Fee)
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.cashoutMethodChip,
                          cashoutMethod === 'ZERO_FEE_HEDGE' && styles.cashoutMethodChipActiveHedge
                        ]}
                        onPress={() => setCashoutMethod('ZERO_FEE_HEDGE')}
                      >
                        <Ionicons name="diamond" size={11} color={cashoutMethod === 'ZERO_FEE_HEDGE' ? '#38bdf8' : Colors.textMuted} />
                        <Text style={[
                          styles.cashoutMethodChipText,
                          cashoutMethod === 'ZERO_FEE_HEDGE' && { color: '#38bdf8', fontWeight: '900' }
                        ]}>
                          💎 ZERO-FEE HEDGE
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Pro Risk Guards: Order TTL & Slippage Buffer */}
            {strategyMode !== 'CRICKET_RUNS' && (
              <View style={styles.proGuardsContainer}>
                <View style={styles.proGuardsHeaderRow}>
                  <Ionicons name="shield-checkmark" size={14} color="#f59e0b" />
                  <Text style={styles.proGuardsTitle}>PRO RISK GUARDS: ORDER TTL & SLIPPAGE</Text>
                </View>

                {/* 1. Unmatched Order Auto-Cancel TTL */}
                <View style={styles.guardSettingRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.guardSettingLabel}>Auto-Cancel Unmatched (TTL)</Text>
                      <View style={[styles.guardStatusBadge, orderTtlEnabled ? styles.guardActiveBadge : styles.guardInactiveBadge]}>
                        <Text style={[styles.guardStatusBadgeText, { color: orderTtlEnabled ? '#10b981' : '#9ca3af' }]}>
                          {orderTtlEnabled ? `${orderTtlSeconds}s ACTIVE` : 'DISABLED'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.guardSettingDesc}>
                      {orderTtlEnabled
                        ? `Sends /bs/cancel-sap-bet if unmatched within ${orderTtlSeconds}s, preventing bad-odds execution overs later.`
                        : 'Disabled: Unmatched order will remain open on the exchange book.'}
                    </Text>
                  </View>
                  <Switch
                    value={orderTtlEnabled}
                    onValueChange={setOrderTtlEnabled}
                    trackColor={{ false: Colors.surfaceBorder, true: 'rgba(245, 158, 11, 0.4)' }}
                    thumbColor={orderTtlEnabled ? '#f59e0b' : Colors.textMuted}
                  />
                </View>

                {orderTtlEnabled && (
                  <View style={styles.guardChipsContainer}>
                    <Text style={styles.guardChipsLabel}>TTL WINDOW:</Text>
                    <View style={styles.guardChipsGroup}>
                      {[4, 6, 8, 12].map((sec) => (
                        <TouchableOpacity
                          key={sec}
                          style={[styles.guardChip, orderTtlSeconds === sec && styles.guardChipActive]}
                          onPress={() => setOrderTtlSeconds(sec)}
                        >
                          <Text style={[styles.guardChipText, orderTtlSeconds === sec && styles.guardChipTextActive]}>
                            {sec}s
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {/* 2. Slippage Buffer (Price Drift Tolerance) */}
                <View style={[styles.guardSettingRow, { borderBottomWidth: slippageToleranceEnabled ? 1 : 0 }]}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.guardSettingLabel}>Max Slippage Tolerance Guard</Text>
                      <View style={[styles.guardStatusBadge, slippageToleranceEnabled ? styles.guardActiveBadge : styles.guardInactiveBadge]}>
                        <Text style={[styles.guardStatusBadgeText, { color: slippageToleranceEnabled ? '#10b981' : '#9ca3af' }]}>
                          {slippageToleranceEnabled ? `${maxSlippageTicks}T ACTIVE` : 'DISABLED'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.guardSettingDesc}>
                      {slippageToleranceEnabled
                        ? `Aborts if market drops below ${calculateAcceptableOdds(parseFloat(triggerOdds) || 2.0, betType, maxSlippageTicks).toFixed(2)} (within ${maxSlippageTicks} ticks of ${parseFloat(triggerOdds) || 2.0}).`
                        : 'Disabled: Order places immediately at whatever live price is available.'}
                    </Text>
                  </View>
                  <Switch
                    value={slippageToleranceEnabled}
                    onValueChange={setSlippageToleranceEnabled}
                    trackColor={{ false: Colors.surfaceBorder, true: 'rgba(245, 158, 11, 0.4)' }}
                    thumbColor={slippageToleranceEnabled ? '#f59e0b' : Colors.textMuted}
                  />
                </View>

                {slippageToleranceEnabled && (
                  <View style={styles.guardChipsContainer}>
                    <Text style={styles.guardChipsLabel}>MAX ACCEPTABLE DRIFT:</Text>
                    <View style={styles.guardChipsGroup}>
                      {[1, 2, 3, 5].map((ticks) => (
                        <TouchableOpacity
                          key={ticks}
                          style={[styles.guardChip, maxSlippageTicks === ticks && styles.guardChipActive]}
                          onPress={() => setMaxSlippageTicks(ticks)}
                        >
                          <Text style={[styles.guardChipText, maxSlippageTicks === ticks && styles.guardChipTextActive]}>
                            {ticks}T
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* AUTOMATION SUMMARY PREVIEW */}
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Ionicons name="flash" size={14} color={Colors.primary} />
              <Text style={styles.previewTitle}>AUTOMATION RULE SUMMARY</Text>
            </View>
            <Text style={styles.previewText}>
              {strategyMode === 'BOOKMAKER' ? (
                `⚡ INSTANT 1s BOT: When Bookmaker runner "${selectedRunner?.runnerName || 'Team'}" odds reach ${oddsOperator} ${triggerOdds}, immediately stake ₹${stakeAmount} on ${betType} in <1s (Zero in-play delay)${autoCashoutAttached ? ` with Auto-Cashout at +${targetProfitPercent}% TP / -${stopLossPercent}% SL!` : '!'}`
              ) : strategyMode === 'CRICKET_RUNS' ? (
                `⚡ When "${selectedMarket?.marketName || 'Runs Market'}" reaches ${runsCondition} ${targetRuns} runs in ${selectedEvent?.eventName}, immediately place a ₹${stakeAmount} bet on ${fancySide}!`
              ) : strategyMode === 'FOOTBALL_GOALS' ? (
                `⚡ When "${selectedRunner?.runnerName || 'Goals Option'}" odds reach ${oddsOperator} ${triggerOdds || '--'} in ${selectedEvent?.eventName || 'Match'}, immediately stake ₹${stakeAmount} on ${betType}${autoCashoutAttached ? ` with Auto-Cashout at +${targetProfitPercent}% TP / -${stopLossPercent}% SL` : ''}${orderTtlEnabled ? ` • TTL ${orderTtlSeconds}s` : ''}${slippageToleranceEnabled ? ` • Slippage ${maxSlippageTicks}T (min ${calculateAcceptableOdds(parseFloat(triggerOdds) || 2.0, betType, maxSlippageTicks).toFixed(2)})` : ''}!`
              ) : (
                `⚡ When "${selectedRunner?.runnerName || 'Selection'}" odds reach ${oddsOperator} ${triggerOdds || '--'}, immediately stake ₹${stakeAmount} on ${betType}${autoCashoutAttached ? ` with Auto-Cashout at +${targetProfitPercent}% TP` : ''}${orderTtlEnabled ? ` • TTL ${orderTtlSeconds}s` : ''}${slippageToleranceEnabled ? ` • Slippage ${maxSlippageTicks}T (min ${calculateAcceptableOdds(parseFloat(triggerOdds) || 2.0, betType, maxSlippageTicks).toFixed(2)})` : ''}!`
              )}
            </Text>
          </View>

          {/* Create Rule Submit Button */}
          <TouchableOpacity style={styles.createRuleBtn} onPress={handleCreateRule}>
            <Ionicons name="hardware-chip" size={18} color="#000" />
            <Text style={styles.createRuleBtnText}>
              {strategyMode === 'BOOKMAKER'
                ? '⚡ ACTIVATE 1s BOOKMAKER BOT'
                : strategyMode === 'CRICKET_RUNS'
                  ? 'ACTIVATE CRICKET RUNS BOT'
                  : strategyMode === 'FOOTBALL_GOALS'
                    ? 'ACTIVATE GOALS ODDS BOT'
                    : 'ACTIVATE AUTO-STAKE BOT'}
            </Text>
          </TouchableOpacity>

          {/* Instant Bet Button (Without Activating Bot) */}
          <TouchableOpacity
            style={[styles.instantDirectBtn, isPlacingInstant && { opacity: 0.6 }]}
            onPress={handlePlaceInstantBet}
            disabled={isPlacingInstant}
          >
            <Ionicons name="flash" size={16} color="#10b981" />
            <Text style={styles.instantDirectBtnText}>
              {isPlacingInstant
                ? 'PLACING INSTANT BET...'
                : strategyMode === 'CRICKET_RUNS'
                  ? `⚡ PLACE INSTANT RUNS BET NOW (NO BOT)`
                  : strategyMode === 'FOOTBALL_GOALS'
                    ? `⚡ PLACE INSTANT GOALS BET NOW (NO BOT)`
                    : `⚡ PLACE INSTANT BET AT CURRENT ODDS (NO BOT)`}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      </ScrollView>

      {/* Edit Rule Modal (placed outside ScrollView to prevent Android touch responder jamming) */}
      <EditRuleModal
        visible={!!editingRule}
        rule={editingRule}
        onClose={() => setEditingRule(null)}
        onSave={(ruleId, updates) => botEngine.updateRule(ruleId, updates)}
      />

      {/* Edit Cashout Modal for Live Positions triggered by rules */}
      <EditCashoutModal
        visible={!!editingCashoutPosition}
        position={editingCashoutPosition}
        onClose={() => setEditingCashoutPosition(null)}
        onSave={(positionId, config) => {
          botEngine.updatePositionAutoCashout(positionId, config);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollArea: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 50,
  },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    gap: 6,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  segmentBtnActive: {
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  segmentBtnText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  segmentBtnTextActive: {
    color: Colors.primary,
  },
  failedBadgeDot: {
    backgroundColor: Colors.loss,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  failedBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '900',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    marginBottom: 14,
  },
  miniStat: {
    flex: 1,
    alignItems: 'center',
  },
  miniStatLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    marginBottom: 2,
  },
  miniStatValue: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  miniStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.surfaceBorder,
  },
  newBotQuickBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    marginLeft: 8,
  },
  newBotQuickBtnText: {
    color: '#000',
    fontSize: 10,
    fontWeight: '900',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 6,
  },
  emptySubtitle: {
    color: Colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 20,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  emptyPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyPrimaryBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '900',
  },
  emptySecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.cardBg,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  emptySecondaryBtnText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  strategyTabsRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  strategyTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  strategyTabActiveBm: {
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  strategyTabActiveRuns: {
    backgroundColor: 'rgba(241, 196, 15, 0.2)',
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  strategyTabActiveGoals: {
    backgroundColor: 'rgba(0, 229, 255, 0.2)',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  strategyTabActiveOdds: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1,
    borderColor: Colors.profit,
  },
  strategyTabText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  strategyTabTextActiveBm: {
    color: '#f59e0b',
  },
  bmNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  bmNoticeTitle: {
    color: '#f59e0b',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  bmNoticeText: {
    color: '#fde68a',
    fontSize: 9.5,
    fontWeight: '600',
    lineHeight: 13,
  },
  strategyTabTextActiveRuns: {
    color: Colors.accent,
  },
  strategyTabTextActiveGoals: {
    color: Colors.primary,
  },
  strategyTabTextActiveOdds: {
    color: Colors.profit,
  },
  card: {
    backgroundColor: Colors.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 14,
    marginBottom: 14,
  },
  runsCardHighlight: {
    borderColor: 'rgba(241, 196, 15, 0.4)',
    backgroundColor: 'rgba(241, 196, 15, 0.03)',
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  stepBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: '#000',
    fontSize: 11,
    fontWeight: '900',
  },
  stepTitle: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  subLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  horizontalScroll: {
    marginHorizontal: -4,
  },
  eventChip: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    marginHorizontal: 4,
    maxWidth: 220,
  },
  eventChipActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  eventChipText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  eventChipTextActive: {
    color: Colors.primary,
  },
  competitionText: {
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  liveLineIndicator: {
    backgroundColor: 'rgba(241, 196, 15, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveLineText: {
    color: Colors.accent,
    fontSize: 10,
    fontWeight: '800',
  },
  marketsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  marketSelectBtn: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    minWidth: '47%',
  },
  marketSelectBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  marketSelectName: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  marketSelectNameActive: {
    color: Colors.primary,
  },
  marketSelectRuns: {
    color: Colors.accent,
    fontSize: 10,
    marginTop: 2,
    fontWeight: '600',
  },
  opBtnGroup: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  opBtn: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  opBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  opBtnText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  opBtnTextActive: {
    color: Colors.primary,
  },
  stepperContainer: {
    marginBottom: 12,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  stepperInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 38,
  },
  runsTextInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  inputSubUnit: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  yesNoButtonGroup: {
    flexDirection: 'row',
    gap: 10,
  },
  yesNoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  yesBtn: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  yesBtnActive: {
    backgroundColor: Colors.profit,
    borderColor: Colors.profit,
  },
  noBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  noBtnActive: {
    backgroundColor: Colors.lay,
    borderColor: Colors.lay,
  },
  yesNoText: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '900',
  },
  yesNoTextActive: {
    color: '#000',
  },
  runnersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  runnerSelectBox: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: Colors.surface,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  runnerSelectBoxActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  runnerSelectName: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 4,
  },
  runnerSelectNameActive: {
    color: Colors.primary,
  },
  miniOddsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  miniBack: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '800',
  },
  miniLay: {
    color: Colors.lay,
    fontSize: 10,
    fontWeight: '800',
  },
  betTypeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  betTypeBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
  },
  backBtn: {
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
    borderColor: Colors.primary,
  },
  backBtnActive: {
    backgroundColor: Colors.primary,
  },
  layBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: Colors.lay,
  },
  layBtnActive: {
    backgroundColor: Colors.lay,
  },
  betTypeText: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '900',
  },
  betTypeTextActive: {
    color: '#000',
  },
  stakeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  availText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  stakeInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 8,
    color: Colors.text,
    fontSize: 16,
    fontWeight: '900',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  quickAmountsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  quickAmtBtn: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  quickAmtBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  quickAmtText: {
    color: Colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  quickAmtTextActive: {
    color: Colors.primary,
  },
  cashoutBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
  },
  cashoutHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cashoutHeaderTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cashoutLabel: {
    color: Colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  cashoutParamsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  halfCol: {
    flex: 1,
  },
  miniLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    marginBottom: 4,
  },
  cashoutInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 6,
    color: Colors.text,
    fontSize: 13,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  cashoutProjectionBanner: {
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  cashoutProjectionText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  individualCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
  },
  individualHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  individualLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  individualTitle: {
    fontSize: 11,
    fontWeight: '800',
  },
  individualBody: {
    marginTop: 8,
  },
  inputWithSuffix: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 6,
    paddingHorizontal: 10,
  },
  inputPrefix: {
    fontSize: 14,
    fontWeight: '800',
    marginRight: 4,
  },
  inputSuffix: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
    marginLeft: 4,
  },
  individualInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 6,
  },
  individualProjection: {
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 5,
  },
  proGuardsContainer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
  },
  proGuardsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  proGuardsTitle: {
    color: '#f59e0b',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  guardSettingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  guardSettingLabel: {
    color: Colors.text,
    fontSize: 10.5,
    fontWeight: '700',
  },
  guardStatusBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  guardActiveBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  guardInactiveBadge: {
    backgroundColor: 'rgba(156, 163, 175, 0.12)',
    borderColor: 'rgba(156, 163, 175, 0.3)',
  },
  guardStatusBadgeText: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  guardChipsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 4,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  guardChipsLabel: {
    color: Colors.textMuted,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  guardSettingDesc: {
    color: Colors.textMuted,
    fontSize: 8.5,
    marginTop: 1.5,
    lineHeight: 11,
  },
  guardChipsGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  guardChip: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  guardChipActive: {
    borderColor: '#f59e0b',
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
  },
  guardChipText: {
    color: Colors.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
  },
  guardChipTextActive: {
    color: '#f59e0b',
    fontWeight: '900',
  },
  previewCard: {
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.3)',
    padding: 12,
    marginBottom: 16,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  previewTitle: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  previewText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
  },
  createRuleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 10,
    marginTop: 4,
  },
  createRuleBtnText: {
    color: '#000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  layExplainerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(232, 67, 147, 0.08)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(232, 67, 147, 0.3)',
    padding: 10,
    marginTop: 10,
  },
  layExplainerCol: {
    flex: 1,
  },
  layExplainerTitle: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 2,
  },
  layExplainerDesc: {
    color: Colors.textMuted,
    fontSize: 10,
    lineHeight: 14,
  },
  trailingSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  trailingSwitchLabel: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
  },
  trailingSwitchDesc: {
    color: Colors.textMuted,
    fontSize: 8.5,
    marginTop: 1,
    lineHeight: 11,
  },
  cashoutMethodRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  cashoutMethodLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  cashoutMethodChips: {
    flexDirection: 'row',
    gap: 6,
  },
  cashoutMethodChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingVertical: 6,
    borderRadius: 6,
  },
  cashoutMethodChipActive: {
    borderColor: '#ffcc00',
    backgroundColor: 'rgba(255, 204, 0, 0.1)',
  },
  cashoutMethodChipActiveHedge: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
  },
  cashoutMethodChipText: {
    color: Colors.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
  },
  cashoutMethodChipTextActive: {
    color: '#ffcc00',
    fontWeight: '900',
  },
  instantDirectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0c1a13',
    borderWidth: 1,
    borderColor: '#10b981',
    borderRadius: 10,
    paddingVertical: 13,
    marginTop: 10,
  },
  instantDirectBtnText: {
    color: '#10b981',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  marketLoadingBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 8,
    padding: 12,
  },
  marketEmptyText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  syncMarketsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
  },
  syncMarketsBtnText: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '800',
  },
  liveLineSuspended: {
    backgroundColor: 'rgba(156, 163, 175, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveLineSuspendedText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  marketSelectOdds: {
    color: '#38bdf8',
    fontSize: 10,
    marginTop: 2,
    fontWeight: '700',
  },
  liveResetChip: {
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveResetChipText: {
    color: Colors.primary,
    fontSize: 9.5,
    fontWeight: '800',
  },
});

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  Switch,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { botEngine } from '../services/botEngine';
import { storageService } from '../services/storage';
import { BetType, MarketCategory, EventData, Market, Runner } from '../types';

export interface QuickStakeTarget {
  event: EventData;
  market: Market;
  runner: Runner;
  betType: BetType;
  price: number;
  marketCategory: MarketCategory;
  runsLine?: number;
  fancySide?: 'YES' | 'NO';
  goalsLine?: string;
}

interface QuickStakeModalProps {
  visible: boolean;
  target: QuickStakeTarget | null;
  onClose: () => void;
  onViewBots?: () => void;
  onViewPositions?: () => void;
}

export const QuickStakeModal: React.FC<QuickStakeModalProps> = ({
  visible,
  target,
  onClose,
  onViewBots,
  onViewPositions,
}) => {
  const isRuns = target?.marketCategory === 'CRICKET_RUNS';
  const liveRunnerRuns =
    typeof target?.runsLine === 'number' && !isNaN(target.runsLine)
      ? target.runsLine
      : typeof target?.runner?.runsLine === 'number' && !isNaN(target.runner.runsLine)
        ? target.runner.runsLine
        : typeof target?.market?.runsLine === 'number' && !isNaN(target.market.runsLine)
          ? target.market.runsLine
          : undefined;
  const initialRuns = liveRunnerRuns;
  const initialOdds = target?.price ? target.price.toFixed(2) : '1.95';

  // Mode: Instant Bet at Current Odds vs Automated Bot Rule
  const [betMode, setBetMode] = useState<'INSTANT' | 'BOT'>('INSTANT');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastAction, setLastAction] = useState<'INSTANT' | 'BOT'>('INSTANT');
  const [lastPlacedBetId, setLastPlacedBetId] = useState<string | null>(null);

  // Condition State
  const [targetRunsVal, setTargetRunsVal] = useState<string>(initialRuns !== undefined ? String(initialRuns) : '');
  const [runsCondition, setRunsCondition] = useState<'<=' | '>=' | '=='>('<=');

  const [triggerOddsVal, setTriggerOddsVal] = useState<string>(initialOdds);
  const [oddsCondition, setOddsCondition] = useState<'>=' | '<=' | '=='>('>=');

  // Stake Amount
  const [stakeAmount, setStakeAmount] = useState<string>('1000');

  // Auto-Cashout Settings (Separate Toggles for TP and SL)
  const [takeProfitEnabled, setTakeProfitEnabled] = useState<boolean>(!isRuns);
  const [stopLossEnabled, setStopLossEnabled] = useState<boolean>(!isRuns);
  const [targetProfit, setTargetProfit] = useState<string>('25');
  const [stopLoss, setStopLoss] = useState<string>('15');

  const autoCashoutEnabled = takeProfitEnabled || stopLossEnabled;

  // Success Confirmation State
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [wallet, setWallet] = useState(botEngine.getWallet());

  useEffect(() => {
    if (visible && target) {
      setIsSuccess(false);
      setIsSubmitting(false);
      setLastPlacedBetId(null);
      setWallet(botEngine.getWallet());
      if (target.marketCategory === 'CRICKET_RUNS') {
        const nextRuns =
          typeof target.runsLine === 'number' && !isNaN(target.runsLine)
            ? target.runsLine
            : typeof target.runner?.runsLine === 'number' && !isNaN(target.runner.runsLine)
              ? target.runner.runsLine
              : typeof target.market?.runsLine === 'number' && !isNaN(target.market.runsLine)
                ? target.market.runsLine
                : undefined;
        setTargetRunsVal(nextRuns !== undefined ? String(nextRuns) : '');
        setRunsCondition('<=');
      } else {
        setTriggerOddsVal(target.price ? target.price.toFixed(2) : '1.95');
        setOddsCondition(target.betType === 'BACK' ? '>=' : '<=');
      }
    }
  }, [visible, target]);

  if (!target && !visible) return null;

  const event = target?.event || ({} as EventData);
  const market = target?.market || ({} as Market);
  const runner = target?.runner || ({} as Runner);
  const betType = target?.betType || 'BACK';
  const price = target?.price || 1.95;
  const marketCategory = target?.marketCategory || 'MATCH_ODDS';
  const fancySide = target?.fancySide;
  const isGoals = marketCategory === 'FOOTBALL_GOALS';

  const handleAdjustRuns = (delta: number) => {
    const parsed = parseInt(targetRunsVal, 10);
    const current = !isNaN(parsed) ? parsed : (initialRuns ?? 0);
    setTargetRunsVal(String(Math.max(1, current + delta)));
  };

  const modalParsedStake = parseFloat(stakeAmount) || 0;
  const modalEffectiveOdds = (betMode === 'INSTANT' ? price : null) || parseFloat(triggerOddsVal) || 1.95;
  const modalPotentialProfit = betType === 'BACK'
    ? +(modalParsedStake * Math.max(0, modalEffectiveOdds - 1)).toFixed(2)
    : modalParsedStake;
  const modalLiability = betType === 'LAY'
    ? +(modalParsedStake * Math.max(0, modalEffectiveOdds - 1)).toFixed(2)
    : modalParsedStake;
  const modalTp = parseFloat(targetProfit) || 25;
  const modalSl = parseFloat(stopLoss) || 15;
  const modalProjectedTp = +((modalPotentialProfit * modalTp) / 100).toFixed(2);
  const modalProjectedSl = -+((modalLiability * modalSl) / 100).toFixed(2);

  const handleAdjustOdds = (delta: number) => {
    const current = parseFloat(triggerOddsVal) || 1.95;
    setTriggerOddsVal(Math.max(1.01, +(current + delta).toFixed(2)).toFixed(2));
  };

  // Place Instant Bet at Current Odds / Runs WITHOUT Activating Bot
  const handlePlaceInstantBet = async () => {
    const amount = parseFloat(stakeAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid stake amount (min ₹100)');
      return;
    }

    setIsSubmitting(true);
    try {
      const currentOddsNum = price || parseFloat(triggerOddsVal) || 1.95;
      const parsedManualRuns = parseInt(targetRunsVal, 10);
      const currentRunsNum = initialRuns !== undefined
        ? initialRuns
        : (!isNaN(parsedManualRuns) && parsedManualRuns > 0 ? parsedManualRuns : undefined);
      if (isRuns && currentRunsNum === undefined) {
        alert('No live runs line is available for this market right now.');
        setIsSubmitting(false);
        return;
      }
      const tp = parseFloat(targetProfit);
      const sl = parseFloat(stopLoss);

      const res = await botEngine.placeInstantBet({
        sportId: event.sportId,
        eventId: event.eventId,
        eventName: event.eventName,
        marketId: market.marketId,
        marketName: market.marketName,
        marketType: market.marketType || (isRuns ? 'FANCY' : 'MO'),
        marketCategory,
        runnerId: runner.runnerId,
        runnerName: isRuns
          ? `${fancySide || runner.fancySide || 'YES'} (${currentRunsNum} Runs)`
          : runner.runnerName,
        betType: isRuns ? (fancySide === 'YES' ? 'BACK' : 'LAY') : betType,
        oddValue: isRuns ? (runner.rate || 100) : currentOddsNum,
        runValue: isRuns ? currentRunsNum : undefined,
        stake: amount,
        autoCashoutAttached: autoCashoutEnabled,
        takeProfitEnabled,
        stopLossEnabled,
        targetProfitPercent: takeProfitEnabled ? tp : undefined,
        stopLossPercent: stopLossEnabled ? sl : undefined,
        cashoutMethod: 'FAIRPLAY_CASHOUT',
      });

      if (!res.success) {
        alert(res.error || 'Instant bet placement failed on exchange.');
      } else {
        setLastPlacedBetId(res.betId || null);
        setLastAction('INSTANT');
        setIsSuccess(true);
      }
    } catch (err: any) {
      alert(err.message || 'Error executing instant bet');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeployBot = async () => {
    const amount = parseFloat(stakeAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid stake amount (min ₹100)');
      return;
    }

    const proGuards = await storageService.getProRiskGuardsConfig();
    const effectiveTtlEnabled = proGuards.orderTtlEnabled ?? false;
    const effectiveTtlSeconds = proGuards.defaultTtlSeconds || 6;

    if (isRuns) {
      const runsTarget = parseInt(targetRunsVal, 10);
      if (isNaN(runsTarget) || runsTarget <= 0) {
        alert('Please enter a valid target runs value');
        return;
      }

      const side = fancySide || (runner.fancySide ?? 'YES');
      const ruleName = `${market.marketName}: Runs ${runsCondition} ${runsTarget} (${side})`;

      await botEngine.addRule({
        id: 'rule_runs_' + Date.now(),
        name: ruleName,
        enabled: true,
        sportId: event.sportId,
        eventId: event.eventId,
        eventName: event.eventName,
        marketId: market.marketId,
        marketName: market.marketName,
        marketType: 'FANCY',
        marketCategory: 'CRICKET_RUNS',
        btype: market.btype,
        oddsType: market.oddsType,
        betDelay: market.betDelay,
        runnerId: runner.runnerId,
        runnerName: `${side} (${runsTarget} Runs)`,
        betType: side === 'YES' ? 'BACK' : 'LAY',
        fancySide: side,
        targetRuns: runsTarget,
        runsCondition,
        currentRuns: market.runsLine || runsTarget,
        conditionOperator: runsCondition,
        triggerOdds: runner.rate || 100,
        stakeType: 'FIXED',
        stakeAmount: amount,
        orderTtlEnabled: effectiveTtlEnabled,
        orderTtlSeconds: effectiveTtlSeconds,
        autoCashoutAttached: false,
        isSimulated: wallet.isSimulationMode,
        status: 'WATCHING',
        createdAt: Date.now(),
      });
    } else {
      const targetOdds = parseFloat(triggerOddsVal);
      if (isNaN(targetOdds) || targetOdds < 1.01) {
        alert('Please enter valid trigger odds (minimum 1.01)');
        return;
      }

      const tp = parseFloat(targetProfit);
      const sl = parseFloat(stopLoss);

      const ruleName = isGoals
        ? `Goals: ${runner.runnerName} @ ${oddsCondition} ${targetOdds}`
        : `${betType} ${runner.runnerName} @ ${oddsCondition} ${targetOdds}`;

      await botEngine.addRule({
        id: 'rule_odds_' + Date.now(),
        name: ruleName,
        enabled: true,
        sportId: event.sportId,
        eventId: event.eventId,
        eventName: event.eventName,
        marketId: market.marketId,
        marketName: market.marketName,
        marketType: market.marketType || 'MO',
        marketCategory: isGoals ? 'FOOTBALL_GOALS' : 'MATCH_ODDS',
        btype: market.btype,
        oddsType: market.oddsType,
        betDelay: market.betDelay,
        runnerId: runner.runnerId,
        runnerName: runner.runnerName,
        goalsLine: isGoals ? runner.runnerName : undefined,
        betType,
        conditionOperator: oddsCondition,
        triggerOdds: targetOdds,
        stakeType: 'FIXED',
        stakeAmount: amount,
        orderTtlEnabled: effectiveTtlEnabled,
        orderTtlSeconds: effectiveTtlSeconds,
        slippageToleranceEnabled: proGuards.slippageToleranceEnabled ?? false,
        maxSlippageTicks: proGuards.slippageToleranceEnabled ? proGuards.defaultSlippageTicks : undefined,
        autoCashoutAttached: autoCashoutEnabled,
        takeProfitEnabled,
        stopLossEnabled,
        targetProfitPercent: takeProfitEnabled ? tp : undefined,
        stopLossPercent: stopLossEnabled ? sl : undefined,
        cashoutMethod: 'FAIRPLAY_CASHOUT',
        isSimulated: wallet.isSimulationMode,
        status: 'WATCHING',
        createdAt: Date.now(),
      });
    }

    setLastAction('BOT');
    setIsSuccess(true);
  };

  return (
    <Modal
      visible={visible && !!target}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.sheetContainer}>
          {/* Sheet Drag Handle */}
          <View style={styles.handleBar} />

              {/* Close Button Top Right */}
              <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                <Ionicons name="close" size={20} color={Colors.textMuted} />
              </TouchableOpacity>

              {isSuccess ? (
                /* SUCCESS VIEW (INSTANT OR BOT) */
                <View style={styles.successContainer}>
                  <View style={[styles.successIconCircle, lastAction === 'INSTANT' && { backgroundColor: '#10b981' }]}>
                    <Ionicons name={lastAction === 'INSTANT' ? 'flash' : 'checkmark-sharp'} size={32} color="#000" />
                  </View>
                  <Text style={styles.successTitle}>
                    {lastAction === 'INSTANT' ? '⚡ INSTANT BET PLACED!' : 'BOT DEPLOYED & WATCHING!'}
                  </Text>
                  <Text style={styles.successSubtitle}>
                    {lastAction === 'INSTANT'
                      ? isRuns
                        ? `Successfully placed ₹${stakeAmount} on "${runner.runnerName}" (${initialRuns ?? '--'} Runs). Order #${lastPlacedBetId || 'N/A'}.`
                        : `Successfully placed ₹${stakeAmount} on ${betType} "${runner.runnerName}" at current odds ${price ? price.toFixed(2) : triggerOddsVal}. Order #${lastPlacedBetId || 'N/A'}.`
                      : isRuns
                        ? `Monitoring live line for "${market.marketName}". Will auto-stake ₹${stakeAmount} when runs ${runsCondition} ${targetRunsVal}.`
                        : `Monitoring "${runner.runnerName}". Will auto-stake ₹${stakeAmount} on ${betType} when odds ${oddsCondition} ${triggerOddsVal}.`}
                  </Text>

                  {lastAction === 'INSTANT' && (
                    <View style={styles.noBotNotice}>
                      <Ionicons name="checkmark-circle" size={15} color="#10b981" />
                      <Text style={styles.noBotNoticeText}>
                        Zero bot rules activated. This bet is live on Fairplay and tracked under Open Bets & Cashout.
                      </Text>
                    </View>
                  )}

                  <View style={styles.successActionsRow}>
                    <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
                      <Text style={styles.doneBtnText}>Keep Browsing</Text>
                    </TouchableOpacity>

                    {lastAction === 'INSTANT' ? (
                      <TouchableOpacity
                        style={[styles.viewBotsBtn, { backgroundColor: '#10b981' }]}
                        onPress={() => {
                          onClose();
                          if (onViewPositions) onViewPositions();
                          else if (onViewBots) onViewBots();
                        }}
                      >
                        <Ionicons name="wallet-outline" size={15} color="#000" />
                        <Text style={styles.viewBotsBtnText}>View Open Bets</Text>
                      </TouchableOpacity>
                    ) : (
                      onViewBots && (
                        <TouchableOpacity
                          style={styles.viewBotsBtn}
                          onPress={() => {
                            onClose();
                            onViewBots();
                          }}
                        >
                          <Ionicons name="hardware-chip" size={15} color="#000" />
                          <Text style={styles.viewBotsBtnText}>View Active Bots</Text>
                        </TouchableOpacity>
                      )
                    )}
                  </View>
                </View>
              ) : (
                /* STAKE & CONDITION CONFIGURATION */
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled={true}
                  contentContainerStyle={styles.sheetContent}
                >
                  {/* Top Match Header */}
                  <View style={styles.sheetHeader}>
                    <View style={styles.eventInfoRow}>
                      <Text style={styles.eventCompetition} numberOfLines={1}>
                        {event.competitionName || 'In-Play Exchange'}
                      </Text>
                      <View style={styles.livePill}>
                        <View style={styles.pulseDot} />
                        <Text style={styles.livePillText}>LIVE IN-PLAY</Text>
                      </View>
                    </View>
                    <Text style={styles.sheetEventName} numberOfLines={1}>
                      {event.eventName}
                    </Text>
                  </View>

                  {/* Mode Selector Toggle: Instant Bet vs Automated Bot */}
                  <View style={styles.modeToggleRow}>
                    <TouchableOpacity
                      style={[styles.modeToggleBtn, betMode === 'INSTANT' && styles.modeToggleBtnActiveInstant]}
                      onPress={() => setBetMode('INSTANT')}
                    >
                      <Ionicons name="flash" size={13} color={betMode === 'INSTANT' ? '#000000' : '#10b981'} />
                      <Text style={[styles.modeToggleBtnText, betMode === 'INSTANT' && styles.modeToggleBtnTextActiveInstant]}>
                        ⚡ INSTANT BET (NO BOT)
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.modeToggleBtn, betMode === 'BOT' && styles.modeToggleBtnActiveBot]}
                      onPress={() => setBetMode('BOT')}
                    >
                      <Ionicons name="hardware-chip" size={13} color={betMode === 'BOT' ? '#000000' : Colors.primary} />
                      <Text style={[styles.modeToggleBtnText, betMode === 'BOT' && styles.modeToggleBtnTextActiveBot]}>
                        🤖 AUTOMATED BOT
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {betMode === 'INSTANT' && (
                    <View style={styles.instantNoticeBanner}>
                      <Ionicons name="flash" size={14} color="#10b981" />
                      <Text style={styles.instantNoticeText}>
                        {isRuns
                          ? `Places bet immediately at current line of ${initialRuns ?? '--'} runs. Zero bot rules created or activated.`
                          : isGoals
                            ? `Places bet immediately at current odds of ${price ? price.toFixed(2) : triggerOddsVal}. Zero bot rules created or activated.`
                            : `Places bet immediately at current odds of ${price ? price.toFixed(2) : triggerOddsVal}. Zero bot rules created or activated.`}
                      </Text>
                    </View>
                  )}

                  {/* Target Selection Card */}
                  <View style={[styles.selectionBanner, isRuns && styles.selectionBannerRuns]}>
                    <View style={styles.selectionLeft}>
                      <Text style={styles.selectionMarketName}>{market.marketName}</Text>
                      <View style={styles.selectionBadgeRow}>
                        <View style={[
                          styles.sideBadge,
                          isRuns
                            ? (fancySide === 'YES' ? styles.sideBadgeYes : styles.sideBadgeNo)
                            : (betType === 'BACK' ? styles.sideBadgeBack : styles.sideBadgeLay)
                        ]}>
                          <Text style={styles.sideBadgeText}>
                            {isRuns
                              ? `${fancySide || runner.fancySide || 'YES'} (${runner.runsLine ?? initialRuns ?? '--'})`
                              : `${betType} ${runner.runnerName}`}
                          </Text>
                        </View>
                        <Text style={styles.currentPriceText}>
                          {isRuns ? `Rate: ${runner.rate || 100}` : `@ ${price ? price.toFixed(2) : '-'}`}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Conditional Stepper ONLY shown in BOT mode */}
                  {betMode === 'BOT' && (
                    <View style={styles.cardSection}>
                      <View style={styles.sectionTitleRow}>
                        <Ionicons name="flash-outline" size={14} color={Colors.primary} />
                        <Text style={styles.sectionTitle}>
                          {isRuns ? 'AUTO-STAKE RUNS CONDITION' : 'AUTO-STAKE ODDS CONDITION'}
                        </Text>
                      </View>

                      {isRuns ? (
                        /* Runs Condition Builder */
                        <View>
                          {/* Operator Selector */}
                          <View style={styles.opGroup}>
                            {[
                              { op: '<=', label: '<= Reaches / Drops To' },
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

                          {/* Stepper Input */}
                          <View style={styles.stepperRow}>
                            <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustRuns(-1)}>
                              <Ionicons name="remove" size={18} color="#fff" />
                            </TouchableOpacity>
                            <View style={styles.stepInputWrap}>
                              <TextInput
                                style={styles.stepInput}
                                value={targetRunsVal}
                                onChangeText={setTargetRunsVal}
                                keyboardType="numeric"
                                placeholder="--"
                                placeholderTextColor={Colors.textMuted}
                              />
                              <Text style={styles.stepUnit}>Runs</Text>
                            </View>
                            <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustRuns(1)}>
                              <Ionicons name="add" size={18} color="#fff" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : (
                        /* Odds Condition Builder */
                        <View>
                          {/* Operator Selector */}
                          <View style={styles.opGroup}>
                            {[
                              { op: '>=', label: '>= Greater or Equal' },
                              { op: '<=', label: '<= Lower or Equal' },
                              { op: '==', label: '== Exact Price' },
                            ].map((item) => (
                              <TouchableOpacity
                                key={item.op}
                                style={[styles.opBtn, oddsCondition === item.op && styles.opBtnActive]}
                                onPress={() => setOddsCondition(item.op as any)}
                              >
                                <Text style={[styles.opBtnText, oddsCondition === item.op && styles.opBtnTextActive]}>
                                  {item.label}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>

                          {/* Stepper Input */}
                          <View style={styles.stepperRow}>
                            <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustOdds(-0.05)}>
                              <Ionicons name="remove" size={18} color="#fff" />
                            </TouchableOpacity>
                            <View style={styles.stepInputWrap}>
                              <TextInput
                                style={styles.stepInput}
                                value={triggerOddsVal}
                                onChangeText={setTriggerOddsVal}
                                keyboardType="numeric"
                                placeholder="1.95"
                                placeholderTextColor={Colors.textMuted}
                              />
                              <Text style={styles.stepUnit}>Odds</Text>
                            </View>
                            <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustOdds(0.05)}>
                              <Ionicons name="add" size={18} color="#fff" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Stake Amount Selector */}
                  <View style={styles.cardSection}>
                    <View style={styles.stakeHeaderRow}>
                      <Text style={styles.sectionTitle}>STAKE AMOUNT (₹ INR)</Text>
                      <Text style={styles.availableBalanceText}>
                        Avail: ₹{wallet.availableBalance.toLocaleString('en-IN')}
                      </Text>
                    </View>

                    <TextInput
                      style={styles.stakeAmountInput}
                      value={stakeAmount}
                      onChangeText={setStakeAmount}
                      keyboardType="numeric"
                      placeholder="1000"
                      placeholderTextColor={Colors.textMuted}
                    />

                    {/* Quick Amount Chips */}
                    <View style={styles.quickChipsRow}>
                      {['500', '1000', '2500', '5000', '10000'].map((amt) => (
                        <TouchableOpacity
                          key={amt}
                          style={[styles.quickChip, stakeAmount === amt && styles.quickChipActive]}
                          onPress={() => setStakeAmount(amt)}
                        >
                          <Text style={[styles.quickChipText, stakeAmount === amt && styles.quickChipTextActive]}>
                            ₹{amt}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Dedicated LAY Liability & Exposure Breakdown */}
                    {!isRuns && betType === 'LAY' && (
                      <View style={styles.layInfoBanner}>
                        <View style={styles.layInfoRow}>
                          <Text style={styles.layInfoLabel}>BACKER STAKE:</Text>
                          <Text style={styles.layInfoValue}>₹{(parseFloat(stakeAmount) || 0).toLocaleString('en-IN')}</Text>
                        </View>
                        <View style={styles.layInfoRow}>
                          <Text style={styles.layInfoLabel}>DEDUCTED LIABILITY (RISK):</Text>
                          <Text style={[styles.layInfoValue, { color: Colors.loss, fontWeight: '800' }]}>
                            ₹{((parseFloat(stakeAmount) || 0) * (Math.max(1, parseFloat(triggerOddsVal) || 1.10) - 1)).toFixed(2)}
                          </Text>
                        </View>
                        <Text style={styles.layExplanationNote}>
                          • Only ₹{((parseFloat(stakeAmount) || 0) * (Math.max(1, parseFloat(triggerOddsVal) || 1.10) - 1)).toFixed(2)} will be deducted from your wallet balance.
                          {'\n'}• If {runner.runnerName} loses, you keep the full ₹{stakeAmount} backer stake!
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Auto-Cashout Protection (Non-Runs Only) */}
                  {!isRuns && (
                    <View style={styles.cardSection}>
                      <View style={styles.cashoutTitleRow}>
                        <Ionicons name="shield-checkmark" size={15} color={Colors.profit} />
                        <Text style={styles.sectionTitle}>AUTO-CASHOUT PROTECTION</Text>
                      </View>
                      <Text style={styles.cashoutSubtitle}>
                        Separate toggle controls for profit-locking and loss-protection.
                      </Text>

                      {/* Separate Take Profit (TP) Toggle Card */}
                      <View style={styles.individualCashoutCard}>
                        <View style={styles.individualCashoutHeader}>
                          <View style={styles.individualCashoutLabelRow}>
                            <Ionicons name="trending-up" size={14} color={Colors.profit} />
                            <Text style={[styles.individualCashoutTitle, { color: Colors.profit }]}>
                              🎯 TAKE PROFIT (TP)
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
                          <View style={styles.individualCashoutBody}>
                            <View style={styles.inputWithSuffixRow}>
                              <Text style={[styles.inputPrefixText, { color: Colors.profit }]}>+</Text>
                              <TextInput
                                style={styles.individualMiniInput}
                                value={targetProfit}
                                onChangeText={setTargetProfit}
                                keyboardType="numeric"
                                placeholder="25"
                                placeholderTextColor={Colors.textMuted}
                              />
                              <Text style={styles.inputSuffixText}>% Profit</Text>
                            </View>
                            <Text style={styles.cashoutInlineProjection}>
                              Trigger at <Text style={{ color: Colors.profit, fontWeight: '800' }}>+₹{modalProjectedTp}</Text> ({modalTp}% of ₹{modalPotentialProfit} potential profit)
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* Separate Stop Loss (SL) Toggle Card */}
                      <View style={[styles.individualCashoutCard, { marginTop: 8 }]}>
                        <View style={styles.individualCashoutHeader}>
                          <View style={styles.individualCashoutLabelRow}>
                            <Ionicons name="shield-outline" size={14} color={Colors.loss} />
                            <Text style={[styles.individualCashoutTitle, { color: Colors.loss }]}>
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
                          <View style={styles.individualCashoutBody}>
                            <View style={styles.inputWithSuffixRow}>
                              <Text style={[styles.inputPrefixText, { color: Colors.loss }]}>-</Text>
                              <TextInput
                                style={styles.individualMiniInput}
                                value={stopLoss}
                                onChangeText={setStopLoss}
                                keyboardType="numeric"
                                placeholder="15"
                                placeholderTextColor={Colors.textMuted}
                              />
                              <Text style={styles.inputSuffixText}>% Loss</Text>
                            </View>
                            <Text style={styles.cashoutInlineProjection}>
                              Cut loss at <Text style={{ color: Colors.loss, fontWeight: '800' }}>{modalProjectedSl}</Text> ({modalSl}% of ₹{modalLiability} liability risk)
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Plain English Rule Summary for BOT mode */}
                  {betMode === 'BOT' ? (
                    <View style={styles.summaryBox}>
                      <Ionicons name="information-circle-outline" size={15} color={Colors.primary} />
                      <Text style={styles.summaryText}>
                        {isRuns
                          ? `When line reaches ${runsCondition} ${targetRunsVal} runs, immediately stake ₹${stakeAmount} on ${fancySide || runner.fancySide || 'YES'}.`
                          : betType === 'LAY'
                            ? `When odds reach ${oddsCondition} ${triggerOddsVal}, immediately place LAY for ₹${stakeAmount} stake (deducts ₹${((parseFloat(stakeAmount) || 0) * (Math.max(1, parseFloat(triggerOddsVal) || 1.10) - 1)).toFixed(2)} liability from your balance)${
                                !autoCashoutEnabled ? '.' : takeProfitEnabled && stopLossEnabled ? ` with +${targetProfit}% TP (+₹${modalProjectedTp}) and -${stopLoss}% SL (${modalProjectedSl}) cashout.` : takeProfitEnabled ? ` with +${targetProfit}% TP (+₹${modalProjectedTp}) cashout.` : ` with -${stopLoss}% SL (${modalProjectedSl}) protection.`
                              }`
                            : `When odds reach ${oddsCondition} ${triggerOddsVal}, immediately stake ₹${stakeAmount} on ${betType}${
                                !autoCashoutEnabled ? '.' : takeProfitEnabled && stopLossEnabled ? ` with +${targetProfit}% TP (+₹${modalProjectedTp}) and -${stopLoss}% SL (${modalProjectedSl}) cashout.` : takeProfitEnabled ? ` with +${targetProfit}% TP (+₹${modalProjectedTp}) cashout.` : ` with -${stopLoss}% SL (${modalProjectedSl}) protection.`
                              }`}
                      </Text>
                    </View>
                  ) : (
                    <View style={[styles.summaryBox, { backgroundColor: 'rgba(16, 185, 129, 0.08)', borderColor: 'rgba(16, 185, 129, 0.3)' }]}>
                      <Ionicons name="flash" size={15} color="#10b981" />
                      <Text style={[styles.summaryText, { color: '#c4f0d5' }]}>
                        {isRuns
                          ? `Will instantly place ₹${stakeAmount} on ${fancySide || runner.fancySide || 'YES'} (${initialRuns ?? '--'} Runs) at current market price. No bot is created.`
                          : betType === 'LAY'
                            ? `Will instantly place LAY for ₹${stakeAmount} stake @ current odds ${price ? price.toFixed(2) : triggerOddsVal} (Liability: ₹${((parseFloat(stakeAmount) || 0) * (Math.max(1, price || parseFloat(triggerOddsVal) || 1.10) - 1)).toFixed(2)}). No bot is created.`
                            : `Will instantly place ₹${stakeAmount} on ${betType} ${runner.runnerName} @ current odds ${price ? price.toFixed(2) : triggerOddsVal}. No bot is created.`}
                      </Text>
                    </View>
                  )}

                  {/* CTA Actions */}
                  {betMode === 'INSTANT' ? (
                    <View>
                      <TouchableOpacity
                        style={[styles.instantCtaBtn, isSubmitting && { opacity: 0.6 }]}
                        onPress={handlePlaceInstantBet}
                        disabled={isSubmitting}
                      >
                        <Ionicons name="flash" size={18} color="#000" />
                        <Text style={styles.instantCtaBtnText}>
                          {isSubmitting
                            ? 'PLACING BET ON EXCHANGE...'
                            : isRuns
                              ? `⚡ PLACE INSTANT RUNS BET (${initialRuns ?? '--'} RUNS • ₹${stakeAmount})`
                              : isGoals
                                ? `⚡ PLACE INSTANT GOALS BET (@ ${price ? price.toFixed(2) : triggerOddsVal} • ₹${stakeAmount})`
                                : `⚡ PLACE INSTANT BET (@ ${price ? price.toFixed(2) : triggerOddsVal} • ₹${stakeAmount})`}
                        </Text>
                      </TouchableOpacity>
                      <Text style={styles.instantSubtext}>
                        Executes immediately at current odds • No bot activated
                      </Text>
                    </View>
                  ) : (
                    <View>
                      <TouchableOpacity style={styles.deployBtn} onPress={handleDeployBot}>
                        <Ionicons name="hardware-chip" size={18} color="#000" />
                        <Text style={styles.deployBtnText}>
                          {isRuns ? 'DEPLOY CRICKET RUNS BOT' : 'DEPLOY AUTO-STAKE BOT'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.switchModeShortcutBtn}
                        onPress={() => setBetMode('INSTANT')}
                      >
                        <Text style={styles.switchModeShortcutText}>
                          ⚡ Or switch to Instant Bet @ Current Odds (No Bot)
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#0d131f',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.25)',
    maxHeight: '88%',
    paddingBottom: 24,
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 6,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  sheetContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 20,
  },
  sheetHeader: {
    marginBottom: 12,
  },
  eventInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  eventCompetition: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pulseDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: Colors.loss,
  },
  livePillText: {
    color: Colors.loss,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  sheetEventName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  selectionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    marginBottom: 14,
  },
  selectionBannerRuns: {
    borderColor: 'rgba(241, 196, 15, 0.3)',
    backgroundColor: 'rgba(241, 196, 15, 0.06)',
  },
  selectionLeft: {
    flex: 1,
  },
  selectionMarketName: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  selectionBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sideBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  sideBadgeBack: {
    backgroundColor: Colors.primary,
  },
  sideBadgeLay: {
    backgroundColor: Colors.lay,
  },
  sideBadgeYes: {
    backgroundColor: Colors.profit,
  },
  sideBadgeNo: {
    backgroundColor: Colors.lay,
  },
  sideBadgeText: {
    color: '#000',
    fontSize: 11,
    fontWeight: '900',
  },
  currentPriceText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  cardSection: {
    backgroundColor: Colors.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 12,
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  opGroup: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  opBtn: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  opBtnActive: {
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
    borderColor: Colors.primary,
  },
  opBtnText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  opBtnTextActive: {
    color: Colors.primary,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  stepInputWrap: {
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
  stepInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  stepUnit: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  stakeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  availableBalanceText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  stakeAmountInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 8,
    color: Colors.text,
    fontSize: 15,
    fontWeight: '900',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  quickChipsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  quickChip: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  quickChipActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  quickChipText: {
    color: Colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  quickChipTextActive: {
    color: Colors.primary,
  },
  cashoutToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cashoutLabelCol: {
    flex: 1,
  },
  cashoutTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cashoutSubtitle: {
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  cashoutInputsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  cashoutCol: {
    flex: 1,
  },
  miniLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    marginBottom: 4,
  },
  miniInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 6,
    color: Colors.text,
    fontSize: 12,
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
  individualCashoutCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
  },
  individualCashoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  individualCashoutLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  individualCashoutTitle: {
    fontSize: 11,
    fontWeight: '800',
  },
  individualCashoutBody: {
    marginTop: 8,
  },
  inputWithSuffixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 6,
    paddingHorizontal: 8,
  },
  inputPrefixText: {
    fontSize: 13,
    fontWeight: '800',
    marginRight: 4,
  },
  inputSuffixText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
    marginLeft: 4,
  },
  individualMiniInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 13,
    fontWeight: '800',
    paddingVertical: 6,
  },
  cashoutInlineProjection: {
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 5,
  },
  summaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.25)',
    padding: 10,
    marginBottom: 14,
  },
  summaryText: {
    flex: 1,
    color: Colors.text,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
  },
  deployBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 10,
  },
  deployBtnText: {
    color: '#000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  successContainer: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  successIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.profit,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  successTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  successSubtitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 24,
  },
  successActionsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  doneBtn: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  doneBtnText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  viewBotsBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  viewBotsBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '900',
  },
  layInfoBanner: {
    backgroundColor: 'rgba(232, 67, 147, 0.08)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(232, 67, 147, 0.3)',
    padding: 10,
    marginTop: 10,
  },
  layInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  layInfoLabel: {
    color: Colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  layInfoValue: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  layExplanationNote: {
    color: Colors.textMuted,
    fontSize: 10,
    lineHeight: 14,
    marginTop: 4,
  },
  modeToggleRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#131c2e',
    padding: 4,
    borderRadius: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e2d47',
  },
  modeToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  modeToggleBtnActiveInstant: {
    backgroundColor: '#10b981',
  },
  modeToggleBtnActiveBot: {
    backgroundColor: Colors.primary,
  },
  modeToggleBtnText: {
    color: '#94a3b8',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  modeToggleBtnTextActiveInstant: {
    color: '#000000',
    fontWeight: '900',
  },
  modeToggleBtnTextActiveBot: {
    color: '#000000',
    fontWeight: '900',
  },
  instantNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    marginBottom: 12,
  },
  instantNoticeText: {
    flex: 1,
    color: '#a7f3d0',
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 15,
  },
  instantCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 10,
  },
  instantCtaBtnText: {
    color: '#000',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  instantSubtext: {
    color: '#94a3b8',
    fontSize: 9.5,
    textAlign: 'center',
    marginTop: 6,
    fontWeight: '600',
  },
  switchModeShortcutBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 4,
  },
  switchModeShortcutText: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  noBotNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#10b981',
    marginBottom: 20,
    width: '100%',
  },
  noBotNoticeText: {
    color: '#6ee7b7',
    fontSize: 10.5,
    fontWeight: '700',
    flex: 1,
    lineHeight: 15,
  },
});

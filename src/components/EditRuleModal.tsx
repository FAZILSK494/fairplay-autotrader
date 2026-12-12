import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { AutoStakeRule, ConditionOperator, CashoutMethod } from '../types';
import { calculateAcceptableOdds } from '../services/botEngine';

interface EditRuleModalProps {
  visible: boolean;
  rule: AutoStakeRule | null;
  onClose: () => void;
  onSave: (ruleId: string, updates: Partial<AutoStakeRule>) => void;
}

export const EditRuleModal: React.FC<EditRuleModalProps> = ({
  visible,
  rule,
  onClose,
  onSave,
}) => {
  // State
  const [triggerOdds, setTriggerOdds] = useState<string>(String(rule?.triggerOdds || 2.0));
  const [conditionOperator, setConditionOperator] = useState<ConditionOperator>(rule?.conditionOperator || '>=');
  const [targetRuns, setTargetRuns] = useState<string>(
    typeof rule?.targetRuns === 'number' ? String(rule.targetRuns) : ''
  );
  const [runsCondition, setRunsCondition] = useState<'<=' | '>=' | '=='>(rule?.runsCondition || '<=');
  const [stakeAmount, setStakeAmount] = useState<string>(String(rule?.stakeAmount || 1000));

  // Auto cashout (Separate Toggles for TP and SL)
  const [takeProfitEnabled, setTakeProfitEnabled] = useState<boolean>(rule?.takeProfitEnabled ?? (rule?.targetProfitPercent !== undefined));
  const [stopLossEnabled, setStopLossEnabled] = useState<boolean>(rule?.stopLossEnabled ?? (rule?.stopLossPercent !== undefined));
  const [targetProfitPercent, setTargetProfitPercent] = useState<string>(String(rule?.targetProfitPercent || 25));
  const [stopLossPercent, setStopLossPercent] = useState<string>(String(rule?.stopLossPercent || 15));
  const [trailingStopLossEnabled, setTrailingStopLossEnabled] = useState<boolean>(rule?.trailingStopLossEnabled ?? false);
  const [cashoutMethod, setCashoutMethod] = useState<CashoutMethod>(
    rule?.cashoutMethod === 'ZERO_FEE_HEDGE' ? 'ZERO_FEE_HEDGE' : 'FAIRPLAY_CASHOUT'
  );

  const autoCashoutAttached = takeProfitEnabled || stopLossEnabled;

  // Pro Risk Guards
  const [orderTtlEnabled, setOrderTtlEnabled] = useState<boolean>(rule?.orderTtlEnabled ?? true);
  const [orderTtlSeconds, setOrderTtlSeconds] = useState<number>(rule?.orderTtlSeconds || 6);
  const [slippageToleranceEnabled, setSlippageToleranceEnabled] = useState<boolean>(rule?.slippageToleranceEnabled ?? false);
  const [maxSlippageTicks, setMaxSlippageTicks] = useState<number>(rule?.maxSlippageTicks ?? 3);

  useEffect(() => {
    if (rule) {
      setTriggerOdds(String(rule.triggerOdds || 2.0));
      setConditionOperator(rule.conditionOperator || '>=');
      setTargetRuns(typeof rule.targetRuns === 'number' ? String(rule.targetRuns) : '');
      setRunsCondition(rule.runsCondition || '<=');
      setStakeAmount(String(rule.stakeAmount || 1000));
      setTakeProfitEnabled(rule.takeProfitEnabled ?? (rule.targetProfitPercent !== undefined && rule.targetProfitPercent !== null));
      setStopLossEnabled(rule.stopLossEnabled ?? (rule.stopLossPercent !== undefined && rule.stopLossPercent !== null));
      setTargetProfitPercent(String(rule.targetProfitPercent || 25));
      setStopLossPercent(String(rule.stopLossPercent || 15));
      setTrailingStopLossEnabled(rule.trailingStopLossEnabled ?? false);
      setCashoutMethod(rule.cashoutMethod === 'ZERO_FEE_HEDGE' ? 'ZERO_FEE_HEDGE' : 'FAIRPLAY_CASHOUT');
      setOrderTtlEnabled(rule.orderTtlEnabled ?? true);
      setOrderTtlSeconds(rule.orderTtlSeconds || 6);
      setSlippageToleranceEnabled(rule.slippageToleranceEnabled ?? false);
      setMaxSlippageTicks(rule.maxSlippageTicks ?? 3);
    }
  }, [rule]);

  if (!rule) return null;

  const isRuns = rule.marketCategory === 'CRICKET_RUNS';
  const isLay = rule.betType === 'LAY';

  const parsedOdds = parseFloat(triggerOdds) || 2.0;
  const parsedStake = parseFloat(stakeAmount) || 1000;
  const calculatedLiability = isLay
    ? +((parsedStake * (parsedOdds - 1))).toFixed(2)
    : parsedStake;
  const calculatedPotentialProfit = isLay
    ? parsedStake
    : Math.max(1, +((parsedStake * (parsedOdds - 1))).toFixed(2));
  const parsedTp = parseFloat(targetProfitPercent) || 25;
  const parsedSl = parseFloat(stopLossPercent) || 15;
  const projectedTp = +((calculatedPotentialProfit * parsedTp) / 100).toFixed(2);
  const projectedSl = -+((calculatedLiability * parsedSl) / 100).toFixed(2);

  const handleAdjustOdds = (delta: number) => {
    const next = Math.max(1.01, +(parsedOdds + delta).toFixed(2));
    setTriggerOdds(next.toFixed(2));
  };

  const handleAdjustRuns = (delta: number) => {
    const parsed = parseInt(targetRuns, 10);
    const cur = !isNaN(parsed) ? parsed : (rule.targetRuns ?? 0);
    setTargetRuns(String(Math.max(1, cur + delta)));
  };

  const handleSave = () => {
    const odds = parseFloat(triggerOdds);
    if (!isRuns && (isNaN(odds) || odds < 1.01)) {
      alert('Please enter valid trigger odds (min 1.01)');
      return;
    }

    const stake = parseFloat(stakeAmount);
    if (isNaN(stake) || stake <= 0) {
      alert('Please enter a valid stake amount');
      return;
    }

    const runs = isRuns ? parseInt(targetRuns, 10) : undefined;
    if (isRuns && (isNaN(runs!) || runs! <= 0)) {
      alert('Please enter a valid target runs value');
      return;
    }

    const activeOdds = isRuns ? rule.triggerOdds : odds;
    const minAcceptableOdds = slippageToleranceEnabled
      ? calculateAcceptableOdds(activeOdds, rule.betType, maxSlippageTicks)
      : undefined;

    onSave(rule.id, {
      triggerOdds: activeOdds,
      conditionOperator,
      targetRuns: runs,
      runsCondition: isRuns ? runsCondition : undefined,
      stakeAmount: stake,
      orderTtlEnabled,
      orderTtlSeconds: orderTtlEnabled ? orderTtlSeconds : undefined,
      slippageToleranceEnabled,
      maxSlippageTicks: slippageToleranceEnabled ? maxSlippageTicks : undefined,
      minAcceptableOdds,
      autoCashoutAttached,
      takeProfitEnabled,
      stopLossEnabled,
      targetProfitPercent: takeProfitEnabled ? parseFloat(targetProfitPercent) || 25 : undefined,
      stopLossPercent: stopLossEnabled ? parseFloat(stopLossPercent) || 15 : undefined,
      trailingStopLossEnabled: stopLossEnabled ? trailingStopLossEnabled : false,
      trailingDistancePercent: 15,
      cashoutMethod,
      status: 'WATCHING', // Keep watching / re-arm with updated parameters
      enabled: true,
    });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleCol}>
              <View style={styles.badgeRow}>
                <View style={[styles.typeBadge, isLay ? styles.layBadge : styles.backBadge]}>
                  <Text style={styles.typeBadgeText}>{rule.betType}</Text>
                </View>
                <View style={styles.statusBadge}>
                  <View style={styles.statusDot} />
                  <Text style={styles.statusText}>{rule.status}</Text>
                </View>
              </View>
              <Text style={styles.ruleTitle}>EDIT AUTO-STAKE RULE</Text>
              <Text style={styles.runnerName} numberOfLines={1}>{rule.runnerName} • {rule.marketName}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#9e9185" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {/* Condition Section */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionLabel}>
                {isRuns ? '1. TARGET RUNS CONDITION' : '1. TRIGGER ODDS CONDITION'}
              </Text>

              {!isRuns ? (
                <>
                  {/* Operator Buttons */}
                  <View style={styles.operatorRow}>
                    {[
                      { op: '>=', label: '>= Greater or Equal' },
                      { op: '<=', label: '<= Less or Equal' },
                      { op: '==', label: '== Exact Odds' },
                    ].map((item) => (
                      <TouchableOpacity
                        key={item.op}
                        style={[styles.opBtn, conditionOperator === item.op && styles.opBtnActive]}
                        onPress={() => setConditionOperator(item.op as ConditionOperator)}
                      >
                        <Text style={[styles.opBtnText, conditionOperator === item.op && styles.opBtnTextActive]}>
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* Odds Stepper */}
                  <View style={styles.stepperWrap}>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustOdds(-0.05)}>
                      <Ionicons name="remove" size={18} color="#fff" />
                    </TouchableOpacity>
                    <TextInput
                      style={styles.oddsInput}
                      value={triggerOdds}
                      onChangeText={setTriggerOdds}
                      keyboardType="decimal-pad"
                      placeholder="2.00"
                      placeholderTextColor="#7a6d63"
                    />
                    <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustOdds(0.05)}>
                      <Ionicons name="add" size={18} color="#fff" />
                    </TouchableOpacity>
                  </View>

                  {/* Preset Odds Quick Pills */}
                  <View style={styles.quickPillsRow}>
                    {['1.20', '1.50', '1.80', '2.00', '2.50', '3.00', '4.00'].map((val) => (
                      <TouchableOpacity
                        key={val}
                        style={[styles.quickPill, triggerOdds === val && styles.quickPillActive]}
                        onPress={() => setTriggerOdds(val)}
                      >
                        <Text style={[styles.quickPillText, triggerOdds === val && styles.quickPillTextActive]}>
                          {val}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : (
                <>
                  {/* Runs Operator Buttons */}
                  <View style={styles.operatorRow}>
                    {[
                      { op: '<=', label: '<= Drops To / Below' },
                      { op: '>=', label: '>= Reaches / Above' },
                      { op: '==', label: '== Exact Runs' },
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

                  {/* Runs Stepper */}
                  <View style={styles.stepperWrap}>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustRuns(-1)}>
                      <Ionicons name="remove" size={18} color="#fff" />
                    </TouchableOpacity>
                    <TextInput
                      style={styles.oddsInput}
                      value={targetRuns}
                      onChangeText={setTargetRuns}
                      keyboardType="numeric"
                      placeholder="--"
                      placeholderTextColor="#7a6d63"
                    />
                    <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustRuns(1)}>
                      <Ionicons name="add" size={18} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>

            {/* Stake Amount Section */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionLabel}>2. STAKE AMOUNT & RISK</Text>
              <View style={styles.stakeInputRow}>
                <Text style={styles.rupeeSign}>₹</Text>
                <TextInput
                  style={styles.stakeInput}
                  value={stakeAmount}
                  onChangeText={setStakeAmount}
                  keyboardType="numeric"
                  placeholder="1000"
                  placeholderTextColor="#7a6d63"
                />
              </View>

              {/* Quick Stake Buttons */}
              <View style={styles.quickPillsRow}>
                {['500', '1000', '2000', '5000', '10000'].map((val) => (
                  <TouchableOpacity
                    key={val}
                    style={[styles.quickPill, stakeAmount === val && styles.quickPillActive]}
                    onPress={() => setStakeAmount(val)}
                  >
                    <Text style={[styles.quickPillText, stakeAmount === val && styles.quickPillTextActive]}>
                      ₹{val}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Liability Notice for Lay Bets */}
              {isLay && (
                <View style={styles.liabilityBanner}>
                  <Ionicons name="alert-circle" size={14} color="#f59e0b" />
                  <Text style={styles.liabilityText}>
                    LAY Bet Risk: Wallet will deduct <Text style={{ fontWeight: '900', color: '#ffcc00' }}>₹{calculatedLiability}</Text> liability (not ₹{parsedStake}).
                  </Text>
                </View>
              )}
            </View>

            {/* Linked Auto-Cashout Section */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="shield-checkmark" size={15} color={Colors.profit} />
                <View style={{ flex: 1, marginLeft: 6 }}>
                  <Text style={styles.sectionLabel}>3. LINKED AUTO-CASHOUT</Text>
                  <Text style={styles.sectionSub}>Separate toggle controls for profit-locking and loss-protection</Text>
                </View>
              </View>

              {/* Take Profit (TP) Toggle Card */}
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
                    trackColor={{ false: '#38281d', true: 'rgba(16, 185, 129, 0.4)' }}
                    thumbColor={takeProfitEnabled ? Colors.profit : '#8a796b'}
                  />
                </View>
                {takeProfitEnabled && (
                  <View style={styles.individualCashoutBody}>
                    <View style={styles.inputWithSuffixRow}>
                      <Text style={[styles.inputPrefixText, { color: Colors.profit }]}>+</Text>
                      <TextInput
                        style={styles.individualMiniInput}
                        value={targetProfitPercent}
                        onChangeText={setTargetProfitPercent}
                        keyboardType="numeric"
                        placeholder="25"
                        placeholderTextColor={Colors.textMuted}
                      />
                      <Text style={styles.inputSuffixText}>%</Text>
                    </View>
                    <Text style={styles.cashoutInlineProjection}>
                      Target: <Text style={{ color: Colors.profit, fontWeight: '700' }}>+₹{projectedTp}</Text> ({parsedTp}% of ₹{calculatedPotentialProfit} profit)
                    </Text>
                  </View>
                )}
              </View>

              {/* Stop Loss (SL) Toggle Card */}
              <View style={[styles.individualCashoutCard, { marginTop: 10 }]}>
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
                    trackColor={{ false: '#38281d', true: 'rgba(239, 68, 68, 0.4)' }}
                    thumbColor={stopLossEnabled ? Colors.loss : '#8a796b'}
                  />
                </View>
                {stopLossEnabled && (
                  <View style={styles.individualCashoutBody}>
                    <View style={styles.inputWithSuffixRow}>
                      <Text style={[styles.inputPrefixText, { color: Colors.loss }]}>-</Text>
                      <TextInput
                        style={styles.individualMiniInput}
                        value={stopLossPercent}
                        onChangeText={setStopLossPercent}
                        keyboardType="numeric"
                        placeholder="15"
                        placeholderTextColor={Colors.textMuted}
                      />
                      <Text style={styles.inputSuffixText}>%</Text>
                    </View>
                    <Text style={styles.cashoutInlineProjection}>
                      Cut loss: <Text style={{ color: Colors.loss, fontWeight: '700' }}>{projectedSl}</Text> ({parsedSl}% of ₹{calculatedLiability} risk)
                    </Text>

                    {/* Trailing Stop Loss Switch */}
                    <View style={styles.trailingRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.trailingLabel}>Dynamic Trailing Stop-Loss</Text>
                        <Text style={styles.trailingSub}>
                          Ratchets SL to 0% Break-Even at +15%, and trails at +30% profit.
                        </Text>
                      </View>
                      <Switch
                        value={trailingStopLossEnabled}
                        onValueChange={setTrailingStopLossEnabled}
                        trackColor={{ false: '#38281d', true: '#0284c7' }}
                        thumbColor={trailingStopLossEnabled ? '#38bdf8' : '#8a796b'}
                      />
                    </View>
                  </View>
                )}
              </View>

              {/* Cashout Method Chips (if at least one enabled) */}
              {autoCashoutAttached && (
                <View style={styles.methodSelectRow}>
                  <Text style={styles.methodSelectLabel}>CASHOUT METHOD</Text>
                  <View style={styles.methodChips}>
                    <TouchableOpacity
                      style={[styles.methodChip, cashoutMethod !== 'ZERO_FEE_HEDGE' && styles.methodChipActive]}
                      onPress={() => setCashoutMethod('FAIRPLAY_CASHOUT')}
                    >
                      <Ionicons name="flash" size={11} color={cashoutMethod !== 'ZERO_FEE_HEDGE' ? '#ffcc00' : '#8a796b'} />
                      <Text style={[styles.methodChipText, cashoutMethod !== 'ZERO_FEE_HEDGE' && styles.methodChipTextActive]}>
                        FAIRPLAY CASHOUT
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.methodChip, cashoutMethod === 'ZERO_FEE_HEDGE' && styles.methodChipActiveHedge]}
                      onPress={() => setCashoutMethod('ZERO_FEE_HEDGE')}
                    >
                      <Ionicons name="diamond" size={11} color={cashoutMethod === 'ZERO_FEE_HEDGE' ? '#38bdf8' : '#8a796b'} />
                      <Text style={[styles.methodChipText, cashoutMethod === 'ZERO_FEE_HEDGE' && { color: '#38bdf8', fontWeight: '900' }]}>
                        💎 DIRECT HEDGE
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Pro Risk Guards: Order TTL & Slippage Buffer */}
            {!isRuns && (
              <View style={styles.proSection}>
                <View style={styles.proHeaderRow}>
                  <Ionicons name="shield-checkmark" size={13} color="#f59e0b" />
                  <Text style={styles.proTitle}>PRO RISK GUARDS (TTL & SLIPPAGE)</Text>
                </View>

                {/* TTL Window */}
                <View style={styles.proRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.proLabel}>Auto-Cancel Unmatched (TTL)</Text>
                      <View style={[styles.guardBadge, orderTtlEnabled ? styles.guardBadgeActive : styles.guardBadgeInactive]}>
                        <Text style={[styles.guardBadgeText, { color: orderTtlEnabled ? '#10b981' : '#9ca3af' }]}>
                          {orderTtlEnabled ? `${orderTtlSeconds}s ACTIVE` : 'DISABLED'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.proDesc}>
                      {orderTtlEnabled
                        ? `Sends /bs/cancel-sap-bet if order doesn't match within ${orderTtlSeconds}s`
                        : 'Disabled: Order remains on book until matched or manually cancelled'}
                    </Text>
                  </View>
                  <Switch
                    value={orderTtlEnabled}
                    onValueChange={setOrderTtlEnabled}
                    trackColor={{ false: '#38281d', true: 'rgba(245, 158, 11, 0.4)' }}
                    thumbColor={orderTtlEnabled ? '#f59e0b' : '#8a796b'}
                  />
                </View>

                {orderTtlEnabled && (
                  <View style={styles.proChipsRowContainer}>
                    <Text style={styles.proSubChipsLabel}>TTL WINDOW:</Text>
                    <View style={styles.proChipsRow}>
                      {[4, 6, 8, 12].map((sec) => (
                        <TouchableOpacity
                          key={sec}
                          style={[styles.proChip, orderTtlSeconds === sec && styles.proChipActive]}
                          onPress={() => setOrderTtlSeconds(sec)}
                        >
                          <Text style={[styles.proChipText, orderTtlSeconds === sec && styles.proChipTextActive]}>
                            {sec}s
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {/* Max Slippage Ticks */}
                <View style={[styles.proRow, { borderBottomWidth: slippageToleranceEnabled ? 1 : 0 }]}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.proLabel}>Max Slippage Tolerance Guard</Text>
                      <View style={[styles.guardBadge, slippageToleranceEnabled ? styles.guardBadgeActive : styles.guardBadgeInactive]}>
                        <Text style={[styles.guardBadgeText, { color: slippageToleranceEnabled ? '#10b981' : '#9ca3af' }]}>
                          {slippageToleranceEnabled ? `${maxSlippageTicks}T ACTIVE` : 'DISABLED'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.proDesc}>
                      {slippageToleranceEnabled
                        ? `Aborts if odds drop below ${calculateAcceptableOdds(parsedOdds, rule.betType, maxSlippageTicks).toFixed(2)} (${maxSlippageTicks}T buffer)`
                        : 'Disabled: Fires immediately without minimum acceptable odds limit'}
                    </Text>
                  </View>
                  <Switch
                    value={slippageToleranceEnabled}
                    onValueChange={setSlippageToleranceEnabled}
                    trackColor={{ false: '#38281d', true: 'rgba(245, 158, 11, 0.4)' }}
                    thumbColor={slippageToleranceEnabled ? '#f59e0b' : '#8a796b'}
                  />
                </View>

                {slippageToleranceEnabled && (
                  <View style={styles.proChipsRowContainer}>
                    <Text style={styles.proSubChipsLabel}>MAX ACCEPTABLE DRIFT:</Text>
                    <View style={styles.proChipsRow}>
                      {[1, 2, 3, 5].map((ticks) => (
                        <TouchableOpacity
                          key={ticks}
                          style={[styles.proChip, maxSlippageTicks === ticks && styles.proChipActive]}
                          onPress={() => setMaxSlippageTicks(ticks)}
                        >
                          <Text style={[styles.proChipText, maxSlippageTicks === ticks && styles.proChipTextActive]}>
                            {ticks}T
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.footerRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>CANCEL</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Ionicons name="checkmark-circle" size={16} color="#000" />
              <Text style={styles.saveBtnText}>SAVE & UPDATE RULE</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContainer: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: '#1e1610',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3d2a1d',
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#2d1f16',
    paddingBottom: 10,
    marginBottom: 10,
  },
  headerTitleCol: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  typeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  backBadge: {
    backgroundColor: '#70b5e8',
  },
  layBadge: {
    backgroundColor: '#f4a7b9',
  },
  typeBadgeText: {
    color: '#0f172a',
    fontSize: 9,
    fontWeight: '900',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#f59e0b',
  },
  statusText: {
    color: '#f59e0b',
    fontSize: 8.5,
    fontWeight: '800',
  },
  ruleTitle: {
    color: '#ffcc00',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  runnerName: {
    color: '#c4b5a7',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  bodyScroll: {
    maxHeight: 400,
  },
  sectionBox: {
    backgroundColor: '#261b14',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
    padding: 12,
    marginBottom: 10,
  },
  sectionLabel: {
    color: '#ea580c',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  sectionSub: {
    color: '#9e9185',
    fontSize: 9.5,
  },
  operatorRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  opBtn: {
    flex: 1,
    backgroundColor: '#1a120c',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#38281d',
  },
  opBtnActive: {
    borderColor: '#ea580c',
    backgroundColor: '#351d10',
  },
  opBtnText: {
    color: '#9e9185',
    fontSize: 9,
    fontWeight: '700',
    textAlign: 'center',
  },
  opBtnTextActive: {
    color: '#ffcc00',
    fontWeight: '900',
  },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a120c',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38281d',
    marginBottom: 8,
  },
  stepBtn: {
    padding: 10,
    backgroundColor: '#38281d',
    borderRadius: 5,
  },
  oddsInput: {
    flex: 1,
    textAlign: 'center',
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    paddingVertical: 6,
  },
  quickPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickPill: {
    backgroundColor: '#1b130e',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#38281d',
  },
  quickPillActive: {
    backgroundColor: '#ea580c',
    borderColor: '#ea580c',
  },
  quickPillText: {
    color: '#c4b5a7',
    fontSize: 10,
    fontWeight: '800',
  },
  quickPillTextActive: {
    color: '#ffffff',
  },
  stakeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a120c',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38281d',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  rupeeSign: {
    color: '#ffcc00',
    fontSize: 16,
    fontWeight: '900',
    marginRight: 6,
  },
  stakeInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    paddingVertical: 8,
  },
  liabilityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    marginTop: 8,
  },
  liabilityText: {
    color: '#d4c7b8',
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  individualCashoutCard: {
    backgroundColor: '#1b120c',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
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
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  individualCashoutBody: {
    marginTop: 8,
  },
  inputWithSuffixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#130d08',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38281d',
    paddingHorizontal: 8,
    height: 36,
  },
  inputPrefixText: {
    fontSize: 14,
    fontWeight: '800',
    marginRight: 4,
  },
  individualMiniInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    padding: 0,
  },
  inputSuffixText: {
    fontSize: 11,
    color: '#8a796b',
    fontWeight: '700',
    marginLeft: 4,
  },
  cashoutInlineProjection: {
    fontSize: 9.5,
    color: '#8a796b',
    marginTop: 4,
  },
  cashoutParamsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  cashoutCol: {
    flex: 1,
  },
  cashoutColLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    marginBottom: 4,
  },
  paramInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a120c',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38281d',
    paddingHorizontal: 8,
  },
  paramPrefix: {
    color: '#9e9185',
    fontWeight: '800',
    fontSize: 12,
  },
  paramSuffix: {
    color: '#9e9185',
    fontWeight: '800',
    fontSize: 12,
  },
  paramInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 5,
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
    color: '#9e9185',
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  proSection: {
    backgroundColor: '#17100b',
    borderWidth: 1,
    borderColor: '#38281d',
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },
  proHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  proTitle: {
    color: '#f59e0b',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  proRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  proLabel: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  proDesc: {
    color: '#8a796b',
    fontSize: 8.5,
    marginTop: 1,
  },
  proChipsRowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    paddingLeft: 4,
    marginBottom: 4,
  },
  proSubChipsLabel: {
    color: '#8a796b',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  guardBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  guardBadgeActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  guardBadgeInactive: {
    backgroundColor: 'rgba(156, 163, 175, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(156, 163, 175, 0.2)',
  },
  guardBadgeText: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  proChipsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  proChip: {
    backgroundColor: '#261b13',
    borderWidth: 1,
    borderColor: '#3d2b1f',
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  proChipActive: {
    borderColor: '#f59e0b',
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
  },
  proChipText: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '700',
  },
  proChipTextActive: {
    color: '#f59e0b',
    fontWeight: '900',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#2b1f16',
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3d2b1f',
  },
  cancelBtnText: {
    color: '#c4b5a7',
    fontSize: 11,
    fontWeight: '800',
  },
  saveBtn: {
    flex: 2,
    flexDirection: 'row',
    backgroundColor: '#ffcc00',
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: {
    color: '#000000',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  trailingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  trailingLabel: {
    color: '#38bdf8',
    fontSize: 10.5,
    fontWeight: '800',
  },
  trailingSub: {
    color: '#8a796b',
    fontSize: 8.5,
    marginTop: 1,
    lineHeight: 11,
  },
  methodSelectRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  methodSelectLabel: {
    color: '#8a796b',
    fontSize: 8.5,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  methodChips: {
    flexDirection: 'row',
    gap: 6,
  },
  methodChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#1b130e',
    borderWidth: 1,
    borderColor: '#38281d',
    paddingVertical: 6,
    borderRadius: 6,
  },
  methodChipActive: {
    borderColor: '#ffcc00',
    backgroundColor: 'rgba(255, 204, 0, 0.1)',
  },
  methodChipActiveHedge: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
  },
  methodChipText: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '700',
  },
  methodChipTextActive: {
    color: '#ffcc00',
    fontWeight: '900',
  },
});

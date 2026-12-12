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
import { ActivePosition, CashoutMethod } from '../types';

interface EditCashoutModalProps {
  visible: boolean;
  position: ActivePosition | null;
  onClose: () => void;
  onSave: (positionId: string, config: {
    autoCashoutEnabled: boolean;
    takeProfitEnabled?: boolean;
    stopLossEnabled?: boolean;
    targetProfitPercent?: number;
    stopLossPercent?: number;
    trailingStopLossEnabled?: boolean;
    trailingDistancePercent?: number;
    cashoutMethod?: CashoutMethod;
  }) => void;
}

export const EditCashoutModal: React.FC<EditCashoutModalProps> = ({
  visible,
  position,
  onClose,
  onSave,
}) => {
  const [takeProfitEnabled, setTakeProfitEnabled] = useState<boolean>(position?.takeProfitEnabled ?? (position?.targetProfitPercent !== undefined));
  const [stopLossEnabled, setStopLossEnabled] = useState<boolean>(position?.stopLossEnabled ?? (position?.stopLossPercent !== undefined));
  const [targetProfitPercent, setTargetProfitPercent] = useState<string>(String(position?.targetProfitPercent || 25));
  const [stopLossPercent, setStopLossPercent] = useState<string>(String(position?.stopLossPercent || 15));
  const [trailingStopLossEnabled, setTrailingStopLossEnabled] = useState<boolean>(position?.trailingStopLossEnabled ?? false);
  const [trailingDistancePercent, setTrailingDistancePercent] = useState<string>(String(position?.trailingDistancePercent || 15));
  const [cashoutMethod, setCashoutMethod] = useState<CashoutMethod>(
    position?.cashoutMethod === 'ZERO_FEE_HEDGE' ? 'ZERO_FEE_HEDGE' : 'FAIRPLAY_CASHOUT'
  );

  const autoCashoutEnabled = takeProfitEnabled || stopLossEnabled;

  useEffect(() => {
    if (position) {
      setTakeProfitEnabled(position.takeProfitEnabled ?? (position.targetProfitPercent !== undefined));
      setStopLossEnabled(position.stopLossEnabled ?? (position.stopLossPercent !== undefined));
      setTargetProfitPercent(String(position.targetProfitPercent || 25));
      setStopLossPercent(String(position.stopLossPercent || 15));
      setTrailingStopLossEnabled(position.trailingStopLossEnabled ?? false);
      setTrailingDistancePercent(String(position.trailingDistancePercent || 15));
      setCashoutMethod(position.cashoutMethod === 'ZERO_FEE_HEDGE' ? 'ZERO_FEE_HEDGE' : 'FAIRPLAY_CASHOUT');
    }
  }, [position]);

  if (!position) return null;

  const isLay = position.betType === 'LAY';
  const liability = position.entryLiability ?? (isLay
    ? +(position.entryStake * (position.entryOdds - 1)).toFixed(2)
    : position.entryStake);
  const potentialProfit = position.potentialProfit ?? (isLay
    ? position.entryStake
    : Math.max(1, +(position.entryStake * (position.entryOdds - 1)).toFixed(2)));

  const tpVal = parseFloat(targetProfitPercent) || 25;
  const slVal = parseFloat(stopLossPercent) || 15;
  const trailDistVal = parseFloat(trailingDistancePercent) || 15;
  
  // Calculate projected P&L at target profit (based on exact potential profit) and stop loss (based on liability)
  const projectedTpPnl = +((potentialProfit * tpVal) / 100).toFixed(2);
  const projectedSlPnl = -+((liability * slVal) / 100).toFixed(2);

  const handleToggleMaster = (val: boolean) => {
    setTakeProfitEnabled(val);
    setStopLossEnabled(val);
  };

  const handleSave = () => {
    onSave(position.id, {
      autoCashoutEnabled,
      takeProfitEnabled,
      stopLossEnabled,
      targetProfitPercent: takeProfitEnabled ? tpVal : undefined,
      stopLossPercent: stopLossEnabled ? slVal : undefined,
      trailingStopLossEnabled: stopLossEnabled ? trailingStopLossEnabled : false,
      trailingDistancePercent: stopLossEnabled ? trailDistVal : 15,
      cashoutMethod,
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
                  <Text style={styles.typeBadgeText}>{position.betType}</Text>
                </View>
                <View style={styles.triggeredBadge}>
                  <Ionicons name="flash" size={10} color="#ffcc00" />
                  <Text style={styles.triggeredText}>TRIGGERED & LIVE</Text>
                </View>
              </View>
              <Text style={styles.modalTitle}>CONFIGURE AUTO-CASHOUT</Text>
              <Text style={styles.runnerName} numberOfLines={1}>{position.runnerName} • {position.eventName}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#9e9185" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {/* Live Position Snapshot */}
            <View style={styles.snapshotBox}>
              <View style={styles.snapshotRow}>
                <View>
                  <Text style={styles.snapshotLabel}>MATCHED ODDS</Text>
                  <Text style={styles.snapshotVal}>{position.entryOdds.toFixed(2)}</Text>
                </View>
                <View>
                  <Text style={styles.snapshotLabel}>LIVE OPPOSING</Text>
                  <Text style={[styles.snapshotVal, { color: Colors.primary }]}>{position.currentOdds.toFixed(2)}</Text>
                </View>
                <View>
                  <Text style={styles.snapshotLabel}>{isLay ? 'DEDUCTED RISK' : 'INVESTED STAKE'}</Text>
                  <Text style={styles.snapshotVal}>₹{liability.toFixed(2)}</Text>
                </View>
                <View>
                  <Text style={styles.snapshotLabel}>CURRENT P&L</Text>
                  <Text style={[styles.snapshotVal, { color: position.pnl >= 0 ? Colors.profit : Colors.loss }]}>
                    {position.pnl >= 0 ? '+' : ''}₹{position.pnl.toFixed(2)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Auto-Cashout Master Toggle */}
            <View style={styles.toggleCard}>
              <View style={styles.toggleInfo}>
                <Ionicons 
                  name={autoCashoutEnabled ? "shield-checkmark" : "shield-outline"} 
                  size={20} 
                  color={autoCashoutEnabled ? Colors.profit : Colors.textMuted} 
                />
                <View>
                  <Text style={styles.toggleTitle}>AUTO-CASHOUT PROTECTION</Text>
                  <Text style={styles.toggleSub}>
                    {autoCashoutEnabled 
                      ? 'Bot will monitor live odds and cash out automatically' 
                      : 'Auto-cashout is currently OFF. Position requires manual cashout'}
                  </Text>
                </View>
              </View>
              <Switch
                value={autoCashoutEnabled}
                onValueChange={handleToggleMaster}
                trackColor={{ false: '#38281d', true: '#15803d' }}
                thumbColor={autoCashoutEnabled ? '#4ade80' : '#8a796b'}
              />
            </View>

            {autoCashoutEnabled && (
              <>
                {/* Target Profit (TP) */}
                <View style={styles.paramCard}>
                  <View style={styles.paramHeader}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.paramTitle, { color: Colors.profit }]}>
                        🎯 TAKE PROFIT TARGET (TP)
                      </Text>
                      <Text style={styles.projectedPnlText}>
                        {takeProfitEnabled 
                          ? <>Trigger at: <Text style={{ color: Colors.profit, fontWeight: '900' }}>+₹{projectedTpPnl}</Text> ({tpVal}% of ₹{potentialProfit} profit)</>
                          : 'Disabled (No take-profit trigger)'}
                      </Text>
                    </View>
                    <Switch
                      value={takeProfitEnabled}
                      onValueChange={setTakeProfitEnabled}
                      trackColor={{ false: '#38281d', true: '#15803d' }}
                      thumbColor={takeProfitEnabled ? '#4ade80' : '#8a796b'}
                    />
                  </View>

                  {takeProfitEnabled && (
                    <>
                      <View style={styles.inputRow}>
                        <Text style={[styles.inputPrefix, { color: Colors.profit }]}>+</Text>
                        <TextInput
                          style={styles.textInput}
                          value={targetProfitPercent}
                          onChangeText={setTargetProfitPercent}
                          keyboardType="numeric"
                          placeholder="25"
                          placeholderTextColor="#7a6d63"
                        />
                        <Text style={styles.inputSuffix}>% Profit</Text>
                      </View>

                      {/* Quick Preset Pills */}
                      <View style={styles.quickPillsRow}>
                        {['10', '20', '25', '35', '50', '100'].map((val) => (
                          <TouchableOpacity
                            key={val}
                            style={[styles.quickPill, targetProfitPercent === val && styles.quickPillActiveTp]}
                            onPress={() => setTargetProfitPercent(val)}
                          >
                            <Text style={[styles.quickPillText, targetProfitPercent === val && styles.quickPillTextActive]}>
                              +{val}%
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  )}
                </View>

                {/* Stop Loss (SL) */}
                <View style={styles.paramCard}>
                  <View style={styles.paramHeader}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.paramTitle, { color: Colors.loss }]}>
                        🛡️ STOP LOSS LIMIT (SL)
                      </Text>
                      <Text style={styles.projectedPnlText}>
                        {stopLossEnabled 
                          ? <>Cut loss at: <Text style={{ color: Colors.loss, fontWeight: '900' }}>{projectedSlPnl}</Text> ({slVal}% of ₹{liability} risk)</>
                          : 'Disabled (No stop-loss cut)'}
                      </Text>
                    </View>
                    <Switch
                      value={stopLossEnabled}
                      onValueChange={setStopLossEnabled}
                      trackColor={{ false: '#38281d', true: '#991b1b' }}
                      thumbColor={stopLossEnabled ? '#f87171' : '#8a796b'}
                    />
                  </View>

                  {stopLossEnabled && (
                    <>
                      <View style={styles.inputRow}>
                        <Text style={[styles.inputPrefix, { color: Colors.loss }]}>-</Text>
                        <TextInput
                          style={styles.textInput}
                          value={stopLossPercent}
                          onChangeText={setStopLossPercent}
                          keyboardType="numeric"
                          placeholder="15"
                          placeholderTextColor="#7a6d63"
                        />
                        <Text style={styles.inputSuffix}>% Loss</Text>
                      </View>

                      {/* Quick Preset Pills */}
                      <View style={styles.quickPillsRow}>
                        {['10', '15', '20', '25', '35', '50'].map((val) => (
                          <TouchableOpacity
                            key={val}
                            style={[styles.quickPill, stopLossPercent === val && styles.quickPillActiveSl]}
                            onPress={() => setStopLossPercent(val)}
                          >
                            <Text style={[styles.quickPillText, stopLossPercent === val && styles.quickPillTextActive]}>
                              -{val}%
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  )}
                </View>

                {/* Dynamic Trailing Stop-Loss Section */}
                <View style={styles.paramCard}>
                  <View style={styles.trailingHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.paramTitle, { color: '#38bdf8' }]}>
                        📈 DYNAMIC TRAILING STOP-LOSS
                      </Text>
                      <Text style={styles.trailingDesc}>
                        Ratchets SL up as profit grows to secure locked winnings
                      </Text>
                    </View>
                    <Switch
                      value={trailingStopLossEnabled}
                      onValueChange={setTrailingStopLossEnabled}
                      trackColor={{ false: '#38281d', true: '#0284c7' }}
                      thumbColor={trailingStopLossEnabled ? '#38bdf8' : '#8a796b'}
                    />
                  </View>

                  {trailingStopLossEnabled && (
                    <View style={styles.trailingDetailsBox}>
                      <View style={styles.trailingStepRow}>
                        <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                        <Text style={styles.trailingStepText}>
                          <Text style={{ fontWeight: '800', color: '#10b981' }}>Profit +15%:</Text> Moves Stop-Loss to <Text style={{ fontWeight: '800', color: '#fff' }}>0% Break-Even</Text> (Risk ₹0).
                        </Text>
                      </View>
                      <View style={styles.trailingStepRow}>
                        <Ionicons name="checkmark-circle" size={14} color="#38bdf8" />
                        <Text style={styles.trailingStepText}>
                          <Text style={{ fontWeight: '800', color: '#38bdf8' }}>Profit +30%:</Text> Ratchets Stop-Loss up to <Text style={{ fontWeight: '800', color: '#fff' }}>+15%</Text> (Trailing step).
                        </Text>
                      </View>
                      <View style={styles.trailingStepRow}>
                        <Ionicons name="shield-checkmark" size={14} color="#ffcc00" />
                        <Text style={styles.trailingStepText}>
                          Locks profit immediately if the match swings back!
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* Cashout Method */}
                <View style={styles.methodCard}>
                  <Text style={styles.methodTitle}>EXECUTION METHOD</Text>
                  <View style={styles.methodRow}>
                    <TouchableOpacity
                      style={[styles.methodBtn, cashoutMethod !== 'ZERO_FEE_HEDGE' && styles.methodBtnActive]}
                      onPress={() => setCashoutMethod('FAIRPLAY_CASHOUT')}
                    >
                      <Ionicons name="flash" size={13} color={cashoutMethod !== 'ZERO_FEE_HEDGE' ? '#ffcc00' : '#8a796b'} />
                      <Text style={[styles.methodBtnText, cashoutMethod !== 'ZERO_FEE_HEDGE' && styles.methodBtnTextActive]}>
                        FAIRPLAY CASHOUT
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.methodBtn, cashoutMethod === 'ZERO_FEE_HEDGE' && styles.methodBtnActive]}
                      onPress={() => setCashoutMethod('ZERO_FEE_HEDGE')}
                    >
                      <Ionicons name="diamond" size={13} color={cashoutMethod === 'ZERO_FEE_HEDGE' ? '#38bdf8' : '#8a796b'} />
                      <Text style={[styles.methodBtnText, cashoutMethod === 'ZERO_FEE_HEDGE' && { color: '#38bdf8', fontWeight: '900' }]}>
                        💎 DIRECT HEDGE
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footerRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>CANCEL</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Ionicons name="shield-checkmark" size={16} color="#000" />
              <Text style={styles.saveBtnText}>
                {autoCashoutEnabled ? 'SAVE & ARM AUTO-CASHOUT' : 'SAVE CHANGES'}
              </Text>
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
  triggeredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  triggeredText: {
    color: '#10b981',
    fontSize: 8.5,
    fontWeight: '900',
  },
  modalTitle: {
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
    maxHeight: 420,
  },
  snapshotBox: {
    backgroundColor: '#17100b',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2b1f16',
    padding: 10,
    marginBottom: 10,
  },
  snapshotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  snapshotLabel: {
    color: '#8a7d72',
    fontSize: 8.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  snapshotVal: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '900',
  },
  toggleCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#261b14',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
    padding: 12,
    marginBottom: 10,
  },
  toggleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 10,
  },
  toggleTitle: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  toggleSub: {
    color: '#9e9185',
    fontSize: 9,
    marginTop: 1,
  },
  paramCard: {
    backgroundColor: '#261b14',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
    padding: 12,
    marginBottom: 10,
  },
  paramHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  paramTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  projectedPnlText: {
    color: '#9e9185',
    fontSize: 9.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a120c',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38281d',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  inputPrefix: {
    fontSize: 16,
    fontWeight: '900',
    marginRight: 6,
  },
  inputSuffix: {
    color: '#9e9185',
    fontSize: 11,
    fontWeight: '700',
  },
  textInput: {
    flex: 1,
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
  quickPillActiveTp: {
    backgroundColor: '#15803d',
    borderColor: '#16a34a',
  },
  quickPillActiveSl: {
    backgroundColor: '#b91c1c',
    borderColor: '#dc2626',
  },
  quickPillText: {
    color: '#c4b5a7',
    fontSize: 10,
    fontWeight: '800',
  },
  quickPillTextActive: {
    color: '#ffffff',
  },
  methodCard: {
    backgroundColor: '#261b14',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
    padding: 12,
    marginBottom: 10,
  },
  methodTitle: {
    color: '#ea580c',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 6,
  },
  methodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#1a120c',
    borderRadius: 6,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#38281d',
  },
  methodBtnActive: {
    borderColor: '#ffcc00',
    backgroundColor: '#352410',
  },
  methodBtnText: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '700',
  },
  methodBtnTextActive: {
    color: '#ffcc00',
    fontWeight: '900',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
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
    backgroundColor: '#10b981',
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  trailingHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  trailingDesc: {
    color: '#8a796b',
    fontSize: 9,
    marginTop: 1,
  },
  trailingDetailsBox: {
    backgroundColor: '#16222f',
    borderRadius: 6,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    gap: 5,
    marginTop: 6,
  },
  trailingStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trailingStepText: {
    color: '#bae6fd',
    fontSize: 9,
    flex: 1,
  },
});

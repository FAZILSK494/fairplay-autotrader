import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { botEngine } from '../services/botEngine';
import { ActivePosition } from '../types';
import { ActivePositionCard } from '../components/ActivePositionCard';
import { EditCashoutModal } from '../components/EditCashoutModal';

interface AutoCashoutProps {
  positions: ActivePosition[];
}

export const AutoCashoutScreen: React.FC<AutoCashoutProps> = ({
  positions,
}) => {
  const [selectedPosition, setSelectedPosition] = useState<ActivePosition | null>(null);
  const [globalTp, setGlobalTp] = useState('25');
  const [globalSl, setGlobalSl] = useState('15');
  const [trailingStop, setTrailingStop] = useState(false);
  const [cashoutMode, setCashoutMode] = useState<'FAIRPLAY' | 'HEDGE'>('FAIRPLAY');

  const totalPnl = positions.reduce((acc, p) => acc + p.pnl, 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Ionicons name="shield-checkmark" size={20} color={Colors.profit} />
        <View style={styles.headerTitles}>
          <Text style={styles.title}>AUTO-CASHOUT SHIELD</Text>
          <Text style={styles.subtitle}>Automated Profit Locking & Stop-Loss Engine</Text>
        </View>
      </View>

      {/* Global Cashout Rule Card */}
      <View style={styles.card}>
        <Text style={styles.cardHeader}>GLOBAL CASHOUT PARAMETERS</Text>
        <Text style={styles.cardDesc}>
          Positions without custom limits inherit these take-profit and stop-loss targets.
        </Text>

        <View style={styles.rowInputs}>
          <View style={styles.inputCol}>
            <Text style={[styles.inputLabel, { color: Colors.profit }]}>TARGET PROFIT (TP)</Text>
            <View style={styles.inputWrap}>
              <Text style={styles.prefix}>+</Text>
              <TextInput
                style={styles.textInput}
                value={globalTp}
                onChangeText={setGlobalTp}
                keyboardType="numeric"
              />
              <Text style={styles.suffix}>%</Text>
            </View>
          </View>

          <View style={styles.inputCol}>
            <Text style={[styles.inputLabel, { color: Colors.loss }]}>STOP LOSS (SL)</Text>
            <View style={styles.inputWrap}>
              <Text style={styles.prefix}>-</Text>
              <TextInput
                style={styles.textInput}
                value={globalSl}
                onChangeText={setGlobalSl}
                keyboardType="numeric"
              />
              <Text style={styles.suffix}>%</Text>
            </View>
          </View>
        </View>

        {/* Trailing Stop Toggle */}
        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.toggleTitle}>DYNAMIC TRAILING STOP-LOSS</Text>
            <Text style={styles.toggleSubtitle}>Ratchets SL to 0% Break-Even at +15% profit, and trails at +30%</Text>
          </View>
          <Switch
            value={trailingStop}
            onValueChange={setTrailingStop}
            trackColor={{ false: Colors.surfaceBorder, true: 'rgba(0, 229, 255, 0.4)' }}
            thumbColor={trailingStop ? Colors.primary : Colors.textMuted}
          />
        </View>

        {/* Cashout Mode Picker */}
        <View style={styles.modePicker}>
          <Text style={styles.modeLabel}>CASHOUT EXECUTION METHOD</Text>
          <View style={styles.modeTabs}>
            <TouchableOpacity
              style={[styles.modeTab, cashoutMode === 'FAIRPLAY' && styles.modeTabActive]}
              onPress={() => setCashoutMode('FAIRPLAY')}
            >
              <Text style={[styles.modeTabText, cashoutMode === 'FAIRPLAY' && styles.modeTabTextActive]}>
                FAIRPLAY CASHOUT (Equalize)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, cashoutMode === 'HEDGE' && styles.modeTabActive]}
              onPress={() => setCashoutMode('HEDGE')}
            >
              <Text style={[styles.modeTabText, cashoutMode === 'HEDGE' && styles.modeTabTextActive]}>
                💎 DIRECT EQUALIZE HEDGE
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Live Monitored Positions */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            MONITORED POSITIONS ({positions.length})
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TouchableOpacity 
              style={styles.syncBtn} 
              onPress={() => botEngine.syncRealPositionsAndRisk()}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={12} color="#00e5ff" />
              <Text style={styles.syncBtnText}>SYNC REAL RISK</Text>
            </TouchableOpacity>
            <Text style={[styles.totalPnlText, { color: totalPnl >= 0 ? Colors.profit : Colors.loss }]}>
              Total: {totalPnl >= 0 ? '+' : ''}₹{totalPnl.toFixed(2)}
            </Text>
          </View>
        </View>

        {positions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="shield-outline" size={32} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No Positions Currently Monitored</Text>
            <Text style={styles.emptySub}>
              When bets are matched on Fairplay exchange, the real cashout engine continuously tracks exchange risk and executes take-profit or stop-loss instantly.
            </Text>
          </View>
        ) : (
          positions.map((pos) => (
            <ActivePositionCard
              key={pos.id}
              position={pos}
              onCashout={(id) => botEngine.executeManualCashout(id)}
              onFreeBet={(id) => botEngine.executeStakeRecoveryFreeBet(id)}
              onZeroFeeHedge={(id) => {
                const p = positions.find((item) => item.id === id);
                if (p) {
                  p.cashoutMethod = 'ZERO_FEE_HEDGE';
                }
                botEngine.executeManualCashout(id, 'MANUAL_ZERO_FEE_HEDGE');
              }}
              onEditCashout={(p) => setSelectedPosition(p)}
              onRemove={(id) => botEngine.removePosition(id)}
            />
          ))
        )}
      </View>

      {/* Panic Button */}
      {positions.length > 0 && (
        <TouchableOpacity
          style={styles.panicBtn}
          onPress={() => botEngine.emergencyCashoutAll()}
        >
          <Ionicons name="warning" size={18} color="#fff" />
          <Text style={styles.panicBtnText}>
            PANIC CASHOUT ALL ({positions.length} POSITIONS)
          </Text>
        </TouchableOpacity>
      )}

      {/* Edit Auto-Cashout Modal */}
      <EditCashoutModal
        visible={!!selectedPosition}
        position={selectedPosition}
        onClose={() => setSelectedPosition(null)}
        onSave={(positionId, config) => botEngine.updatePositionAutoCashout(positionId, config)}
      />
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
    marginBottom: 20,
  },
  cardHeader: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cardDesc: {
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 2,
    marginBottom: 12,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  inputCol: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 9,
    fontWeight: '800',
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundElevated,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingHorizontal: 10,
  },
  prefix: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },
  textInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 8,
    textAlign: 'center',
  },
  suffix: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
  },
  toggleTitle: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  toggleSubtitle: {
    color: Colors.textMuted,
    fontSize: 9,
    marginTop: 1,
  },
  modePicker: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
    paddingTop: 10,
  },
  modeLabel: {
    color: Colors.textMuted,
    fontSize: 8,
    fontWeight: '800',
    marginBottom: 6,
  },
  modeTabs: {
    flexDirection: 'row',
    gap: 8,
  },
  modeTab: {
    flex: 1,
    backgroundColor: Colors.backgroundElevated,
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  modeTabActive: {
    borderColor: Colors.profit,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  modeTabText: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  modeTabTextActive: {
    color: Colors.profit,
  },
  section: {
    marginBottom: 20,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1b130e',
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  syncBtnText: {
    color: '#00e5ff',
    fontSize: 9,
    fontWeight: '800',
  },
  sectionTitle: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  totalPnlText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderStyle: 'dashed',
  },
  emptyTitle: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
  },
  emptySub: {
    color: Colors.textMuted,
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
  },
  panicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.loss,
    paddingVertical: 14,
    borderRadius: 10,
    gap: 8,
  },
  panicBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});

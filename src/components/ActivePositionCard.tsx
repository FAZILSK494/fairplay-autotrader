import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { ActivePosition } from '../types';

interface PositionCardProps {
  position: ActivePosition;
  onCashout: (positionId: string) => void;
  onFreeBet?: (positionId: string) => void;
  onZeroFeeHedge?: (positionId: string) => void;
  onEditCashout?: (position: ActivePosition) => void;
  onRemove?: (positionId: string) => void;
}

export const ActivePositionCard: React.FC<PositionCardProps> = ({
  position,
  onCashout,
  onFreeBet,
  onZeroFeeHedge,
  onEditCashout,
  onRemove,
}) => {
  const isProfit = position.pnl >= 0;
  const isLay = position.betType === 'LAY';
  const liability = position.entryLiability ?? (isLay 
    ? +(position.entryStake * (position.entryOdds - 1)).toFixed(2)
    : position.entryStake);
  const potentialProfit = position.potentialProfit ?? (isLay
    ? position.entryStake
    : Math.max(1, +(position.entryStake * (position.entryOdds - 1)).toFixed(2)));
  const isZeroFeeHedge = position.cashoutMethod === 'ZERO_FEE_HEDGE';

  const isTpActive = position.takeProfitEnabled !== false && position.targetProfitPercent !== undefined && position.targetProfitPercent !== null;
  const isSlActive = position.stopLossEnabled !== false && position.stopLossPercent !== undefined && position.stopLossPercent !== null;

  const projectedTpRupees = isTpActive && position.targetProfitPercent !== undefined
    ? +((potentialProfit * position.targetProfitPercent) / 100).toFixed(0)
    : null;
  const projectedSlRupees = isSlActive && position.stopLossPercent !== undefined
    ? +((liability * Math.abs(position.stopLossPercent)) / 100).toFixed(0)
    : null;

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.headerRow}>
        <View style={styles.titleInfo}>
          <View style={styles.badgeRow}>
            <View style={[
              styles.betTypeBadge, 
              isLay ? styles.layBadge : styles.backBadge
            ]}>
              <Text style={styles.betTypeText}>{position.betType}</Text>
            </View>
            {position.marketType === 'BM' || position.marketCategory === 'BOOKMAKER' ? (
              <View style={styles.bmBadge}>
                <Ionicons name="flash" size={9} color="#f59e0b" />
                <Text style={styles.bmBadgeText}>BM (1s FAST)</Text>
              </View>
            ) : (
              <Text style={styles.marketTypeBadge}>{position.marketType}</Text>
            )}
            
            {/* Real vs Sim vs Unmatched Badges */}
            {position.isSimulated ? (
              <View style={styles.simBadge}>
                <Text style={styles.simBadgeText}>🧪 SIMULATION</Text>
              </View>
            ) : position.isRealExchangeRisk ? (
              <View style={styles.realExchBadge}>
                <Ionicons name="checkmark-circle" size={10} color="#10b981" />
                <Text style={styles.realExchText}>REAL EXCH</Text>
              </View>
            ) : position.noExchangeBetFound ? (
              <View style={styles.unmatchedBadge}>
                <Ionicons name="alert-circle" size={10} color="#ef4444" />
                <Text style={styles.unmatchedText}>NO EXCH BET</Text>
              </View>
            ) : null}

            {/* Zero-Fee Hedge Badge */}
            {isZeroFeeHedge && (
              <View style={styles.zeroFeeBadge}>
                <Ionicons name="diamond" size={9} color="#38bdf8" />
                <Text style={styles.zeroFeeBadgeText}>0% FEE HEDGE</Text>
              </View>
            )}

            {/* Free-Bet Badge */}
            {position.isFreeBet && (
              <View style={styles.freeBetBadge}>
                <Ionicons name="shield-checkmark" size={10} color="#10b981" />
                <Text style={styles.freeBetBadgeText}>FREE-BET (₹0 RISK)</Text>
              </View>
            )}

            {/* Auto-Cashout or Dynamic Trailing SL Badge */}
            {position.autoCashoutEnabled && (
              <View style={[
                styles.autoCashoutActiveBadge,
                position.trailingStopLossEnabled && styles.trailingActiveBadge
              ]}>
                <Ionicons 
                  name={position.trailingStopLossEnabled ? "trending-up" : "shield-checkmark"} 
                  size={10} 
                  color={position.trailingStopLossEnabled ? "#38bdf8" : Colors.profit} 
                />
                <Text style={[
                  styles.autoCashoutText,
                  position.trailingStopLossEnabled && { color: "#38bdf8" }
                ]}>
                  {position.trailingStopLossEnabled
                    ? `TRAILING SL: ${position.dynamicStopLossPercent !== undefined ? (position.dynamicStopLossPercent >= 0 ? '+' : '') + position.dynamicStopLossPercent + '%' : 'ARMED (Peak +' + (position.highestPnlPercentReached ?? 0) + '%)'}`
                    : [
                        isTpActive ? `TP: +${position.targetProfitPercent}%${projectedTpRupees !== null ? ` (+₹${projectedTpRupees})` : ''}` : null,
                        isSlActive ? `SL: -${position.stopLossPercent}%${projectedSlRupees !== null ? ` (-₹${projectedSlRupees})` : ''}` : null,
                      ].filter(Boolean).join(' | ') || 'CASHOUT ARMED'}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.runnerName}>{position.runnerName}</Text>
          <Text style={styles.eventName} numberOfLines={1}>{position.eventName}</Text>
        </View>

        {/* P&L Pill */}
        <View style={[
          styles.pnlPill,
          position.noExchangeBetFound 
            ? styles.pnlDisabled 
            : isProfit ? styles.pnlProfit : styles.pnlLoss
        ]}>
          <Text style={[
            styles.pnlAmount,
            { color: position.noExchangeBetFound ? '#9ca3af' : isProfit ? Colors.profit : Colors.loss }
          ]}>
            {position.noExchangeBetFound ? '₹0.00' : `${isProfit ? '+' : ''}₹${position.pnl.toFixed(2)}`}
          </Text>
          <Text style={[
            styles.pnlPercent,
            { color: position.noExchangeBetFound ? '#9ca3af' : isProfit ? Colors.profit : Colors.loss }
          ]}>
            {position.noExchangeBetFound ? 'NO BET' : `${isProfit ? '+' : ''}${position.pnlPercent.toFixed(1)}%`}
          </Text>
        </View>
      </View>

      {/* Warning Notice if bet was not matched on exchange */}
      {position.noExchangeBetFound && (
        <View style={styles.noBetWarning}>
          <Ionicons name="alert-circle-outline" size={16} color="#f87171" />
          <View style={{ flex: 1, marginLeft: 6 }}>
            <Text style={styles.noBetWarningTitle}>No Matched Bet On Exchange</Text>
            <Text style={styles.noBetWarningSub}>
              Bet was rejected, canceled, or closed on MacBook365. Phantom cashout disabled.
            </Text>
          </View>
          {onRemove && (
            <TouchableOpacity 
              style={styles.removeGhostBtn}
              onPress={() => onRemove(position.id)}
            >
              <Text style={styles.removeGhostBtnText}>REMOVE</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Free-Bet Status Banner if Stake was already recovered */}
      {position.isFreeBet && (
        <View style={styles.freeBetBanner}>
          <Ionicons name="shield-checkmark" size={15} color="#10b981" />
          <Text style={styles.freeBetBannerText}>
            Stake of ₹{(position.freeBetProfitLocked ?? liability).toLocaleString('en-IN')} returned to wallet. Downside risk is now ₹0!
          </Text>
        </View>
      )}

      {/* Metrics Row */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCol}>
          <Text style={styles.metricSub}>ENTRY ODDS</Text>
          <Text style={styles.metricMain}>{position.entryOdds.toFixed(2)}</Text>
        </View>

        <View style={styles.metricCol}>
          <Text style={styles.metricSub}>LIVE OPPOSING</Text>
          <Text style={[styles.metricMain, { color: Colors.primary }]}>
            {position.currentOdds.toFixed(2)}
          </Text>
        </View>

        <View style={styles.metricCol}>
          <Text style={styles.metricSub}>{isLay ? 'BACKER STAKE' : 'INVESTED STAKE'}</Text>
          <Text style={styles.metricMain}>₹{position.entryStake.toLocaleString('en-IN')}</Text>
        </View>

        <View style={styles.metricCol}>
          <Text style={styles.metricSub}>{position.isFreeBet ? 'RISK (FREE-BET)' : (isLay ? 'DEDUCTED RISK' : 'POTENTIAL PROFIT')}</Text>
          <Text style={[styles.metricMain, { color: position.isFreeBet ? Colors.profit : (isLay ? Colors.loss : Colors.profit) }]}>
            {position.isFreeBet ? '₹0.00' : `₹${(isLay ? liability : potentialProfit).toLocaleString('en-IN')}`}
          </Text>
        </View>
      </View>

      {/* Auto-Cashout Protection Bar */}
      <View style={styles.autoCashoutBar}>
        <View style={styles.autoCashoutLeft}>
          <Ionicons 
            name={position.autoCashoutEnabled ? "shield-checkmark" : "shield-outline"} 
            size={16} 
            color={position.autoCashoutEnabled ? Colors.profit : '#8a7d72'} 
          />
          <View style={styles.autoCashoutCol}>
            <Text style={[styles.autoCashoutLabel, { color: position.autoCashoutEnabled ? Colors.profit : '#c4b5a7' }]}>
              {position.autoCashoutEnabled 
                ? (position.trailingStopLossEnabled
                    ? `TRAILING SL ARMED (Trail: ${position.trailingDistancePercent || 15}%)`
                    : `AUTO-CASHOUT: ${[
                        isTpActive ? `TP +${position.targetProfitPercent}%${projectedTpRupees !== null ? ` (+₹${projectedTpRupees})` : ''}` : null,
                        isSlActive ? `SL -${position.stopLossPercent}%${projectedSlRupees !== null ? ` (-₹${projectedSlRupees})` : ''}` : null,
                      ].filter(Boolean).join(' | ') || 'ARMED'}`)
                : 'AUTO-CASHOUT: DISABLED'}
            </Text>
            <Text style={styles.autoCashoutSub}>
              {position.autoCashoutEnabled 
                ? `${position.trailingStopLossEnabled ? 'Ratchets SL to 0% at +15%, and trails at +30% • ' : ''}${isZeroFeeHedge ? '💎 Zero-Fee Counter-Hedge' : '⚡ Speed Cash (3% Fee)'}`
                : 'Tap to configure automated profit lock & stop loss'}
            </Text>
          </View>
        </View>

        {onEditCashout && !position.noExchangeBetFound && (
          <TouchableOpacity 
            style={[styles.editCashoutBtn, position.autoCashoutEnabled ? styles.editCashoutBtnActive : styles.addCashoutBtn]}
            onPress={() => onEditCashout(position)}
            activeOpacity={0.8}
          >
            <Ionicons 
              name={position.autoCashoutEnabled ? "create-outline" : "add-circle"} 
              size={12} 
              color={position.autoCashoutEnabled ? '#ffffff' : '#000000'} 
            />
            <Text style={[styles.editCashoutBtnText, !position.autoCashoutEnabled && { color: '#000000' }]}>
              {position.autoCashoutEnabled ? 'EDIT' : 'ARM'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Quick Action: "Free-Bet" / Partial Cashout (Stake Recovery) */}
      {!position.noExchangeBetFound && !position.isFreeBet && position.pnl > 0 && onFreeBet && (
        <TouchableOpacity
          style={styles.freeBetActionBtn}
          onPress={() => onFreeBet(position.id)}
          activeOpacity={0.8}
        >
          <Ionicons name="shield-half" size={16} color="#10b981" />
          <View style={styles.freeBetActionCol}>
            <Text style={styles.freeBetActionTitle}>
              🛡️ FREE-BET: RECOVER ₹{liability.toLocaleString('en-IN')} STAKE
            </Text>
            <Text style={styles.freeBetActionSub}>
              Cash out stake into balance. Remaining profit rides with ₹0 risk!
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={15} color="#10b981" />
        </TouchableOpacity>
      )}

      {/* Real Cashout Action Buttons */}
      {!position.noExchangeBetFound ? (
        <View style={styles.cashoutBtnContainer}>
          <TouchableOpacity 
            style={[
              styles.cashoutBtn,
              isProfit ? styles.cashoutProfitBtn : styles.cashoutLossBtn
            ]}
            onPress={() => onCashout(position.id)}
          >
            <Ionicons name={isZeroFeeHedge ? "diamond" : "flash"} size={15} color="#fff" />
            <View style={styles.cashoutBtnCol}>
              <Text style={styles.cashoutBtnText}>
                {isZeroFeeHedge ? '💎 ZERO-FEE HEDGE' : (position.isRealExchangeRisk ? 'EXCHANGE CASHOUT' : 'CASHOUT')} : {isProfit ? '+' : ''}₹{position.pnl.toFixed(2)}
              </Text>
              <Text style={styles.cashoutSubText}>
                Return to Balance: ₹{position.currentCashoutValue.toFixed(2)} {isZeroFeeHedge ? '(Saves 3% Haircut)' : (position.isRealExchangeRisk ? '(Matched Risk)' : `(Liability ₹${liability} + P&L)`)}
              </Text>
            </View>
          </TouchableOpacity>

          {/* Quick Counter-Hedge Button if currently on Speed Cashout & in profit */}
          {!isZeroFeeHedge && isProfit && onZeroFeeHedge && (
            <TouchableOpacity 
              style={styles.zeroFeeQuickBtn}
              onPress={() => onZeroFeeHedge(position.id)}
              activeOpacity={0.8}
            >
              <Ionicons name="diamond-outline" size={13} color="#38bdf8" />
              <Text style={styles.zeroFeeQuickText}>HEDGE (0% FEE)</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <View style={styles.disabledCashoutBtn}>
          <Text style={styles.disabledCashoutText}>CASHOUT DISABLED (No Live Exchange Risk)</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 14,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  titleInfo: {
    flex: 1,
    marginRight: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  betTypeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  backBadge: {
    backgroundColor: Colors.back,
  },
  layBadge: {
    backgroundColor: Colors.lay,
  },
  betTypeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  marketTypeBadge: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
    backgroundColor: Colors.surfaceBorder,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  bmBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  bmBadgeText: {
    color: '#f59e0b',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  autoCashoutActiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 3,
  },
  autoCashoutText: {
    color: Colors.profit,
    fontSize: 8,
    fontWeight: '700',
  },
  runnerName: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  eventName: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  pnlPill: {
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  pnlProfit: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  pnlLoss: {
    backgroundColor: 'rgba(244, 63, 94, 0.1)',
    borderColor: 'rgba(244, 63, 94, 0.3)',
  },
  pnlDisabled: {
    backgroundColor: '#1e1610',
    borderColor: '#38281d',
  },
  simBadge: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#334155',
  },
  simBadgeText: {
    color: '#94a3b8',
    fontSize: 8,
    fontWeight: '800',
  },
  realExchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  realExchText: {
    color: '#10b981',
    fontSize: 8,
    fontWeight: '900',
  },
  unmatchedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  unmatchedText: {
    color: '#ef4444',
    fontSize: 8,
    fontWeight: '900',
  },
  noBetWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 8,
    padding: 8,
    marginBottom: 10,
  },
  noBetWarningTitle: {
    color: '#f87171',
    fontSize: 10.5,
    fontWeight: '800',
  },
  noBetWarningSub: {
    color: '#d1d5db',
    fontSize: 8.5,
    marginTop: 1,
  },
  removeGhostBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 4,
    marginLeft: 6,
  },
  removeGhostBtnText: {
    color: '#fff',
    fontSize: 8.5,
    fontWeight: '900',
  },
  disabledCashoutBtn: {
    backgroundColor: '#261a12',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#3d2b1f',
  },
  disabledCashoutText: {
    color: '#78695f',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  pnlAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  pnlPercent: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  metricCol: {
    alignItems: 'center',
  },
  metricSub: {
    color: Colors.textMuted,
    fontSize: 8,
    fontWeight: '700',
    marginBottom: 2,
  },
  metricMain: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  cashoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  cashoutProfitBtn: {
    backgroundColor: Colors.profit,
  },
  cashoutLossBtn: {
    backgroundColor: '#dc2626',
  },
  cashoutBtnCol: {
    alignItems: 'center',
  },
  cashoutBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  cashoutSubText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 9,
    fontWeight: '600',
    marginTop: 1,
  },
  autoCashoutBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1b130e',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 10,
    marginBottom: 8,
  },
  autoCashoutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  autoCashoutCol: {
    flex: 1,
  },
  autoCashoutLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  autoCashoutSub: {
    color: '#8a796b',
    fontSize: 8.5,
    marginTop: 1,
  },
  editCashoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 5,
  },
  editCashoutBtnActive: {
    backgroundColor: '#2b1f16',
    borderWidth: 1,
    borderColor: '#3d2b1f',
  },
  addCashoutBtn: {
    backgroundColor: '#ffcc00',
  },
  editCashoutBtnText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  zeroFeeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  zeroFeeBadgeText: {
    color: '#38bdf8',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  freeBetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#10b981',
  },
  freeBetBadgeText: {
    color: '#10b981',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  trailingActiveBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  freeBetBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    marginBottom: 10,
  },
  freeBetBannerText: {
    color: '#10b981',
    fontSize: 9.5,
    fontWeight: '700',
    flex: 1,
  },
  freeBetActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0d281e',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  freeBetActionCol: {
    flex: 1,
  },
  freeBetActionTitle: {
    color: '#34d399',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  freeBetActionSub: {
    color: '#a7f3d0',
    fontSize: 8.5,
    marginTop: 1,
  },
  cashoutBtnContainer: {
    gap: 6,
  },
  zeroFeeQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#0f2231',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    paddingVertical: 6,
    borderRadius: 6,
  },
  zeroFeeQuickText: {
    color: '#38bdf8',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { AutoStakeRule } from '../types';

interface RuleCardProps {
  rule: AutoStakeRule;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onRearm?: (id: string) => void;
  onEdit?: (rule: AutoStakeRule) => void;
  onConfigureCashout?: (rule: AutoStakeRule) => void;
  onViewCashout?: (rule: AutoStakeRule) => void;
}

export const AutoStakeRuleCard: React.FC<RuleCardProps> = ({
  rule,
  onToggle,
  onDelete,
  onRearm,
  onEdit,
  onConfigureCashout,
  onViewCashout,
}) => {
  const isBack = rule.betType === 'BACK';
  const isCricketRuns = rule.marketCategory === 'CRICKET_RUNS';
  const isFootballGoals = rule.marketCategory === 'FOOTBALL_GOALS';
  const isBookmaker = rule.marketCategory === 'BOOKMAKER' || rule.marketType === 'BM';

  const isTpActive = rule.takeProfitEnabled !== false && rule.targetProfitPercent !== undefined && rule.targetProfitPercent !== null;
  const isSlActive = rule.stopLossEnabled !== false && rule.stopLossPercent !== undefined && rule.stopLossPercent !== null;

  const cardPotentialWin = isBack
    ? +(rule.stakeAmount * Math.max(0, (rule.triggerOdds || 2.0) - 1)).toFixed(2)
    : rule.stakeAmount;
  const cardLiability = !isBack
    ? +(rule.stakeAmount * Math.max(0, (rule.triggerOdds || 2.0) - 1)).toFixed(2)
    : rule.stakeAmount;

  const cardTpRupees = isTpActive && rule.targetProfitPercent !== undefined && rule.targetProfitPercent !== null
    ? +((cardPotentialWin * rule.targetProfitPercent) / 100).toFixed(0)
    : null;
  const cardSlRupees = isSlActive && rule.stopLossPercent !== undefined && rule.stopLossPercent !== null
    ? +((cardLiability * Math.abs(rule.stopLossPercent)) / 100).toFixed(0)
    : null;

  const getStatusColor = () => {
    switch (rule.status) {
      case 'WATCHING': return Colors.primary;
      case 'TRIGGERING': return Colors.warning;
      case 'TRIGGERED': return Colors.profit;
      case 'FAILED': return Colors.loss;
      default: return Colors.textMuted;
    }
  };

  const handleDeletePress = () => {
    if (rule.status === 'TRIGGERED') {
      Alert.alert(
        'Delete Rule Record',
        'This rule has already placed an order on the exchange.\n\nDeleting this will remove the card from your Bot List, but your live bet position remains ACTIVE in the Cashout screen until cashed out or settled.\n\nDo you want to delete this rule record?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete Record',
            style: 'destructive',
            onPress: () => onDelete(rule.id),
          },
        ]
      );
    } else {
      onDelete(rule.id);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.infoLeft}>
          <View style={styles.badgeRow}>
            {/* Strategy / Market Category Badge */}
            {isBookmaker ? (
              <View style={styles.bmBadge}>
                <Text style={styles.bmBadgeText}>⚡ BM (1s FAST)</Text>
              </View>
            ) : isCricketRuns ? (
              <View style={styles.runsBadge}>
                <Text style={styles.runsBadgeText}>🏏 CRICKET RUNS</Text>
              </View>
            ) : isFootballGoals ? (
              <View style={styles.goalsBadge}>
                <Text style={styles.goalsBadgeText}>⚽ GOALS MARKET</Text>
              </View>
            ) : (
              <View style={[styles.betTypeBadge, isBack ? styles.backBadge : styles.layBadge]}>
                <Text style={styles.betTypeText}>{rule.betType}</Text>
              </View>
            )}

            {isCricketRuns && (
              <View style={[styles.sideBadge, rule.fancySide === 'YES' ? styles.sideYes : styles.sideNo]}>
                <Text style={styles.sideBadgeText}>{rule.fancySide || 'YES'}</Text>
              </View>
            )}

            <View style={[styles.statusBadge, { borderColor: getStatusColor() }]}>
              <View style={[styles.statusDot, { backgroundColor: getStatusColor() }]} />
              <Text style={[styles.statusText, { color: getStatusColor() }]}>{rule.status}</Text>
            </View>
            
            {rule.isSimulated && (
              <View style={styles.simBadge}>
                <Text style={styles.simText}>SIM</Text>
              </View>
            )}

            {rule.orderTtlSeconds && (
              <View style={styles.ttlBadge}>
                <Ionicons name="timer-outline" size={8} color="#38bdf8" />
                <Text style={styles.ttlBadgeText}>TTL {rule.orderTtlSeconds}s</Text>
              </View>
            )}

            {rule.maxSlippageTicks !== undefined && (
              <View style={styles.slipBadge}>
                <Ionicons name="shield-outline" size={8} color="#a78bfa" />
                <Text style={styles.slipBadgeText}>SLIP {rule.maxSlippageTicks}T</Text>
              </View>
            )}
          </View>
          <Text style={styles.ruleName}>{rule.name}</Text>
          <Text style={styles.runnerDesc}>{rule.marketName} • {rule.eventName}</Text>
        </View>

        <View style={styles.actionsRight}>
          {rule.status === 'TRIGGERED' ? (
            <View style={styles.filledBadge}>
              <Ionicons name="checkmark-circle" size={13} color="#10b981" />
              <Text style={styles.filledBadgeText}>ORDER FILLED</Text>
            </View>
          ) : (
            <Switch
              value={rule.enabled}
              onValueChange={() => onToggle(rule.id)}
              trackColor={{ false: Colors.surfaceBorder, true: 'rgba(0, 229, 255, 0.4)' }}
              thumbColor={rule.enabled ? Colors.primary : Colors.textMuted}
            />
          )}
          <TouchableOpacity onPress={handleDeletePress} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={16} color={Colors.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Condition & Stake Spec */}
      <View style={styles.detailsRow}>
        <View style={styles.detailBox}>
          <Text style={styles.detailLabel}>TRIGGER CONDITION</Text>
          <Text style={styles.detailValue}>
            {isCricketRuns 
              ? `Runs ${rule.runsCondition || '<='} ${rule.targetRuns} (Live: ${rule.currentRuns ?? '--'})`
              : `Odds ${rule.conditionOperator} ${rule.triggerOdds.toFixed(2)}${rule.triggerOddsMax ? ` & <= ${rule.triggerOddsMax.toFixed(2)}` : ''}`
            }
          </Text>
        </View>

        <View style={styles.detailBox}>
          <Text style={styles.detailLabel}>STAKE & RISK</Text>
          <Text style={styles.detailValue}>
            {rule.stakeType === 'PERCENT_BALANCE' 
              ? `${rule.stakeAmount}% of Bal` 
              : rule.betType === 'LAY'
                ? `₹${rule.stakeAmount} (Risk: ₹${(rule.stakeAmount * (rule.triggerOdds - 1)).toFixed(0)})`
                : `₹${rule.stakeAmount}`}
          </Text>
        </View>

        <View style={styles.detailBox}>
          <Text style={styles.detailLabel}>AUTO-CASHOUT</Text>
          <Text style={[styles.detailValue, { color: rule.autoCashoutAttached ? Colors.profit : Colors.textMuted }]}>
            {rule.autoCashoutAttached
              ? [
                  isTpActive ? `TP +${rule.targetProfitPercent}%${cardTpRupees !== null ? ` (+₹${cardTpRupees})` : ''}` : null,
                  isSlActive ? `SL -${rule.stopLossPercent}%${cardSlRupees !== null ? ` (-₹${cardSlRupees})` : ''}` : null,
                ].filter(Boolean).join(' | ') || 'OFF'
              : 'OFF'}
          </Text>
        </View>
      </View>

      {/* Triggered Status: Action Bar with Auto-Cashout & Edit / Re-arm */}
      {rule.status === 'TRIGGERED' && (
        <View style={styles.triggeredActionBar}>
          <View style={styles.triggeredHeaderRow}>
            <View style={styles.triggeredStatusLeft}>
              <Ionicons name="checkmark-done-circle" size={15} color="#10b981" />
              <Text style={styles.triggeredStatusTitle}>Order Executed • Live Position Active</Text>
            </View>
            {onViewCashout && (
              <TouchableOpacity
                style={styles.shortcutCashoutBtn}
                onPress={() => onViewCashout(rule)}
                activeOpacity={0.7}
              >
                <Text style={styles.shortcutCashoutText}>Live Cashout</Text>
                <Ionicons name="chevron-forward" size={13} color={Colors.primary} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.triggeredButtonsRow}>
            {onConfigureCashout && (
              <TouchableOpacity
                style={styles.triggeredCashoutActionBtn}
                onPress={() => onConfigureCashout(rule)}
                activeOpacity={0.8}
              >
                <Ionicons name="shield-checkmark" size={13} color="#10b981" />
                <Text style={styles.triggeredCashoutActionText}>AUTO-CASHOUT</Text>
              </TouchableOpacity>
            )}

            {onEdit && (
              <TouchableOpacity
                style={styles.triggeredEditActionBtn}
                onPress={() => onEdit(rule)}
                activeOpacity={0.8}
              >
                <Ionicons name="create-outline" size={13} color="#000" />
                <Text style={styles.triggeredEditActionText}>EDIT & RE-ARM</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* Failed Status & Re-arm Action */}
      {rule.status === 'FAILED' && (
        <View style={styles.failedContainer}>
          <View style={styles.failedInfo}>
            <Ionicons name="alert-circle" size={16} color={Colors.loss} />
            <Text style={styles.failedText} numberOfLines={2}>
              {rule.failureReason || 'Bet placement failed or timed out'}
            </Text>
          </View>
          {onRearm && (
            <TouchableOpacity 
              style={styles.rearmBtn}
              onPress={() => onRearm(rule.id)}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={13} color="#000" />
              <Text style={styles.rearmBtnText}>RE-ARM BOT</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Triggering / In-Flight Status Indicator */}
      {rule.status === 'TRIGGERING' && (
        <View style={styles.triggeringContainer}>
          <Ionicons name="flash" size={14} color={Colors.warning} />
          <Text style={styles.triggeringText}>Placing order on exchange...</Text>
        </View>
      )}

      {/* Edit Rule Action Bar for Watching / Idle rules */}
      {rule.status !== 'TRIGGERED' && onEdit && (
        <View style={styles.editBarRow}>
          {rule.status === 'WATCHING' ? (
            <View style={styles.liveWatchTag}>
              <View style={styles.watchDot} />
              <Text style={styles.liveWatchText}>MONITORING LIVE</Text>
            </View>
          ) : (
            <View />
          )}
          <TouchableOpacity 
            style={styles.editRuleBtn}
            onPress={() => onEdit(rule)}
            activeOpacity={0.8}
          >
            <Ionicons name="create-outline" size={13} color="#000" />
            <Text style={styles.editRuleBtnText}>EDIT TRIGGER & STAKE</Text>
          </TouchableOpacity>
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
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  infoLeft: {
    flex: 1,
    marginRight: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  bmBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  bmBadgeText: {
    color: '#f59e0b',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  ttlBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  ttlBadgeText: {
    color: '#38bdf8',
    fontSize: 8,
    fontWeight: '900',
  },
  slipBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(167, 139, 250, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.4)',
  },
  slipBadgeText: {
    color: '#a78bfa',
    fontSize: 8,
    fontWeight: '900',
  },
  runsBadge: {
    backgroundColor: 'rgba(241, 196, 15, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  runsBadgeText: {
    color: Colors.accent,
    fontSize: 8,
    fontWeight: '900',
  },
  goalsBadge: {
    backgroundColor: 'rgba(0, 229, 255, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  goalsBadgeText: {
    color: Colors.primary,
    fontSize: 8,
    fontWeight: '900',
  },
  sideBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  sideYes: {
    backgroundColor: Colors.back,
  },
  sideNo: {
    backgroundColor: Colors.lay,
  },
  sideBadgeText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '800',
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
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 4,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  statusText: {
    fontSize: 9,
    fontWeight: '700',
  },
  simBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  simText: {
    color: Colors.warning,
    fontSize: 8,
    fontWeight: '800',
  },
  ruleName: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  runnerDesc: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  actionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteBtn: {
    padding: 6,
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    padding: 10,
    borderRadius: 8,
  },
  detailBox: {
    flex: 1,
  },
  detailLabel: {
    color: Colors.textMuted,
    fontSize: 8,
    fontWeight: '700',
    marginBottom: 2,
  },
  detailValue: {
    color: Colors.text,
    fontSize: 10,
    fontWeight: '700',
  },
  failedContainer: {
    marginTop: 10,
    padding: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  failedInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  failedText: {
    color: Colors.loss,
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  rearmBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  rearmBtnText: {
    color: '#000',
    fontSize: 11,
    fontWeight: '800',
  },
  triggeringContainer: {
    marginTop: 10,
    padding: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  triggeringText: {
    color: Colors.warning,
    fontSize: 11,
    fontWeight: '700',
  },
  editBarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1b130e',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38281d',
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
  },
  liveWatchTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  watchDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#f59e0b',
  },
  liveWatchText: {
    color: '#c4b5a7',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  editRuleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffcc00',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  editRuleBtnText: {
    color: '#000000',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  filledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  filledBadgeText: {
    color: '#10b981',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  triggeredActionBar: {
    marginTop: 10,
    backgroundColor: '#16120e',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
    padding: 10,
  },
  triggeredHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  triggeredStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  triggeredStatusTitle: {
    color: '#d1c7bd',
    fontSize: 10.5,
    fontWeight: '700',
  },
  shortcutCashoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  shortcutCashoutText: {
    color: Colors.primary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  triggeredButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  triggeredCashoutActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: '#10b981',
    paddingVertical: 7,
    borderRadius: 6,
  },
  triggeredCashoutActionText: {
    color: '#10b981',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  triggeredEditActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#ffcc00',
    paddingVertical: 7,
    borderRadius: 6,
  },
  triggeredEditActionText: {
    color: '#000000',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});

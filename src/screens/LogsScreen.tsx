import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { storageService } from '../services/storage';
import { botEngine } from '../services/botEngine';
import { ExecutionLog } from '../types';

interface LogsScreenProps {
  logs: ExecutionLog[];
}

export const LogsScreen: React.FC<LogsScreenProps> = ({ logs }) => {
  const [filter, setFilter] = useState<string>('ALL');

  const filteredLogs = logs.filter((l) => {
    if (filter === 'ALL') return true;
    if (filter === 'STAKES') return l.type === 'ORDER_PLACED' || l.type === 'STAKE_TRIGGER';
    if (filter === 'CASHOUTS') return l.type === 'CASHOUT_TRIGGER';
    if (filter === 'ERRORS') return l.type === 'ERROR';
    return true;
  });

  const handleClear = async () => {
    await storageService.clearLogs();
    botEngine.init();
  };

  const getLogColor = (type: ExecutionLog['type']) => {
    switch (type) {
      case 'CASHOUT_TRIGGER': return Colors.profit;
      case 'ORDER_PLACED': return Colors.primary;
      case 'ERROR': return Colors.loss;
      case 'STAKE_TRIGGER': return Colors.warning;
      default: return Colors.textMuted;
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Ionicons name="terminal" size={20} color={Colors.primary} />
        <View style={styles.headerTitles}>
          <Text style={styles.title}>BOT AUDIT LOGS</Text>
          <Text style={styles.subtitle}>Execution trail with millisecond precision</Text>
        </View>
        {logs.length > 0 && (
          <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
            <Ionicons name="trash-bin-outline" size={14} color={Colors.loss} />
            <Text style={styles.clearText}>CLEAR</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabsRow}>
        {[
          { id: 'ALL', label: `All (${logs.length})` },
          { id: 'STAKES', label: 'Stakes' },
          { id: 'CASHOUTS', label: 'Cashouts' },
          { id: 'ERRORS', label: 'Errors' },
        ].map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tabBtn, filter === tab.id && styles.tabBtnActive]}
            onPress={() => setFilter(tab.id)}
          >
            <Text style={[styles.tabText, filter === tab.id && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Log Feed */}
      {filteredLogs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="newspaper-outline" size={32} color={Colors.textMuted} />
          <Text style={styles.emptyText}>No logs match the current filter.</Text>
        </View>
      ) : (
        filteredLogs.map((log) => {
          const color = getLogColor(log.type);
          const date = new Date(log.timestamp);
          const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + 
                          '.' + String(date.getMilliseconds()).padStart(3, '0');

          return (
            <View key={log.id} style={styles.logCard}>
              <View style={styles.logHeader}>
                <View style={styles.badgeRow}>
                  <View style={[styles.typeBadge, { borderColor: color }]}>
                    <Text style={[styles.typeBadgeText, { color }]}>{log.type}</Text>
                  </View>
                  {log.isSimulated && (
                    <View style={styles.simBadge}>
                      <Text style={styles.simText}>SIM</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.timeText}>{timeStr}</Text>
              </View>

              <Text style={styles.logTitle}>{log.title}</Text>
              <Text style={styles.logDetails}>{log.details}</Text>
            </View>
          );
        })
      )}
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
    marginBottom: 14,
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
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
  },
  clearText: {
    color: Colors.loss,
    fontSize: 9,
    fontWeight: '700',
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 16,
  },
  tabBtn: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  tabBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  tabText: {
    color: Colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  tabTextActive: {
    color: Colors.primary,
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 12,
    marginTop: 8,
  },
  logCard: {
    backgroundColor: Colors.cardBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 12,
    marginBottom: 10,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  typeBadge: {
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  typeBadgeText: {
    fontSize: 8,
    fontWeight: '800',
  },
  simBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  simText: {
    color: Colors.warning,
    fontSize: 7,
    fontWeight: '800',
  },
  timeText: {
    color: Colors.textMuted,
    fontSize: 9,
  },
  logTitle: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 3,
  },
  logDetails: {
    color: Colors.textSecondary,
    fontSize: 10,
    lineHeight: 14,
  },
});

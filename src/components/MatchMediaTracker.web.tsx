import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EventData, ActivePosition } from '../types';
import { botEngine } from '../services/botEngine';
import { buildScorecardHtml } from './ScorecardHtmlBuilder';

export interface MatchMediaTrackerProps {
  event: EventData;
  openBets: ActivePosition[];
  onCashoutPosition?: (positionId: string) => void;
}

export const MatchMediaTracker: React.FC<MatchMediaTrackerProps> = ({
  event,
  openBets,
  onCashoutPosition,
}) => {
  const [activeTab, setActiveTab] = useState<'SCORECARD' | 'STREAM' | 'OPEN_BETS'>('SCORECARD');
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [scorecardHeight, setScorecardHeight] = useState<number>(240);
  const [scorecardReloadKey, setScorecardReloadKey] = useState<number>(1);
  const [streamReloadKey, setStreamReloadKey] = useState<number>(1);

  const cleanEventId = (event.eventId || '').replace(/:/g, '_');
  const liveStreamUrl = event.scorecard?.streamUrl || `https://s.strike46.com/?eventId=${cleanEventId}`;

  // Build the live SportRadar / Indisports scorecard HTML
  const scorecardHtml = buildScorecardHtml({
    eventId: event.eventId,
    sportId: String(event.sportId || '1'),
    eventName: event.eventName || 'In-Play Match',
    srEventId: event.scorecard?.srEventId,
  });

  // Listen for dynamic scorecard height adjustments from SportRadar widget
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      try {
        let data = e.data;
        if (typeof data === 'string') {
          data = JSON.parse(data);
        }
        if (data && data.type === 'SCORECARD_HEIGHT' && typeof data.height === 'number') {
          const nextH = Math.max(220, Math.min(500, Math.round(data.height)));
          setScorecardHeight(nextH);
        }
      } catch {
        // ignore non-json messages
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const handleCashout = async (positionId: string) => {
    if (onCashoutPosition) {
      onCashoutPosition(positionId);
    } else {
      await botEngine.executeManualCashout(positionId);
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Top Authentic Tabs Matching User Screenshot 1-to-1 */}
      <View style={styles.tabBar}>
        {/* SCORECARD TAB */}
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'SCORECARD' && styles.tabButtonActive]}
          onPress={() => {
            setActiveTab('SCORECARD');
            setIsExpanded(true);
          }}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabButtonText, activeTab === 'SCORECARD' && styles.tabButtonTextActive]}>
            SCORECARD
          </Text>
        </TouchableOpacity>

        {/* LIVE STREAM TAB */}
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'STREAM' && styles.tabButtonActive]}
          onPress={() => {
            setActiveTab('STREAM');
            setIsExpanded(true);
          }}
          activeOpacity={0.8}
        >
          <Ionicons
            name="play-circle"
            size={14}
            color={activeTab === 'STREAM' ? '#18110b' : '#ffffff'}
            style={{ marginRight: 4 }}
          />
          <Text style={[styles.tabButtonText, activeTab === 'STREAM' && styles.tabButtonTextActive]}>
            LIVE STREAM
          </Text>
        </TouchableOpacity>

        {/* OPEN BETS TAB */}
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'OPEN_BETS' && styles.tabButtonActive]}
          onPress={() => {
            setActiveTab('OPEN_BETS');
            setIsExpanded(true);
          }}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabButtonText, activeTab === 'OPEN_BETS' && styles.tabButtonTextActive]}>
            OPEN BETS ({openBets.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* 2. Collapsible Header Banner */}
      <TouchableOpacity
        style={styles.dropdownHeader}
        onPress={() => setIsExpanded(!isExpanded)}
        activeOpacity={0.85}
      >
        <Text style={styles.dropdownHeaderText}>
          {activeTab === 'SCORECARD' ? 'Live Score' : activeTab === 'STREAM' ? 'Live Stream Player' : `Open Bets (${openBets.length})`}
        </Text>
        <Ionicons
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color="#18110b"
        />
      </TouchableOpacity>

      {/* 3. Tab Content */}
      {isExpanded && (
        <View style={styles.contentBody}>
          {/* TAB 1: REAL-TIME SCORECARD WIDGET */}
          {activeTab === 'SCORECARD' && (
            <View style={styles.scorecardContainer}>
              <View style={styles.scorecardHeaderRow}>
                <View style={styles.liveScoreBadge}>
                  <View style={styles.livePulseDot} />
                  <Text style={styles.liveScoreBadgeText}>REAL-TIME SPORTRADAR FEED</Text>
                </View>
                <TouchableOpacity
                  style={styles.reloadSmallBtn}
                  onPress={() => setScorecardReloadKey((k) => k + 1)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="reload" size={13} color="#f3f4f6" />
                </TouchableOpacity>
              </View>

              <View style={[styles.widgetWrapper, { height: scorecardHeight }]}>
                {React.createElement('iframe', {
                  key: scorecardReloadKey,
                  srcDoc: scorecardHtml,
                  style: {
                    width: '100%',
                    height: scorecardHeight,
                    border: 'none',
                    backgroundColor: '#120e0b',
                  },
                  title: 'Live Scorecard Widget',
                  sandbox: 'allow-same-origin allow-scripts allow-forms allow-popups',
                })}
              </View>
            </View>
          )}

          {/* TAB 2: LIVE STREAM */}
          {activeTab === 'STREAM' && (
            <View style={styles.streamContainer}>
              <View style={styles.streamHeaderBar}>
                <View style={styles.liveBadgeRow}>
                  <View style={styles.livePulseDot} />
                  <Text style={styles.liveBadgeText}>LIVE IN-PLAY BROADCAST</Text>
                </View>
                <TouchableOpacity
                  style={styles.streamReloadBtn}
                  onPress={() => setStreamReloadKey((prev) => prev + 1)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="reload" size={13} color="#f3f4f6" />
                </TouchableOpacity>
              </View>

              <View style={styles.streamVideoWrapper}>
                {React.createElement('iframe', {
                  key: streamReloadKey,
                  src: liveStreamUrl,
                  style: {
                    width: '100%',
                    height: 240,
                    border: 'none',
                    backgroundColor: '#000000',
                  },
                  allow: 'autoplay; fullscreen',
                  allowFullScreen: true,
                  title: 'Live Match Broadcast',
                })}
              </View>
            </View>
          )}

          {/* TAB 3: OPEN BETS */}
          {activeTab === 'OPEN_BETS' && (
            <View style={styles.openBetsContainer}>
              {openBets.length === 0 ? (
                <View style={styles.noBetsContainer}>
                  <Ionicons name="receipt-outline" size={32} color="#6b7280" />
                  <Text style={styles.noBetsText}>No open bets placed on this match.</Text>
                  <Text style={styles.noBetsSubText}>Tap any odds box below to place instant 1-tap bets.</Text>
                </View>
              ) : (
                <ScrollView style={styles.betsScrollView} showsVerticalScrollIndicator={false}>
                  {openBets.map((pos) => {
                    const isBack = pos.betType === 'BACK';
                    const isProfit = (pos.realCashoutPnl ?? pos.pnl) >= 0;
                    return (
                      <View key={pos.id} style={styles.betCard}>
                        <View style={styles.betCardHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.betRunnerName} numberOfLines={1}>
                              {pos.runnerName}
                            </Text>
                            <Text style={styles.betMarketName}>
                              {pos.marketName || 'Match Odds'} • {pos.marketCategory || 'IN-PLAY'}
                            </Text>
                          </View>

                          <View style={[styles.sideBadge, isBack ? styles.sideBadgeBack : styles.sideBadgeLay]}>
                            <Text style={[styles.sideBadgeText, isBack ? styles.sideBadgeTextBack : styles.sideBadgeTextLay]}>
                              {pos.betType}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.betStatsRow}>
                          <View style={styles.statCol}>
                            <Text style={styles.statLabel}>ODDS</Text>
                            <Text style={styles.statValue}>@{pos.entryOdds.toFixed(2)}</Text>
                          </View>

                          <View style={styles.statCol}>
                            <Text style={styles.statLabel}>STAKE</Text>
                            <Text style={styles.statValue}>₹{pos.entryStake.toFixed(0)}</Text>
                          </View>

                          <View style={styles.statCol}>
                            <Text style={styles.statLabel}>LIABILITY</Text>
                            <Text style={styles.statValue}>₹{pos.entryLiability.toFixed(0)}</Text>
                          </View>

                          <View style={styles.statCol}>
                            <Text style={styles.statLabel}>CASHOUT</Text>
                            <Text style={[styles.statValue, isProfit ? styles.textProfit : styles.textLoss]}>
                              {isProfit ? '+' : ''}₹{(pos.currentCashoutValue ?? pos.entryLiability).toFixed(2)}
                            </Text>
                          </View>
                        </View>

                        <TouchableOpacity
                          style={styles.cashoutBtn}
                          onPress={() => handleCashout(pos.id)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="flash" size={13} color="#ffffff" />
                          <Text style={styles.cashoutBtnText}>
                            CASHOUT NOW (
                            {isProfit ? '+' : ''}₹{(pos.realCashoutPnl ?? pos.pnl).toFixed(2)})
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#110d0a',
    borderRadius: 8,
    marginHorizontal: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#2b211a',
    overflow: 'hidden',
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#16100c',
    gap: 8,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#38281d',
    backgroundColor: '#1d1510',
  },
  tabButtonActive: {
    backgroundColor: '#ff7a59',
    borderColor: '#ff7a59',
  },
  tabButtonText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.3,
  },
  tabButtonTextActive: {
    color: '#18110b',
  },
  dropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ff9070',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  dropdownHeaderText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#18110b',
  },
  contentBody: {
    backgroundColor: '#120e0b',
  },
  scorecardContainer: {
    padding: 8,
  },
  scorecardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  liveScoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  livePulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  liveScoreBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#10b981',
    letterSpacing: 0.5,
  },
  reloadSmallBtn: {
    padding: 4,
    backgroundColor: '#261b14',
    borderRadius: 4,
  },
  widgetWrapper: {
    width: '100%',
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#120e0b',
  },
  streamContainer: {
    backgroundColor: '#000000',
    borderRadius: 6,
    overflow: 'hidden',
  },
  streamHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1c1510',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#2f2016',
  },
  liveBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ef4444',
    letterSpacing: 0.5,
  },
  streamReloadBtn: {
    padding: 4,
    backgroundColor: '#2d1f16',
    borderRadius: 4,
  },
  streamVideoWrapper: {
    width: '100%',
    height: 240,
    backgroundColor: '#000000',
  },
  openBetsContainer: {
    padding: 10,
    minHeight: 120,
  },
  noBetsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 4,
  },
  noBetsText: {
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  noBetsSubText: {
    color: '#6b7280',
    fontSize: 10,
    textAlign: 'center',
  },
  betsScrollView: {
    maxHeight: 280,
  },
  betCard: {
    backgroundColor: '#1c1510',
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#302117',
  },
  betCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  betRunnerName: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  betMarketName: {
    fontSize: 10,
    color: '#9ca3af',
    marginTop: 2,
  },
  sideBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 3,
  },
  sideBadgeBack: {
    backgroundColor: 'rgba(96, 165, 250, 0.2)',
  },
  sideBadgeLay: {
    backgroundColor: 'rgba(244, 114, 182, 0.2)',
  },
  sideBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  sideBadgeTextBack: {
    color: '#60a5fa',
  },
  sideBadgeTextLay: {
    color: '#f472b6',
  },
  betStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#120d09',
    borderRadius: 4,
    padding: 8,
    marginBottom: 8,
  },
  statCol: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 9,
    color: '#6b7280',
    fontWeight: '700',
  },
  statValue: {
    fontSize: 11,
    color: '#f3f4f6',
    fontWeight: '800',
    marginTop: 2,
  },
  textProfit: {
    color: '#10b981',
  },
  textLoss: {
    color: '#ef4444',
  },
  cashoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f59e0b',
    borderRadius: 4,
    paddingVertical: 6,
    gap: 6,
  },
  cashoutBtnText: {
    color: '#18110b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});

export default MatchMediaTracker;

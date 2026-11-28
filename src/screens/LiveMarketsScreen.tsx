import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { botEngine } from '../services/botEngine';
import { OddsLadder } from '../components/OddsLadder';
import { QuickStakeModal, QuickStakeTarget } from '../components/QuickStakeModal';
import { MatchMediaTracker } from '../components/MatchMediaTracker';
import { EventData, Runner, BetType, MarketCategory } from '../types';

interface LiveMarketsProps {
  onSelectOddsPrefill?: (prefill: {
    eventId: string;
    marketId: string;
    runnerId: string;
    betType: BetType;
    odds: number;
    marketCategory?: MarketCategory;
    targetRuns?: number;
    runsCondition?: '<=' | '>=' | '==';
    goalsLine?: string;
  }) => void;
  onNavigateTab?: (tab: string) => void;
}

export const LiveMarketsScreen: React.FC<LiveMarketsProps> = ({
  onSelectOddsPrefill,
  onNavigateTab,
}) => {
  const [events, setEvents] = useState<EventData[]>(botEngine.getEvents());
  const [activeSportFilter, setActiveSportFilter] = useState<string>('ALL');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>(new Date().toLocaleTimeString());
  const [quickStakeTarget, setQuickStakeTarget] = useState<QuickStakeTarget | null>(null);
  const [positions, setPositions] = useState(botEngine.getPositions());
  const [engineStatus, setEngineStatus] = useState(botEngine.getEngineStatus());

  // Sub-Markets Detailed Page State & Scroll Position Preservation
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [subMarketFilter, setSubMarketFilter] = useState<string>('ALL');
  const inPlayScrollRef = useRef<any>(null);
  const savedScrollOffsetRef = useRef<number>(0);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await botEngine.refreshMarkets();
      setEvents([...botEngine.getEvents()]);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (e) {
      console.warn('Refresh error:', e);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    // Initial fetch on mount
    handleRefresh();

    // Subscribe to live tick updates and event changes from botEngine
    const unsubscribe = botEngine.subscribe(() => {
      setEvents([...botEngine.getEvents()]);
      setPositions([...botEngine.getPositions()]);
      setEngineStatus(botEngine.getEngineStatus());
      setLastUpdated(new Date().toLocaleTimeString());
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Poll sub-markets every 3s while inspecting a match so live Runs lines, Goals lines, and odds stay fresh
  useEffect(() => {
    if (!selectedEventId || selectedEventId.startsWith('sim_')) return;
    const poll = setInterval(() => {
      botEngine.refreshEventMarkets(selectedEventId);
    }, 3000);
    return () => clearInterval(poll);
  }, [selectedEventId]);

  // Navigate to Match Sub-Markets View (Next Page)
  const handleOpenSubMarkets = (eventId: string) => {
    setSelectedEventId(eventId);
    setSubMarketFilter('ALL');
    // Immediately fetch deep real-time markets (Bookmakers, Runs, and Goals)
    botEngine.refreshEventMarkets(eventId);
  };

  // Return Back to In-Play List and restore the exact scroll position
  const handleBackToInPlay = () => {
    const targetY = savedScrollOffsetRef.current;
    setSelectedEventId(null);

    // Restore exact scroll offset smoothly without jumping to the top
    requestAnimationFrame(() => {
      inPlayScrollRef.current?.scrollTo({ y: targetY, animated: false });
    });
    setTimeout(() => {
      inPlayScrollRef.current?.scrollTo({ y: targetY, animated: false });
    }, 40);
  };

  const cricketCount = events.filter((e) => String(e.sportId) === '4').length;
  const footballCount = events.filter((e) => String(e.sportId) === '1').length;
  const tennisCount = events.filter((e) => String(e.sportId) === '2').length;

  const filteredEvents = activeSportFilter === 'ALL'
    ? events
    : events.filter((e) => String(e.sportId) === activeSportFilter);

  // Selected event for the Sub-Markets View
  const selectedEvent = selectedEventId ? events.find((e) => e.eventId === selectedEventId) : null;
  const allSubMarkets = selectedEvent?.markets || [];

  const cricketRunsCount = allSubMarkets.filter((m) => m.category === 'CRICKET_RUNS').length;
  const footballGoalsCount = allSubMarkets.filter((m) => m.category === 'FOOTBALL_GOALS').length;
  const bookmakerCount = allSubMarkets.filter((m) => m.marketType === 'BM').length;

  const filteredSubMarkets = allSubMarkets.filter((m) => {
    if (subMarketFilter === 'ALL') return true;
    if (subMarketFilter === 'MATCH_ODDS') return m.category === 'MATCH_ODDS' || m.marketType === 'MO';
    if (subMarketFilter === 'CRICKET_RUNS') return m.category === 'CRICKET_RUNS';
    if (subMarketFilter === 'FOOTBALL_GOALS') return m.category === 'FOOTBALL_GOALS';
    if (subMarketFilter === 'BM') return m.marketType === 'BM';
    return true;
  });

  // =========================================================================
  // VIEW 1: SUB-MARKETS DETAILED VIEW ("NEXT PAGE")
  // =========================================================================
  if (selectedEvent) {
    const isCricket = String(selectedEvent.sportId) === '4';
    const isFootball = String(selectedEvent.sportId) === '1';

    return (
      <View style={styles.detailContainer}>
        {/* Top Sticky Navigation Bar */}
        <View style={styles.subMarketsNavBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleBackToInPlay}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={18} color="#000000" />
            <Text style={styles.backBtnText}>BACK TO IN-PLAY</Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              style={styles.subRefreshBtn}
              onPress={() => botEngine.refreshEventMarkets(selectedEvent.eventId)}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh" size={12} color={Colors.primary} />
              <Text style={styles.subRefreshBtnText}>SYNC MATCH</Text>
            </TouchableOpacity>

            <View style={styles.subMarketLiveBadge}>
              <View style={styles.pulseDot} />
              <Text style={styles.subMarketLiveText}>LIVE</Text>
            </View>
          </View>
        </View>

        <ScrollView
          style={styles.subMarketsScroll}
          contentContainerStyle={styles.subMarketsContent}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled={true}
          showsVerticalScrollIndicator={true}
        >
          {/* Match Scoreboard Header Card */}
          <View style={styles.eventScorecard}>
            <View style={styles.scorecardTopRow}>
              <Text style={styles.scorecardCompetition} numberOfLines={1}>
                {selectedEvent.competitionName || 'In-Play Exchange'}
              </Text>
              <View style={styles.sportBadgeSmall}>
                <Text style={styles.sportBadgeSmallText}>
                  {isCricket ? '🏏 CRICKET' : isFootball ? '⚽ FOOTBALL' : '🎾 TENNIS'}
                </Text>
              </View>
            </View>

            <Text style={styles.scorecardTitle}>{selectedEvent.eventName}</Text>

            <View style={styles.scorecardMetaRow}>
              <View style={styles.activeMarketsPill}>
                <Ionicons name="layers" size={12} color={Colors.primary} />
                <Text style={styles.activeMarketsPillText}>
                  {allSubMarkets.length} Sub-Markets Available
                </Text>
              </View>
              <Text style={styles.scorecardTimeText}>Live Stream • {lastUpdated}</Text>
            </View>
          </View>

          {/* Authentic In-Play Media Tracker: Scorecard, Live Stream Player, Open Bets (Match specific) */}
          <MatchMediaTracker
            event={selectedEvent}
            openBets={positions.filter((p) => p.eventId === selectedEvent.eventId)}
            onCashoutPosition={async (positionId) => {
              await botEngine.executeManualCashout(positionId);
            }}
          />

          {/* Sub-Market Category Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.subMarketTabsScroll} contentContainerStyle={styles.subMarketTabsContent}>
            <TouchableOpacity
              style={[styles.subTabPill, subMarketFilter === 'ALL' && styles.subTabPillActive]}
              onPress={() => setSubMarketFilter('ALL')}
            >
              <Text style={[styles.subTabText, subMarketFilter === 'ALL' && styles.subTabTextActive]}>
                All ({allSubMarkets.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.subTabPill, subMarketFilter === 'MATCH_ODDS' && styles.subTabPillActive]}
              onPress={() => setSubMarketFilter('MATCH_ODDS')}
            >
              <Text style={[styles.subTabText, subMarketFilter === 'MATCH_ODDS' && styles.subTabTextActive]}>
                Match Odds
              </Text>
            </TouchableOpacity>

            {isCricket && cricketRunsCount > 0 && (
              <TouchableOpacity
                style={[styles.subTabPill, subMarketFilter === 'CRICKET_RUNS' && styles.subTabPillActive]}
                onPress={() => setSubMarketFilter('CRICKET_RUNS')}
              >
                <Text style={[styles.subTabText, subMarketFilter === 'CRICKET_RUNS' && styles.subTabTextActive]}>
                  🏏 Runs / Fancy ({cricketRunsCount})
                </Text>
              </TouchableOpacity>
            )}

            {isFootball && footballGoalsCount > 0 && (
              <TouchableOpacity
                style={[styles.subTabPill, subMarketFilter === 'FOOTBALL_GOALS' && styles.subTabPillActive]}
                onPress={() => setSubMarketFilter('FOOTBALL_GOALS')}
              >
                <Text style={[styles.subTabText, subMarketFilter === 'FOOTBALL_GOALS' && styles.subTabTextActive]}>
                  ⚽ Goals ({footballGoalsCount})
                </Text>
              </TouchableOpacity>
            )}

            {bookmakerCount > 0 && (
              <TouchableOpacity
                style={[styles.subTabPill, subMarketFilter === 'BM' && styles.subTabPillActive]}
                onPress={() => setSubMarketFilter('BM')}
              >
                <Text style={[styles.subTabText, subMarketFilter === 'BM' && styles.subTabTextActive]}>
                  Bookmaker ({bookmakerCount})
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          {/* Sub-Markets List */}
          {filteredSubMarkets.map((market) => {
            const marketPos = positions.find((p) => p.marketId === market.marketId);
            return (
              <View key={market.marketId} style={styles.subMarketCard}>
                <View style={styles.subMarketCardHeader}>
                  <View style={styles.marketNameRow}>
                    <Text style={styles.subMarketTitle}>{market.marketName}</Text>
                    <Text style={[
                      styles.marketTypeTag,
                      market.category === 'CRICKET_RUNS' && styles.marketTypeTagRuns,
                      market.category === 'FOOTBALL_GOALS' && styles.marketTypeTagGoals,
                      (market.marketType === 'BM' || market.category === 'BOOKMAKER') && styles.marketTypeTagBm,
                    ]}>
                      {market.category === 'CRICKET_RUNS'
                        ? 'RUNS FANCY'
                        : market.category === 'FOOTBALL_GOALS'
                          ? 'GOALS MARKET'
                          : (market.marketType === 'BM' || market.category === 'BOOKMAKER')
                            ? '⚡ BOOKMAKER (1s FAST)'
                            : market.marketType}
                    </Text>

                    {/* Live Exchange Cashout Button if position exists */}
                    {marketPos && (
                      <TouchableOpacity
                        style={[
                          styles.liveMarketCashoutBtn,
                          marketPos.pnl >= 0 ? styles.liveCashoutProfit : styles.liveCashoutLoss
                        ]}
                        onPress={() => botEngine.executeManualCashout(marketPos.id, 'EXCHANGE_ROW_CASHOUT')}
                      >
                        <Ionicons name="flash" size={10} color="#fff" />
                        <Text style={styles.liveCashoutText}>
                          Cashout : {marketPos.pnl >= 0 ? '+' : ''}₹{marketPos.pnl.toFixed(2)}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={styles.subMarketHint}>
                    {market.category === 'CRICKET_RUNS' ? '1-Tap YES/NO' : '1-Tap Back/Lay'}
                  </Text>
                </View>

                {/* Full Interactive Odds / Session Ladder */}
                <OddsLadder
                  market={market}
                  onSelectOdds={(runner: Runner, betType: BetType, price: number, meta?: any) => {
                    setQuickStakeTarget({
                      event: selectedEvent,
                      market,
                      runner,
                      betType,
                      price,
                      marketCategory: meta?.marketCategory || ((market.marketType === 'BM' || market.category === 'BOOKMAKER') ? 'BOOKMAKER' : market.category) || 'MATCH_ODDS',
                      runsLine: meta?.runsLine || runner.runsLine || market.runsLine,
                      fancySide: meta?.fancySide || runner.fancySide,
                      goalsLine: meta?.goalsLine,
                    });
                  }}
                />
              </View>
            );
          })}
        </ScrollView>

        {/* Quick-Stake Modal Sheet */}
        <QuickStakeModal
          visible={!!quickStakeTarget}
          target={quickStakeTarget}
          onClose={() => setQuickStakeTarget(null)}
          onViewBots={() => onNavigateTab && onNavigateTab('autostake')}
          onViewPositions={() => onNavigateTab && onNavigateTab('autocashout')}
        />
      </View>
    );
  }

  // =========================================================================
  // VIEW 2: MAIN IN-PLAY FEED (ONLY TEAM ODDS WITH SCROLL RESTORATION)
  // =========================================================================
  return (
    <View style={styles.container}>
      <ScrollView
        ref={inPlayScrollRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
        showsVerticalScrollIndicator={true}
        onScroll={(e) => {
          savedScrollOffsetRef.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
      >
        {/* Top Header Banner */}
        <View style={styles.header}>
          <View style={styles.iconCircle}>
            <Ionicons name="radio" size={18} color={Colors.profit} />
          </View>
          <View style={styles.headerTitles}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>IN-PLAY MATCH ODDS</Text>
              <View style={[styles.liveCounterBadge, engineStatus.isIdle && styles.idleCounterBadge]}>
                <View style={[styles.pulseDot, engineStatus.isIdle && { backgroundColor: '#9ca3af' }]} />
                <Text style={[styles.liveCounterText, engineStatus.isIdle && { color: '#9ca3af' }]}>
                  {engineStatus.isIdle ? '💤 SLEEPING (0 API)' : `${events.length} IN-PLAY`}
                </Text>
              </View>
            </View>
            <Text style={styles.subtitle}>
              Tap match for all sub-markets & session runs • Live feed {lastUpdated}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.refreshBtn, isRefreshing && styles.refreshBtnDisabled]}
            onPress={handleRefresh}
            disabled={isRefreshing}
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Ionicons name="refresh" size={13} color={Colors.primary} />
                <Text style={styles.refreshBtnText}>SYNC</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Sport Category Filter Chips */}
        <View style={styles.filtersRow}>
          {[
            { id: 'ALL', label: 'All In-Play', count: events.length },
            { id: '4', label: 'Cricket', count: cricketCount },
            { id: '1', label: 'Football', count: footballCount },
            { id: '2', label: 'Tennis', count: tennisCount },
          ].map((sport) => (
            <TouchableOpacity
              key={sport.id}
              style={[styles.filterChip, activeSportFilter === sport.id && styles.filterChipActive]}
              onPress={() => setActiveSportFilter(sport.id)}
            >
              <Text style={[styles.filterChipText, activeSportFilter === sport.id && styles.filterChipTextActive]}>
                {sport.label} ({sport.count})
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Column Header Strip (1 | X | 2) */}
        <View style={styles.columnHeaderStrip}>
          <Text style={styles.colHeaderMatch}>LIVE MATCH</Text>
          <View style={styles.colOddsHeaderGroup}>
            <Text style={styles.colHeaderOdd}>1</Text>
            <Text style={styles.colHeaderOdd}>X</Text>
            <Text style={styles.colHeaderOdd}>2</Text>
          </View>
        </View>

        {/* Empty State */}
        {filteredEvents.length === 0 && (
          <View style={styles.emptyContainer}>
            <Ionicons name="cloud-offline-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No In-Play Matches Loaded</Text>
            <Text style={styles.emptySub}>
              Connecting to Fairplay live exchange catalog...
            </Text>
            <TouchableOpacity style={styles.emptyLoadBtn} onPress={handleRefresh}>
              <Ionicons name="reload" size={16} color="#000" />
              <Text style={styles.emptyLoadBtnText}>Connect & Load Feed</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Match Rows with ONLY Team Odds */}
        {filteredEvents.map((evt) => {
          const isCricket = String(evt.sportId) === '4';
          const isFootball = String(evt.sportId) === '1';
          const allMarkets = evt.markets || [];

          // Find Main Match Odds market
          const moMarket = allMarkets.find((m) => m.category === 'MATCH_ODDS' || m.marketType === 'MO') || allMarkets[0];
          const runners = moMarket?.runners || [];

          const r1 = runners[0];
          const r2 = runners[1];
          const rDraw = runners.length > 2 ? runners[2] : null;

          const r1Back = r1?.back?.[0]?.price ?? null;
          const r1Lay = r1?.lay?.[0]?.price ?? (r1Back ? +(r1Back + 0.02).toFixed(2) : null);
          const r2Back = r2?.back?.[0]?.price ?? null;
          const r2Lay = r2?.lay?.[0]?.price ?? (r2Back ? +(r2Back + 0.02).toFixed(2) : null);
          const drawBack = rDraw?.back?.[0]?.price ?? null;
          const drawLay = rDraw?.lay?.[0]?.price ?? (drawBack ? +(drawBack + 0.04).toFixed(2) : null);
          const fmtVol = (size?: number | null) =>
            size && size > 0 ? (size >= 1000 ? `${(size / 1000).toFixed(0)}K` : String(Math.round(size))) : '-';

          return (
            <View key={evt.eventId} style={styles.teamMatchCard}>
              {/* Clickable Header: Tapping goes to Sub-Markets next page */}
              <TouchableOpacity
                style={styles.matchCardTop}
                onPress={() => handleOpenSubMarkets(evt.eventId)}
                activeOpacity={0.75}
              >
                <View style={styles.matchCardInfo}>
                  <View style={styles.badgeRow}>
                    <View style={styles.inPlayBadge}>
                      <View style={styles.pulseDot} />
                      <Text style={styles.inPlayText}>LIVE</Text>
                    </View>
                    <Text style={styles.competitionText} numberOfLines={1}>
                      {evt.competitionName}
                    </Text>
                    <View style={isCricket ? styles.sportTagCricket : styles.sportTagFootball}>
                      <Text style={styles.sportTagText}>
                        {isCricket ? '🏏' : isFootball ? '⚽' : '🎾'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.matchCardTitle} numberOfLines={1}>
                    {evt.eventName}
                  </Text>
                </View>

                {/* Sub-Markets Pill */}
                <View style={styles.subMarketCounterPill}>
                  <Text style={styles.subMarketCounterText}>
                    {allMarkets.length} Mkts ❯
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Team Odds Boxes Strip (1 | X | 2 Back/Lay) */}
              <View style={styles.teamOddsStrip}>
                {/* 1. Runner 1 Team Odds */}
                <View style={styles.oddsPairGroup}>
                  <TouchableOpacity
                    style={[styles.teamOddBox, styles.backBox, !r1Back && { opacity: 0.45 }]}
                    disabled={!r1Back}
                    onPress={() => {
                      if (r1 && moMarket && r1Back) {
                        setQuickStakeTarget({
                          event: evt,
                          market: moMarket,
                          runner: r1,
                          betType: 'BACK',
                          price: r1Back,
                          marketCategory: 'MATCH_ODDS',
                        });
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddPriceText}>{r1Back ? r1Back.toFixed(2) : '-'}</Text>
                    <Text style={styles.oddVolText}>{fmtVol(r1?.back?.[0]?.size)}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.teamOddBox, styles.layBox, !r1Lay && { opacity: 0.45 }]}
                    disabled={!r1Lay}
                    onPress={() => {
                      if (r1 && moMarket && r1Lay) {
                        setQuickStakeTarget({
                          event: evt,
                          market: moMarket,
                          runner: r1,
                          betType: 'LAY',
                          price: r1Lay,
                          marketCategory: 'MATCH_ODDS',
                        });
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddPriceText}>{r1Lay ? r1Lay.toFixed(2) : '-'}</Text>
                    <Text style={styles.oddVolText}>{fmtVol(r1?.lay?.[0]?.size)}</Text>
                  </TouchableOpacity>
                </View>

                {/* 2. Draw / Tie Odds (or locked if 2-runner) */}
                <View style={styles.oddsPairGroup}>
                  {drawBack ? (
                    <>
                      <TouchableOpacity
                        style={[styles.teamOddBox, styles.backBox]}
                        onPress={() => {
                          if (rDraw && moMarket) {
                            setQuickStakeTarget({
                              event: evt,
                              market: moMarket,
                              runner: rDraw,
                              betType: 'BACK',
                              price: drawBack,
                              marketCategory: 'MATCH_ODDS',
                            });
                          }
                        }}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.oddPriceText}>{drawBack.toFixed(2)}</Text>
                        <Text style={styles.oddVolText}>{fmtVol(rDraw?.back?.[0]?.size)}</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.teamOddBox, styles.layBox]}
                        onPress={() => {
                          if (rDraw && moMarket) {
                            setQuickStakeTarget({
                              event: evt,
                              market: moMarket,
                              runner: rDraw,
                              betType: 'LAY',
                              price: drawLay || +(drawBack + 0.04).toFixed(2),
                              marketCategory: 'MATCH_ODDS',
                            });
                          }
                        }}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.oddPriceText}>{(drawLay || drawBack + 0.04).toFixed(2)}</Text>
                        <Text style={styles.oddVolText}>{fmtVol(rDraw?.lay?.[0]?.size)}</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <View style={styles.lockedOddsPair}>
                      <Ionicons name="lock-closed" size={13} color="#5e4e42" />
                      <Text style={styles.lockedText}>-</Text>
                    </View>
                  )}
                </View>

                {/* 3. Runner 2 Team Odds */}
                <View style={styles.oddsPairGroup}>
                  <TouchableOpacity
                    style={[styles.teamOddBox, styles.backBox, !r2Back && { opacity: 0.45 }]}
                    disabled={!r2Back}
                    onPress={() => {
                      if (r2 && moMarket && r2Back) {
                        setQuickStakeTarget({
                          event: evt,
                          market: moMarket,
                          runner: r2,
                          betType: 'BACK',
                          price: r2Back,
                          marketCategory: 'MATCH_ODDS',
                        });
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddPriceText}>{r2Back ? r2Back.toFixed(2) : '-'}</Text>
                    <Text style={styles.oddVolText}>{fmtVol(r2?.back?.[0]?.size)}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.teamOddBox, styles.layBox, !r2Lay && { opacity: 0.45 }]}
                    disabled={!r2Lay}
                    onPress={() => {
                      if (r2 && moMarket && r2Lay) {
                        setQuickStakeTarget({
                          event: evt,
                          market: moMarket,
                          runner: r2,
                          betType: 'LAY',
                          price: r2Lay,
                          marketCategory: 'MATCH_ODDS',
                        });
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddPriceText}>{r2Lay ? r2Lay.toFixed(2) : '-'}</Text>
                    <Text style={styles.oddVolText}>{fmtVol(r2?.lay?.[0]?.size)}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* View Sub-Markets Bottom Bar */}
              <TouchableOpacity
                style={styles.openSubMarketsBar}
                onPress={() => handleOpenSubMarkets(evt.eventId)}
                activeOpacity={0.7}
              >
                <Text style={styles.openSubMarketsText}>
                  {isCricket ? '🏏 View Match Odds & Runs Session Fancy' : isFootball ? '⚽ View Match Odds, Over/Under Goals & BTTS' : '🎾 View All Match Odds & Sub-Markets'}
                </Text>
                <Ionicons name="chevron-forward" size={13} color={Colors.primary} />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>

      {/* Quick-Stake Modal Sheet */}
      <QuickStakeModal
        visible={!!quickStakeTarget}
        target={quickStakeTarget}
        onClose={() => setQuickStakeTarget(null)}
        onViewBots={() => onNavigateTab && onNavigateTab('autostake')}
        onViewPositions={() => onNavigateTab && onNavigateTab('autocashout')}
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
    padding: 12,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    backgroundColor: Colors.surface,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: Colors.text,
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  liveCounterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  idleCounterBadge: {
    backgroundColor: 'rgba(156, 163, 175, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(156, 163, 175, 0.3)',
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.profit,
  },
  liveCounterText: {
    color: Colors.profit,
    fontSize: 8,
    fontWeight: '900',
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 9,
    marginTop: 2,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  refreshBtnDisabled: {
    opacity: 0.6,
  },
  refreshBtnText: {
    color: Colors.primary,
    fontSize: 9.5,
    fontWeight: '800',
  },
  filtersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  filterChip: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  filterChipActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  filterChipText: {
    color: Colors.textSecondary,
    fontSize: 9.5,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: Colors.primary,
  },
  columnHeaderStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#16100b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#2b1f16',
  },
  colHeaderMatch: {
    color: '#8a7d72',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  colOddsHeaderGroup: {
    flexDirection: 'row',
    gap: 58,
    marginRight: 22,
  },
  colHeaderOdd: {
    color: '#d4c4b5',
    fontSize: 10,
    fontWeight: '900',
  },
  teamMatchCard: {
    backgroundColor: '#1b130e',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#302219',
    marginBottom: 10,
    overflow: 'hidden',
  },
  matchCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
  },
  matchCardInfo: {
    flex: 1,
    marginRight: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  inPlayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 3,
    gap: 3,
  },
  inPlayText: {
    color: Colors.profit,
    fontSize: 7.5,
    fontWeight: '900',
  },
  competitionText: {
    color: '#8a796b',
    fontSize: 9,
    fontWeight: '600',
    flex: 1,
  },
  sportTagCricket: {
    paddingHorizontal: 4,
  },
  sportTagFootball: {
    paddingHorizontal: 4,
  },
  sportTagText: {
    fontSize: 9,
  },
  matchCardTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  subMarketCounterPill: {
    backgroundColor: '#261910',
    borderWidth: 1,
    borderColor: '#422c1d',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
  },
  subMarketCounterText: {
    color: '#f59e0b',
    fontSize: 9,
    fontWeight: '800',
  },
  teamOddsStrip: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#140d09',
  },
  oddsPairGroup: {
    flexDirection: 'row',
    gap: 2,
  },
  teamOddBox: {
    width: 38,
    height: 34,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBox: {
    backgroundColor: '#72bbef',
  },
  layBox: {
    backgroundColor: '#faa9ba',
  },
  oddPriceText: {
    color: '#000000',
    fontSize: 10.5,
    fontWeight: '900',
  },
  oddVolText: {
    color: '#1e293b',
    fontSize: 7,
    fontWeight: '700',
  },
  lockedOddsPair: {
    width: 78,
    height: 34,
    backgroundColor: '#1b130e',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#2b1f16',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  lockedText: {
    color: '#5e4e42',
    fontSize: 10,
    fontWeight: '700',
  },
  openSubMarketsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#201610',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#2d1f16',
  },
  openSubMarketsText: {
    color: Colors.primary,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  // ==========================================
  // DETAIL VIEW (SUB-MARKETS NEXT PAGE) STYLES
  // ==========================================
  detailContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  subMarketsNavBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#16100b',
    borderBottomWidth: 1,
    borderBottomColor: '#2b1f16',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  backBtnText: {
    color: '#000000',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  subRefreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1b130e',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#38281d',
  },
  subRefreshBtnText: {
    color: Colors.primary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  subMarketLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
  },
  subMarketLiveText: {
    color: Colors.profit,
    fontSize: 9,
    fontWeight: '900',
  },
  subMarketsScroll: {
    flex: 1,
  },
  subMarketsContent: {
    padding: 12,
    paddingBottom: 40,
  },
  eventScorecard: {
    backgroundColor: '#1b130e',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#38281d',
    padding: 14,
    marginBottom: 12,
  },
  scorecardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  scorecardCompetition: {
    color: '#8a7d72',
    fontSize: 10,
    fontWeight: '700',
    flex: 1,
  },
  sportBadgeSmall: {
    backgroundColor: '#261910',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sportBadgeSmallText: {
    color: '#f59e0b',
    fontSize: 8.5,
    fontWeight: '800',
  },
  scorecardTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 8,
  },
  scorecardMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#2b1f16',
    paddingTop: 8,
  },
  activeMarketsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  activeMarketsPillText: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '800',
  },
  scorecardTimeText: {
    color: '#6b5c50',
    fontSize: 9,
    fontWeight: '600',
  },
  subMarketTabsScroll: {
    marginBottom: 12,
  },
  subMarketTabsContent: {
    gap: 6,
  },
  subTabPill: {
    backgroundColor: '#1b130e',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#302219',
  },
  subTabPillActive: {
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
    borderColor: Colors.primary,
  },
  subTabText: {
    color: '#8a7d72',
    fontSize: 9.5,
    fontWeight: '700',
  },
  subTabTextActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
  subMarketCard: {
    backgroundColor: '#1b130e',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#302219',
    padding: 12,
    marginBottom: 12,
  },
  subMarketCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  marketNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    flex: 1,
  },
  subMarketTitle: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  marketTypeTag: {
    color: Colors.textMuted,
    fontSize: 8,
    fontWeight: '800',
    backgroundColor: Colors.surfaceBorder,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  marketTypeTagRuns: {
    backgroundColor: 'rgba(241, 196, 15, 0.2)',
    color: Colors.accent,
  },
  marketTypeTagGoals: {
    backgroundColor: 'rgba(0, 229, 255, 0.2)',
    color: Colors.primary,
  },
  marketTypeTagBm: {
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    color: '#f59e0b',
  },
  subMarketHint: {
    color: Colors.primary,
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  liveMarketCashoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveCashoutProfit: {
    backgroundColor: Colors.profit,
  },
  liveCashoutLoss: {
    backgroundColor: '#dc2626',
  },
  liveCashoutText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  emptyTitle: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 12,
  },
  emptySub: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  emptyLoadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 16,
  },
  emptyLoadBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '800',
  },
});

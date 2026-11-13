import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Dimensions,
  Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ActivePositionCard } from '../components/ActivePositionCard';
import { EditCashoutModal } from '../components/EditCashoutModal';
import { botEngine } from '../services/botEngine';
import { ActivePosition, AutoStakeRule, ExecutionLog, EventData, BetType, MarketCategory } from '../types';

interface DashboardProps {
  onNavigateTab: (tab: string) => void;
  positions: ActivePosition[];
  rules: AutoStakeRule[];
  logs?: ExecutionLog[];
  events?: EventData[];
  onSelectOddsPrefill?: (data: {
    eventId: string;
    marketId: string;
    runnerId: string;
    betType: BetType;
    odds: number;
    marketCategory?: MarketCategory;
    targetRuns?: number;
    runsCondition?: '<=' | '>=' | '==';
  }) => void;
}

export const DashboardScreen: React.FC<DashboardProps> = ({
  onNavigateTab,
  positions,
  rules,
  events = [],
  onSelectOddsPrefill,
}) => {
  const [activeSportFilter, setActiveSportFilter] = useState<'CRICKET' | 'FOOTBALL' | 'TENNIS'>('CRICKET');
  const [selectedCashoutPos, setSelectedCashoutPos] = useState<ActivePosition | null>(null);

  // Fallback events if exchange is still loading
  const liveEvents = events.length > 0 ? events : botEngine.getEvents();
  const activeBotsCount = rules.filter((r) => r.enabled && r.status === 'WATCHING').length;

  const handleOddsClick = (
    event: EventData, 
    runnerIndex: number, 
    type: 'BACK' | 'LAY', 
    price: number
  ) => {
    const market = (event.markets || [])[0];
    const runner = market?.runners[runnerIndex];
    if (!runner || !market) return;

    if (onSelectOddsPrefill) {
      onSelectOddsPrefill({
        eventId: event.eventId,
        marketId: market.marketId,
        runnerId: runner.runnerId,
        betType: type,
        odds: price,
        marketCategory: market.category || 'MATCH_ODDS',
      });
    } else {
      onNavigateTab('autostake');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* 1. Hero Promotional Banner Carousel (MacBook365 Style) */}
      <View style={styles.heroBannerContainer}>
        <View style={styles.heroBanner}>
          <View style={styles.heroBackground}>
            <View style={styles.heroOverlayRed} />
            <View style={styles.stadiumLights} />
          </View>

          <View style={styles.heroContent}>
            {/* Top tournament pill */}
            <View style={styles.heroBadgeRow}>
              <View style={styles.kangarooBadge}>
                <Ionicons name="trophy" size={12} color="#ffcc00" />
                <Text style={styles.kangarooText}>CRICKET SPECIAL</Text>
              </View>
              <View style={styles.heroDatesBadge}>
                <Text style={styles.heroDatesText}>OCT 9 - OCT 31</Text>
              </View>
            </View>

            {/* Main title typography */}
            <Text style={styles.heroMainTitle}>AUSTRALIA</Text>
            <Text style={styles.heroTourText}>TOUR OF</Text>
            <Text style={styles.heroSubTitle}>SOUTH AFRICA</Text>
            <Text style={styles.heroYearText}>2026</Text>

            <View style={styles.heroFooter}>
              <View style={styles.testsBadge}>
                <Text style={styles.testsText}>3 TESTS • LIVE IN-PLAY</Text>
              </View>
              <TouchableOpacity 
                style={styles.heroBetBtn}
                onPress={() => onNavigateTab('markets')}
              >
                <Text style={styles.heroBetBtnText}>TRADE NOW</Text>
                <Ionicons name="arrow-forward" size={11} color="#000" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {/* 2. SPORTS Category Section */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleItalic}>SPORTS</Text>
          <View style={styles.glowingLine} />
        </View>

        <View style={styles.sportsGrid}>
          {/* Cricket Card */}
          <TouchableOpacity 
            style={[styles.sportCard, activeSportFilter === 'CRICKET' && styles.sportCardActive]}
            onPress={() => setActiveSportFilter('CRICKET')}
            activeOpacity={0.8}
          >
            <View style={styles.sportIconCircle}>
              <Text style={{ fontSize: 24 }}>🏏</Text>
            </View>
            <Text style={styles.sportCardTitle}>CRICKET</Text>
          </TouchableOpacity>

          {/* Football Card */}
          <TouchableOpacity 
            style={[styles.sportCard, activeSportFilter === 'FOOTBALL' && styles.sportCardActive]}
            onPress={() => setActiveSportFilter('FOOTBALL')}
            activeOpacity={0.8}
          >
            <View style={[styles.sportIconCircle, { backgroundColor: '#1e3048' }]}>
              <Text style={{ fontSize: 24 }}>⚽</Text>
            </View>
            <Text style={styles.sportCardTitle}>FOOTBALL</Text>
          </TouchableOpacity>

          {/* Tennis Card */}
          <TouchableOpacity 
            style={[styles.sportCard, activeSportFilter === 'TENNIS' && styles.sportCardActive]}
            onPress={() => setActiveSportFilter('TENNIS')}
            activeOpacity={0.8}
          >
            <View style={[styles.sportIconCircle, { backgroundColor: '#2d3319' }]}>
              <Text style={{ fontSize: 24 }}>🎾</Text>
            </View>
            <Text style={styles.sportCardTitle}>TENNIS</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 3. TOP MATCHES Section (Horizontal Carousel matching screenshot) */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleItalic}>TOP MATCHES</Text>
          <View style={styles.glowingLine} />
          <TouchableOpacity 
            style={styles.viewAllBtn} 
            onPress={() => onNavigateTab('markets')}
          >
            <Text style={styles.viewAllText}>View All</Text>
            <Ionicons name="chevron-forward" size={13} color="#ea580c" />
          </TouchableOpacity>
        </View>

        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={styles.matchesCarousel}
        >
          {liveEvents.slice(0, 5).map((evt, idx) => {
            const market = (evt.markets || [])[0];
            const r1 = market?.runners[0];
            const r2 = market?.runners[1];
            const r3 = market?.runners[2]; // Optional draw/tie

            const r1Back = r1?.back[0]?.price ?? 2.10;
            const r1Lay = r1?.lay[0]?.price ?? 2.18;
            const r2Back = r2?.back[0]?.price ?? 1.85;
            const r2Lay = r2?.lay[0]?.price ?? 1.92;

            return (
              <View key={evt.eventId || idx} style={styles.matchCard}>
                {/* Top Badge & Tags */}
                <View style={styles.matchTopRow}>
                  <View style={styles.matchSportTag}>
                    <Text style={styles.sportEmoji}>🏏</Text>
                    <Text style={styles.matchSportText}>CRICKET</Text>
                  </View>
                  <View style={styles.marketBadgesRow}>
                    <View style={styles.badgeLetter}><Text style={styles.badgeLetterText}>P</Text></View>
                    <View style={styles.badgeLetter}><Text style={styles.badgeLetterText}>MO</Text></View>
                    <View style={styles.badgeLetter}><Text style={styles.badgeLetterText}>BM</Text></View>
                    <View style={styles.badgeLetter}><Text style={styles.badgeLetterText}>F</Text></View>
                  </View>
                </View>

                {/* Tournament & Teams */}
                <Text style={styles.competitionText} numberOfLines={1}>
                  {evt.competitionName || 'One Day Internationals'}
                </Text>
                
                <View style={styles.eventNameRow}>
                  <Text style={styles.eventNameText} numberOfLines={1}>
                    {evt.eventName || 'Pakistan V Sri Lanka'}
                  </Text>
                  {evt.inPlay && (
                    <View style={styles.livePill}>
                      <View style={styles.livePulseDot} />
                      <Text style={styles.livePillText}>LIVE</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.matchTimeText}>
                  {evt.inPlay ? 'In-Play Active' : 'Today 01:30 PM'}
                </Text>

                {/* MacBook365 Exchange Odds Boxes Strip */}
                <View style={styles.oddsBoxesStrip}>
                  {/* Runner 1 Back */}
                  <TouchableOpacity 
                    style={[styles.oddsBox, styles.backBox]}
                    onPress={() => handleOddsClick(evt, 0, 'BACK', r1Back)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddsPriceText}>{r1Back.toFixed(2)}</Text>
                    <Text style={styles.oddsVolumeText}>3K</Text>
                  </TouchableOpacity>

                  {/* Runner 1 Lay */}
                  <TouchableOpacity 
                    style={[styles.oddsBox, styles.layBox]}
                    onPress={() => handleOddsClick(evt, 0, 'LAY', r1Lay)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddsPriceText}>{r1Lay.toFixed(2)}</Text>
                    <Text style={styles.oddsVolumeText}>8K</Text>
                  </TouchableOpacity>

                  {/* Draw / Middle Box (or locked box if 2 runners) */}
                  {r3 ? (
                    <TouchableOpacity 
                      style={[styles.oddsBox, styles.backBox]}
                      onPress={() => handleOddsClick(evt, 2, 'BACK', r3.back[0]?.price ?? 3.5)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.oddsPriceText}>{(r3.back[0]?.price ?? 3.5).toFixed(2)}</Text>
                      <Text style={styles.oddsVolumeText}>1K</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={[styles.oddsBox, styles.lockedBox]}>
                      <Ionicons name="lock-closed" size={13} color="#705e52" />
                    </View>
                  )}

                  {/* Runner 2 Back */}
                  <TouchableOpacity 
                    style={[styles.oddsBox, styles.backBox]}
                    onPress={() => handleOddsClick(evt, 1, 'BACK', r2Back)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddsPriceText}>{r2Back.toFixed(2)}</Text>
                    <Text style={styles.oddsVolumeText}>192K</Text>
                  </TouchableOpacity>

                  {/* Runner 2 Lay */}
                  <TouchableOpacity 
                    style={[styles.oddsBox, styles.layBox]}
                    onPress={() => handleOddsClick(evt, 1, 'LAY', r2Lay)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.oddsPriceText}>{r2Lay.toFixed(2)}</Text>
                    <Text style={styles.oddsVolumeText}>45K</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* 4. NEW LAUNCH / CASINO MINI-GAMES Section (from screenshot) */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleItalic}>NEW LAUNCH</Text>
          <View style={styles.glowingLine} />
          <View style={styles.carouselArrows}>
            <TouchableOpacity style={styles.arrowBtn}>
              <Ionicons name="chevron-back" size={14} color="#8a796b" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.arrowBtn}>
              <Ionicons name="chevron-forward" size={14} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.launchCardsRow}>
          {/* WhatsApp Support Card */}
          <TouchableOpacity 
            style={[styles.launchCard, styles.whatsappCard]}
            onPress={() => Linking.openURL('https://wa.me/').catch(() => {})}
          >
            <Ionicons name="logo-whatsapp" size={32} color="#25D366" />
            <Text style={styles.launchCardTitle}>24/7 SUPPORT</Text>
          </TouchableOpacity>

          {/* Dragon Tower Game Card */}
          <TouchableOpacity 
            style={[styles.launchCard, styles.gameCard]}
            onPress={() => onNavigateTab('markets')}
          >
            <Ionicons name="flame" size={28} color="#f59e0b" />
            <Text style={styles.launchCardTitle}>DRAGON TOWER</Text>
            <Text style={styles.gameCardSub}>Instant Multiplier</Text>
          </TouchableOpacity>

          {/* Roulette / Wheel Card */}
          <TouchableOpacity 
            style={[styles.launchCard, styles.gameCard]}
            onPress={() => onNavigateTab('markets')}
          >
            <Ionicons name="disc" size={28} color="#ef4444" />
            <Text style={styles.launchCardTitle}>ROULETTE</Text>
            <Text style={styles.gameCardSub}>Live Casino</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* 5. In-Play Auto-Trading Positions & Cashout Summary */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleItalic}>BOT POSITIONS & CASHOUT</Text>
          <View style={styles.glowingLine} />
          <TouchableOpacity onPress={() => onNavigateTab('cashout')}>
            <Text style={styles.viewAllText}>{positions.length} In-Play</Text>
          </TouchableOpacity>
        </View>

        {positions.length > 0 ? (
          <View style={styles.positionsWrapper}>
            {positions.map((pos) => (
              <ActivePositionCard
                key={pos.id}
                position={pos}
                onCashout={(posId) => botEngine.executeManualCashout(posId)}
                onEditCashout={(p) => setSelectedCashoutPos(p)}
                onRemove={(posId) => botEngine.removePosition(posId)}
              />
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="shield-checkmark-outline" size={26} color="#8a796b" />
            <Text style={styles.emptyTitle}>Zero Exposure / Safe</Text>
            <Text style={styles.emptySub}>
              {activeBotsCount > 0 
                ? `${activeBotsCount} auto-stake bot(s) actively monitoring match odds.` 
                : 'Click any Back or Lay box above to configure automated staking.'}
            </Text>
            <TouchableOpacity 
              style={styles.deployBotBtn}
              onPress={() => onNavigateTab('autostake')}
            >
              <Ionicons name="flash" size={13} color="#000" />
              <Text style={styles.deployBotBtnText}>DEPLOY NEW AUTO-STAKE RULE</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Edit Auto-Cashout Modal */}
      <EditCashoutModal
        visible={!!selectedCashoutPos}
        position={selectedCashoutPos}
        onClose={() => setSelectedCashoutPos(null)}
        onSave={(positionId, config) => botEngine.updatePositionAutoCashout(positionId, config)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#120d09',
  },
  content: {
    paddingBottom: 30,
  },

  // 1. Hero Promotional Banner Styles
  heroBannerContainer: {
    paddingHorizontal: 10,
    paddingTop: 8,
    marginBottom: 12,
  },
  heroBanner: {
    height: 155,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#450a0a',
    borderWidth: 1,
    borderColor: '#7f1d1d',
  },
  heroBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#500707',
  },
  heroOverlayRed: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(220, 38, 38, 0.45)',
  },
  stadiumLights: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
  },
  heroContent: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  heroBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kangarooBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ffcc00',
  },
  kangarooText: {
    color: '#ffcc00',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroDatesBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  heroDatesText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroMainTitle: {
    color: '#ffdd00',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  heroTourText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: -2,
  },
  heroSubTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroYearText: {
    position: 'absolute',
    right: 14,
    top: 50,
    color: 'rgba(255, 255, 255, 0.15)',
    fontSize: 44,
    fontWeight: '900',
  },
  heroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  testsBadge: {
    backgroundColor: '#b91c1c',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 4,
  },
  testsText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroBetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffcc00',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 4,
  },
  heroBetBtnText: {
    color: '#000000',
    fontSize: 10,
    fontWeight: '900',
  },

  // 2. Sections & Headers
  sectionContainer: {
    marginBottom: 14,
    paddingHorizontal: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  sectionTitleItalic: {
    color: '#f97316',
    fontSize: 14,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.8,
  },
  glowingLine: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#7c2d12',
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllText: {
    color: '#ea580c',
    fontSize: 11,
    fontWeight: '800',
  },

  // Sports Grid
  sportsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  sportCard: {
    flex: 1,
    backgroundColor: '#221913',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#38281d',
  },
  sportCardActive: {
    borderColor: '#ea580c',
    backgroundColor: '#2b1e16',
  },
  sportIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#3d1a10',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sportCardTitle: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },

  // 3. Matches Carousel
  matchesCarousel: {
    gap: 10,
    paddingRight: 10,
  },
  matchCard: {
    width: Dimensions.get('window').width * 0.78,
    backgroundColor: '#221913',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#38281d',
  },
  matchTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  matchSportTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sportEmoji: {
    fontSize: 14,
  },
  matchSportText: {
    color: '#c4b5a7',
    fontSize: 10,
    fontWeight: '800',
  },
  marketBadgesRow: {
    flexDirection: 'row',
    gap: 3,
  },
  badgeLetter: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: '#38281d',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeLetterText: {
    color: '#c4b5a7',
    fontSize: 8.5,
    fontWeight: '800',
  },
  competitionText: {
    color: '#9e9185',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 2,
  },
  eventNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  eventNameText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    flex: 1,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(220, 38, 38, 0.2)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#dc2626',
  },
  livePulseDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#dc2626',
  },
  livePillText: {
    color: '#dc2626',
    fontSize: 8.5,
    fontWeight: '900',
  },
  matchTimeText: {
    color: '#8a7d72',
    fontSize: 9.5,
    fontWeight: '600',
    marginBottom: 8,
  },

  // Exchange Odds Strip
  oddsBoxesStrip: {
    flexDirection: 'row',
    gap: 4,
    height: 38,
  },
  oddsBox: {
    flex: 1,
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBox: {
    backgroundColor: '#70b5e8',
  },
  layBox: {
    backgroundColor: '#f4a7b9',
  },
  lockedBox: {
    backgroundColor: '#2c211a',
    borderWidth: 1,
    borderColor: '#3a2b22',
  },
  oddsPriceText: {
    color: '#0f172a',
    fontSize: 11,
    fontWeight: '900',
  },
  oddsVolumeText: {
    color: '#334155',
    fontSize: 8,
    fontWeight: '700',
  },

  // 4. Launch & Mini Games
  carouselArrows: {
    flexDirection: 'row',
    gap: 4,
  },
  arrowBtn: {
    width: 22,
    height: 22,
    borderRadius: 4,
    backgroundColor: '#261b14',
    justifyContent: 'center',
    alignItems: 'center',
  },
  launchCardsRow: {
    gap: 8,
  },
  launchCard: {
    width: 110,
    height: 80,
    borderRadius: 8,
    backgroundColor: '#221913',
    borderWidth: 1,
    borderColor: '#38281d',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
  },
  whatsappCard: {
    backgroundColor: '#1b2a1e',
    borderColor: '#25D366',
  },
  gameCard: {
    backgroundColor: '#241b15',
  },
  launchCardTitle: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
    marginTop: 5,
    textAlign: 'center',
  },
  gameCardSub: {
    color: '#9e9185',
    fontSize: 8,
    fontWeight: '600',
  },

  // 5. Positions & Bot
  positionsWrapper: {
    gap: 8,
  },
  emptyCard: {
    backgroundColor: '#221913',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38281d',
    padding: 16,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },
  emptySub: {
    color: '#9e9185',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 3,
    marginBottom: 10,
    lineHeight: 14,
  },
  deployBotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 5,
    gap: 5,
  },
  deployBotBtnText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '900',
  },
});

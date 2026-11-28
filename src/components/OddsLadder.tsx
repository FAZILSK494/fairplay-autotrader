import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors } from '../theme/colors';
import { Market, Runner, BetType, MarketCategory } from '../types';

interface OddsLadderProps {
  market: Market;
  onSelectOdds: (
    runner: Runner, 
    betType: BetType, 
    price: number,
    meta?: {
      marketCategory?: MarketCategory;
      runsLine?: number;
      fancySide?: 'YES' | 'NO';
      goalsLine?: string;
    }
  ) => void;
}

export const OddsLadder: React.FC<OddsLadderProps> = ({
  market,
  onSelectOdds,
}) => {
  // 1. CRICKET RUNS / FANCY MARKET RENDERER
  if (market.category === 'CRICKET_RUNS') {
    const runsLine = typeof market.runsLine === 'number' && !isNaN(market.runsLine) ? market.runsLine : null;
    const noRunner = market.runners.find((r) => r.fancySide === 'NO') || market.runners[0];
    const yesRunner = market.runners.find((r) => r.fancySide === 'YES') || market.runners[1] || market.runners[0];
    const noRuns = typeof noRunner?.runsLine === 'number' && !isNaN(noRunner.runsLine) ? noRunner.runsLine : runsLine;
    const yesRuns = typeof yesRunner?.runsLine === 'number' && !isNaN(yesRunner.runsLine) ? yesRunner.runsLine : runsLine;
    const noRate = noRunner?.rate || 100;
    const yesRate = yesRunner?.rate || 100;
    const lineDisplay =
      noRuns === null && yesRuns === null
        ? 'SUSP'
        : noRuns === yesRuns
        ? String(yesRuns ?? noRuns)
        : `${noRuns ?? '--'} / ${yesRuns ?? '--'}`;

    return (
      <View style={[styles.container, styles.fancyContainer]}>
        {/* Fancy Session Header */}
        <View style={styles.fancyHeader}>
          <View style={styles.fancyHeaderLeft}>
            <Text style={styles.fancyBadge}>CRICKET RUNS</Text>
            <Text style={styles.fancyMarketTitle}>{market.marketName}</Text>
          </View>
          <View style={styles.runsLineBadge}>
            <Text style={styles.runsLineLabel}>RUNS LINE</Text>
            <Text style={styles.runsLineValue}>{lineDisplay}</Text>
          </View>
        </View>

        {/* Fancy YES / NO Buttons Row */}
        <View style={styles.fancyButtonsRow}>
          {/* NO (Under / Lay) Button */}
          <TouchableOpacity
            style={[styles.fancyBtn, styles.fancyNoBtn, noRuns === null && { opacity: 0.45 }]}
            disabled={noRuns === null}
            onPress={() => {
              if (noRunner && noRuns !== null) {
                onSelectOdds(noRunner, 'LAY', noRate, {
                  marketCategory: 'CRICKET_RUNS',
                  runsLine: noRuns,
                  fancySide: 'NO',
                });
              }
            }}
          >
            <View style={styles.fancyBtnTop}>
              <Text style={styles.fancyBtnSideNo}>NO (UNDER)</Text>
              <Text style={styles.fancyBtnRuns}>{noRuns !== null ? noRuns : '--'}</Text>
            </View>
            <Text style={styles.fancyBtnRate}>
              {noRuns !== null ? `Rate: ${noRate} • Tap to auto-stake` : 'Market Suspended'}
            </Text>
          </TouchableOpacity>

          {/* YES (Over / Back) Button */}
          <TouchableOpacity
            style={[styles.fancyBtn, styles.fancyYesBtn, yesRuns === null && { opacity: 0.45 }]}
            disabled={yesRuns === null}
            onPress={() => {
              if (yesRunner && yesRuns !== null) {
                onSelectOdds(yesRunner, 'BACK', yesRate, {
                  marketCategory: 'CRICKET_RUNS',
                  runsLine: yesRuns,
                  fancySide: 'YES',
                });
              }
            }}
          >
            <View style={styles.fancyBtnTop}>
              <Text style={styles.fancyBtnSideYes}>YES (OVER)</Text>
              <Text style={styles.fancyBtnRuns}>{yesRuns !== null ? yesRuns : '--'}</Text>
            </View>
            <Text style={styles.fancyBtnRate}>
              {yesRuns !== null ? `Rate: ${yesRate} • Tap to auto-stake` : 'Market Suspended'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // 2. FOOTBALL GOALS, BOOKMAKER OR MATCH ODDS LADDER RENDERER
  const isGoalsMarket = market.category === 'FOOTBALL_GOALS';
  const isBookmaker = market.category === 'BOOKMAKER' || market.marketType === 'BM';

  return (
    <View style={[styles.container, isGoalsMarket && styles.goalsContainer, isBookmaker && styles.bmContainer]}>
      {/* Table Header */}
      <View style={styles.tableHeader}>
        <Text style={styles.runnerHeader}>
          {isGoalsMarket 
            ? `⚽ GOALS OPTION (${market.marketName})` 
            : isBookmaker 
              ? `⚡ BOOKMAKER (1s FAST RATE)` 
              : 'RUNNER / SELECTION'}
        </Text>
        <View style={styles.oddsHeaderContainer}>
          <View style={[styles.headerCell, styles.backHeader]}>
            <Text style={styles.headerCellText}>BACK</Text>
          </View>
          <View style={[styles.headerCell, styles.layHeader]}>
            <Text style={styles.headerCellText}>LAY</Text>
          </View>
        </View>
      </View>

      {/* Runner Rows */}
      {market.runners.map((runner) => {
        const bestBack = runner.back[0] || { price: null, size: null };
        const bestLay = runner.lay[0] || { price: null, size: null };

        return (
          <View key={runner.runnerId} style={styles.runnerRow}>
            <View style={styles.runnerNameCol}>
              <Text style={styles.runnerName} numberOfLines={1}>
                {runner.runnerName}
              </Text>
            </View>

            <View style={styles.oddsBoxesRow}>
              {/* Back Cell */}
              <TouchableOpacity
                style={[styles.oddBox, styles.backBox]}
                onPress={() => {
                  if (bestBack.price) {
                    onSelectOdds(runner, 'BACK', bestBack.price, {
                      marketCategory: isGoalsMarket ? 'FOOTBALL_GOALS' : isBookmaker ? 'BOOKMAKER' : 'MATCH_ODDS',
                      goalsLine: isGoalsMarket ? runner.runnerName : undefined,
                    });
                  }
                }}
                disabled={!bestBack.price}
              >
                <Text style={styles.oddPrice}>
                  {bestBack.price ? bestBack.price.toFixed(2) : '-'}
                </Text>
                {isBookmaker && bestBack.price ? (
                  <Text style={styles.oddSize}>
                    Rate: {runner.rate ? runner.rate : Math.round((bestBack.price - 1) * 100)}
                  </Text>
                ) : bestBack.size ? (
                  <Text style={styles.oddSize}>
                    ₹{(bestBack.size >= 1000 ? (bestBack.size / 1000).toFixed(0) + 'k' : bestBack.size)}
                  </Text>
                ) : null}
              </TouchableOpacity>

              {/* Lay Cell */}
              <TouchableOpacity
                style={[styles.oddBox, styles.layBox]}
                onPress={() => {
                  if (bestLay.price) {
                    onSelectOdds(runner, 'LAY', bestLay.price, {
                      marketCategory: isGoalsMarket ? 'FOOTBALL_GOALS' : isBookmaker ? 'BOOKMAKER' : 'MATCH_ODDS',
                      goalsLine: isGoalsMarket ? runner.runnerName : undefined,
                    });
                  }
                }}
                disabled={!bestLay.price}
              >
                <Text style={styles.oddPriceLay}>
                  {bestLay.price ? bestLay.price.toFixed(2) : '-'}
                </Text>
                {isBookmaker && bestLay.price ? (
                  <Text style={styles.oddSizeLay}>
                    Rate: {Math.round((bestLay.price - 1) * 100)}
                  </Text>
                ) : bestLay.size ? (
                  <Text style={styles.oddSizeLay}>
                    ₹{(bestLay.size >= 1000 ? (bestLay.size / 1000).toFixed(0) + 'k' : bestLay.size)}
                  </Text>
                ) : null}
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    overflow: 'hidden',
    marginTop: 8,
  },
  goalsContainer: {
    borderColor: 'rgba(0, 229, 255, 0.25)',
  },
  bmContainer: {
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  fancyContainer: {
    borderColor: 'rgba(241, 196, 15, 0.35)',
    backgroundColor: 'rgba(241, 196, 15, 0.03)',
  },
  fancyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(241, 196, 15, 0.1)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(241, 196, 15, 0.2)',
  },
  fancyHeaderLeft: {
    flex: 1,
  },
  fancyBadge: {
    color: Colors.accent,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  fancyMarketTitle: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 1,
  },
  runsLineBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  runsLineLabel: {
    color: Colors.accent,
    fontSize: 7,
    fontWeight: '800',
  },
  runsLineValue: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '900',
  },
  fancyButtonsRow: {
    flexDirection: 'row',
    padding: 8,
    gap: 8,
  },
  fancyBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fancyNoBtn: {
    backgroundColor: 'rgba(232, 67, 147, 0.25)',
    borderWidth: 1,
    borderColor: Colors.lay,
  },
  fancyYesBtn: {
    backgroundColor: 'rgba(41, 128, 185, 0.25)',
    borderWidth: 1,
    borderColor: Colors.back,
  },
  fancyBtnTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fancyBtnSideNo: {
    color: Colors.lay,
    fontSize: 12,
    fontWeight: '900',
  },
  fancyBtnSideYes: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '900',
  },
  fancyBtnRuns: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '900',
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  fancyBtnRate: {
    color: Colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
    marginTop: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: Colors.backgroundElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceBorder,
  },
  runnerHeader: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    flex: 1,
  },
  oddsHeaderContainer: {
    flexDirection: 'row',
    width: 140,
    gap: 4,
  },
  headerCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
    borderRadius: 3,
  },
  backHeader: {
    backgroundColor: '#70b5e8',
  },
  layHeader: {
    backgroundColor: '#f4a7b9',
  },
  headerCellText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#0f172a',
  },
  runnerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2b1f16',
  },
  runnerNameCol: {
    flex: 1,
    paddingRight: 8,
  },
  runnerName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  oddsBoxesRow: {
    flexDirection: 'row',
    width: 140,
    gap: 5,
  },
  oddBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 4,
  },
  backBox: {
    backgroundColor: '#70b5e8',
  },
  layBox: {
    backgroundColor: '#f4a7b9',
  },
  oddPrice: {
    color: '#082542',
    fontSize: 13,
    fontWeight: '900',
  },
  oddSize: {
    color: '#1e3a5f',
    fontSize: 8.5,
    fontWeight: '800',
    marginTop: 1,
  },
  oddPriceLay: {
    color: '#471321',
    fontSize: 13,
    fontWeight: '900',
  },
  oddSizeLay: {
    color: '#5c2434',
    fontSize: 8.5,
    fontWeight: '800',
    marginTop: 1,
  },
});

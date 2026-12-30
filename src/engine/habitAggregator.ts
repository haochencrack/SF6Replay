import { getCharacter } from '../data/characters';
import type {
  CharacterHabitSummary,
  DamageByCategory,
  MatchAnalysis,
  RecurringPattern,
  ReplayRecord,
} from '../types/replay';

function emptyDamage(): DamageByCategory {
  return {
    frameTrap: 0,
    antiAir: 0,
    di: 0,
    shimmy: 0,
    missedPunishOpportunity: 0,
    other: 0,
  };
}

function addDamage(target: DamageByCategory, src: DamageByCategory) {
  target.frameTrap += src.frameTrap;
  target.antiAir += src.antiAir;
  target.di += src.di;
  target.shimmy += src.shimmy;
  target.missedPunishOpportunity += src.missedPunishOpportunity;
  target.other += src.other;
}

function buildPatternTakeaway(
  charNameZh: string,
  pattern: RecurringPattern
): string {
  const dmgText =
    pattern.totalDamage > 0
      ? `累计失血 ${pattern.totalDamage.toLocaleString()}`
      : pattern.totalMissedDamage > 0
      ? `累计白送约 ${pattern.totalMissedDamage.toLocaleString()} 伤害机会`
      : '建议留意打断时机';

  switch (pattern.type) {
    case 'frame_trap_caught':
      return `对${charNameZh}「${pattern.signature}」：${pattern.matchesAffected} 局抢 4F 吃康 ${pattern.occurrences} 次，${dmgText}。`;
    case 'missed_punish':
      return `对${charNameZh}「${pattern.signature}」：漏确反 ${pattern.occurrences} 次，${dmgText}。`;
    case 'suboptimal_punish':
      return `对${charNameZh}「${pattern.signature}」：${pattern.occurrences} 次只打了轻击确反，${dmgText}。`;
    case 'anti_air_miss':
      return `对${charNameZh}「${pattern.signature}」：漏防空 ${pattern.occurrences} 次，${dmgText}。`;
    case 'di_unreacted':
      return `对${charNameZh}版边 DI：未反DI ${pattern.occurrences} 次，${dmgText}。`;
    case 'shimmy_punished':
      return `对${charNameZh}「${pattern.signature}」：${pattern.occurrences} 次拆投空挥吃垫步 PC，${dmgText}。`;
    case 'fake_blockstring_gap':
      return `对${charNameZh}「${pattern.signature}」：${pattern.occurrences} 次放过 ≥4F 伪连，可抢 4F 或抓 PP。`;
  }
}

export interface HabitAggregationResult {
  overall: CharacterHabitSummary;
  byCharacter: CharacterHabitSummary[];
}

function buildSummary(
  opponentCharId: string,
  replays: ReplayRecord[],
  analyses: Map<string, MatchAnalysis>
): CharacterHabitSummary {
  const matches = replays.length;
  let wins = 0;
  let losses = 0;
  let totalEvents = 0;
  let totalDamageTaken = 0;
  let avoidableDamageTaken = 0;
  let frameTrapsCaught = 0;
  let fakeGapsMissed = 0;
  let missedPunishes = 0;
  let suboptimalPunishes = 0;
  let antiAirAttempts = 0;
  let antiAirSuccesses = 0;
  let diUnreacted = 0;
  let shimmyPunished = 0;
  const damageByCategory = emptyDamage();

  const patternMap = new Map<
    string,
    {
      opponentCharId: string;
      type: RecurringPattern['type'];
      signature: string;
      occurrences: number;
      matchIds: Set<string>;
      totalDamage: number;
      totalMissedDamage: number;
      latestPlayedAt: string;
      latestMatchId: string;
      latestEventId: string;
      latestRound: number;
      latestFrame: number;
      latestTimeLabel: string;
    }
  >();

  for (const replay of replays) {
    const a = analyses.get(replay.matchId);
    if (!a) continue;

    if (replay.winnerSide === a.perspectiveSide) wins++;
    else losses++;

    totalEvents += a.events.length;
    totalDamageTaken += a.totalDamageTaken;
    avoidableDamageTaken += a.avoidableDamageTaken;
    frameTrapsCaught += a.stats.frameTrapsCaught;
    fakeGapsMissed += a.stats.fakeGapsMissed;
    missedPunishes += a.stats.missedPunishes;
    suboptimalPunishes += a.stats.suboptimalPunishes;
    antiAirAttempts += a.stats.antiAirAttempts;
    antiAirSuccesses += a.stats.antiAirSuccesses;
    diUnreacted += a.stats.diUnreacted;
    shimmyPunished += a.stats.shimmyPunished;
    addDamage(damageByCategory, a.damageByCategory);

    for (const ev of a.events) {
      const signature = ev.opponentSequence || ev.opponentMove;
      const key = `${a.opponentCharId}::${ev.type}::${signature}`;
      const existing = patternMap.get(key);
      if (!existing) {
        patternMap.set(key, {
          opponentCharId: a.opponentCharId,
          type: ev.type,
          signature,
          occurrences: 1,
          matchIds: new Set([replay.matchId]),
          totalDamage: ev.damageTaken,
          totalMissedDamage: ev.missedDamageEstimate ?? 0,
          latestPlayedAt: replay.playedAt,
          latestMatchId: replay.matchId,
          latestEventId: ev.id,
          latestRound: ev.roundNumber,
          latestFrame: ev.frame,
          latestTimeLabel: ev.timeLabel,
        });
      } else {
        existing.occurrences++;
        existing.matchIds.add(replay.matchId);
        existing.totalDamage += ev.damageTaken;
        existing.totalMissedDamage += ev.missedDamageEstimate ?? 0;
        if (replay.playedAt >= existing.latestPlayedAt) {
          existing.latestPlayedAt = replay.playedAt;
          existing.latestMatchId = replay.matchId;
          existing.latestEventId = ev.id;
          existing.latestRound = ev.roundNumber;
          existing.latestFrame = ev.frame;
          existing.latestTimeLabel = ev.timeLabel;
        }
      }
    }
  }

  const topPatterns: RecurringPattern[] = Array.from(patternMap.entries())
    .map(([patternKey, p]) => {
      const base: RecurringPattern = {
        patternKey,
        opponentCharId: p.opponentCharId,
        type: p.type,
        signature: p.signature,
        occurrences: p.occurrences,
        matchesAffected: p.matchIds.size,
        perMatchRate: matches > 0 ? Number((p.occurrences / matches).toFixed(2)) : 0,
        totalDamage: p.totalDamage,
        totalMissedDamage: p.totalMissedDamage,
        latestMatchId: p.latestMatchId,
        latestEventId: p.latestEventId,
        latestRound: p.latestRound,
        latestFrame: p.latestFrame,
        latestTimeLabel: p.latestTimeLabel,
        takeaway: '',
      };
      base.takeaway = buildPatternTakeaway(getCharacter(p.opponentCharId).nameZh, base);
      return base;
    })
    .sort((a, b) => {
      const scoreA = a.occurrences * 1200 + a.totalDamage + a.totalMissedDamage * 0.5;
      const scoreB = b.occurrences * 1200 + b.totalDamage + b.totalMissedDamage * 0.5;
      return scoreB - scoreA;
    });

  const insights: string[] = [];
  const label = opponentCharId === 'all' ? '全部对局' : `对阵${getCharacter(opponentCharId).nameZh}`;

  if (topPatterns.length > 0) {
    insights.push(topPatterns[0].takeaway);
  }
  if (antiAirAttempts >= 2) {
    const rate = Math.round((antiAirSuccesses / antiAirAttempts) * 100);
    if (rate < 60) {
      insights.push(`${label}防空成功率仅 ${rate}% (${antiAirSuccesses}/${antiAirAttempts})，优先稳住地面升龙/对空注意力。`);
    }
  }
  if (missedPunishes + suboptimalPunishes >= 2) {
    insights.push(`${label}累计出现 ${missedPunishes} 次漏确反、${suboptimalPunishes} 次确反亏伤害，是最直接的提分突破口。`);
  }
  if (frameTrapsCaught >= 2) {
    insights.push(`${label}在帧陷阱里抢招吃康 ${frameTrapsCaught} 次，损失 ${damageByCategory.frameTrap.toLocaleString()} 血量，防御中建议多等 1 段。`);
  }

  return {
    opponentCharId,
    matches,
    wins,
    losses,
    winRate: matches > 0 ? Math.round((wins / matches) * 100) : 0,
    totalEvents,
    totalDamageTaken,
    avoidableDamageTaken,
    avoidableRatio:
      totalDamageTaken > 0
        ? Math.min(100, Math.round((avoidableDamageTaken / totalDamageTaken) * 100))
        : 0,
    frameTrapsCaught,
    fakeGapsMissed,
    missedPunishes,
    suboptimalPunishes,
    antiAirAttempts,
    antiAirSuccesses,
    diUnreacted,
    shimmyPunished,
    damageByCategory,
    topPatterns,
    insights,
  };
}

export function aggregateCharacterHabits(
  replays: ReplayRecord[],
  analyses: Map<string, MatchAnalysis>
): HabitAggregationResult {
  const overall = buildSummary('all', replays, analyses);
  const grouped = new Map<string, ReplayRecord[]>();

  for (const r of replays) {
    const a = analyses.get(r.matchId);
    const oppId = a?.opponentCharId ?? (r.playerSide === 1 ? r.p2.characterId : r.p1.characterId);
    const list = grouped.get(oppId) ?? [];
    list.push(r);
    grouped.set(oppId, list);
  }

  const byCharacter = Array.from(grouped.entries())
    .map(([oppId, list]) => buildSummary(oppId, list, analyses))
    .sort((a, b) => b.matches - a.matches || b.avoidableDamageTaken - a.avoidableDamageTaken);

  return { overall, byCharacter };
}

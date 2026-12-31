import { getCharacter } from '../data/characters';
import { resolveOptimalPunish } from './punishOptimizer';
import type {
  AnalysisEvent,
  DamageByCategory,
  FighterFrameState,
  FrameSnapshot,
  MatchAnalysis,
  MatchStats,
  PunishSituationContext,
  ReplayRecord,
  RoundSummary,
} from '../types/replay';

const FPS = 60;
const MAX_PUNISH_REACH = 2.25; // Prevents spacing traps from triggering missed-punish false positives
const CLOSE_HEAVY_REACH = 1.75;

function getFighter(snap: FrameSnapshot, side: 1 | 2): FighterFrameState {
  return side === 1 ? snap.p1 : snap.p2;
}

function coordScale(snap: FrameSnapshot): number {
  const p1x = Math.abs(snap.p1.x);
  const p2x = Math.abs(snap.p2.x);
  const p1y = Math.abs(snap.p1.y);
  const p2y = Math.abs(snap.p2.y);
  if (p1x > 15 || p2x > 15 || Math.abs(snap.p1.x - snap.p2.x) > 15 || p1y > 10 || p2y > 10) {
    return 0.01;
  }
  return 1;
}

function getDistance(snap: FrameSnapshot): number {
  const scale = coordScale(snap);
  return Number((Math.abs(snap.p1.x - snap.p2.x) * scale).toFixed(2));
}

export function formatTimeLabel(roundNumber: number, frame: number): string {
  const totalSec = Math.floor(frame / FPS);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `R${roundNumber} ${mm}:${ss}`;
}

function trackComboDamage(
  frames: FrameSnapshot[],
  startIdx: number,
  meSide: 1 | 2
): number {
  const hpStart = getFighter(frames[startIdx], meSide).hp;
  let hpMin = hpStart;
  let idleStreak = 0;

  for (let j = startIdx + 1; j < Math.min(frames.length, startIdx + 180); j++) {
    const me = getFighter(frames[j], meSide);
    if (me.hp < hpMin) {
      hpMin = me.hp;
    }
    if (me.state === 'hitstun' || me.state === 'knockdown') {
      idleStreak = 0;
    } else {
      idleStreak++;
      if (idleStreak >= 8) break;
    }
  }
  return Math.max(0, hpStart - hpMin);
}

function recommendPunishText(charId: string, frameAdv: number): string {
  const c = getCharacter(charId);
  if (frameAdv >= 12) return c.punishHeavy;
  if (frameAdv >= 8) return c.punish8F;
  if (frameAdv >= 6) return c.punish6F;
  return c.punish4F;
}

function playerButtonName(punish4F: string): string {
  return punish4F.split(' ')[0] || '4F';
}

function buildPunishContext(
  snap: FrameSnapshot,
  meSide: 1 | 2,
  oppSide: 1 | 2,
  playerCharId: string,
  frameAdv: number,
  distanceMeters: number,
  actualDamage?: number
): PunishSituationContext {
  const me = getFighter(snap, meSide);
  const opp = getFighter(snap, oppSide);
  const scale = coordScale(snap);
  const inCorner = Math.abs(opp.x * scale) >= 5.2;
  let driveBars = 0;
  if (!me.burnout) {
    driveBars = Math.min(6, Math.max(0, Math.floor(me.drive / 10000)));
    if (driveBars === 0 && me.drive > 0) driveBars = 1;
  }
  const superStocks = Math.min(
    3,
    Math.max(0, Math.floor(me.superMeter / 10000))
  ) as 0 | 1 | 2 | 3;
  const isCA = superStocks === 3 && me.hp <= Math.floor(me.maxHp * 0.25);

  return {
    playerCharId,
    frameAdv,
    distanceMeters,
    inCorner,
    driveBars,
    burnout: me.burnout,
    superStocks,
    isCA,
    playerHp: me.hp,
    opponentHp: opp.hp,
    ...(actualDamage !== undefined ? { actualDamage } : {}),
  };
}

export function analyzeReplay(
  replay: ReplayRecord,
  perspectiveSide?: 1 | 2
): MatchAnalysis {
  const meSide: 1 | 2 = perspectiveSide ?? replay.playerSide;
  const oppSide: 1 | 2 = meSide === 1 ? 2 : 1;
  const playerCharId = meSide === 1 ? replay.p1.characterId : replay.p2.characterId;
  const opponentCharId = oppSide === 1 ? replay.p1.characterId : replay.p2.characterId;
  const playerChar = getCharacter(playerCharId);

  const events: AnalysisEvent[] = [];
  const stats: MatchStats = {
    frameTrapsCaught: 0,
    fakeGapsMissed: 0,
    missedPunishes: 0,
    suboptimalPunishes: 0,
    antiAirAttempts: 0,
    antiAirSuccesses: 0,
    diUnreacted: 0,
    shimmyPunished: 0,
  };
  const damageByCategory: DamageByCategory = {
    frameTrap: 0,
    antiAir: 0,
    di: 0,
    shimmy: 0,
    missedPunishOpportunity: 0,
    other: 0,
  };
  const roundSummaries: RoundSummary[] = [];

  let totalDamageTaken = 0;
  let avoidableDamageTaken = 0;

  for (const round of replay.rounds) {
    const frames = round.frames;
    if (!frames.length) {
      roundSummaries.push({
        roundNumber: round.roundNumber,
        winnerSide: round.winnerSide,
        durationSec: 0,
        totalFrames: 0,
        eventCount: 0,
        damageTaken: 0,
        avoidableDamageTaken: 0,
      });
      continue;
    }

    const roundStartHp = getFighter(frames[0], meSide).hp;
    const roundEndHp = getFighter(frames[frames.length - 1], meSide).hp;
    const roundDamageTaken = Math.max(0, roundStartHp - roundEndHp);
    totalDamageTaken += roundDamageTaken;

    let roundEventCount = 0;
    let roundAvoidable = 0;

    // Context trackers inside round
    let lastBlockEndIdx = -999;
    let lastGuardedMove = '';
    let lastOppRecoveryHandledIdx = -999;
    let lastJumpHandledIdx = -999;
    let lastDiHandledIdx = -999;
    let lastThrowWhiffIdx = -999;
    let lastFakeGapIdx = -999;
    let lastTrapIdx = -999;
    let prevMeState: FighterFrameState['state'] = frames[0] ? getFighter(frames[0], meSide).state : 'idle';
    let prevOppState: FighterFrameState['state'] = frames[0] ? getFighter(frames[0], oppSide).state : 'idle';

    // Track continuous airborne window for anti-air stats
    let jumpStartIdx = -1;
    // Track continuous DI startup window
    let diStartIdx = -1;

    for (let i = 0; i < frames.length; i++) {
      const snap = frames[i];
      const me = getFighter(snap, meSide);
      const opp = getFighter(snap, oppSide);
      const prevSnap = i > 0 ? frames[i - 1] : snap;
      const prevMe = getFighter(prevSnap, meSide);
      const distance = getDistance(snap);

      // Update blockstun exit tracker
      if (me.hitResult === 'block' && opp.moveName) {
        lastGuardedMove = opp.moveName;
      }
      if (prevMeState === 'blockstun' && me.state !== 'blockstun') {
        lastBlockEndIdx = i;
      }

      // Track throw whiff
      if (me.state === 'throw' && me.hitResult === 'whiff') {
        lastThrowWhiffIdx = i;
      }

      // Track opponent jump start / successful anti-air
      if (opp.y > 0.3 && jumpStartIdx === -1) {
        jumpStartIdx = i;
      } else if (opp.y <= 0.12 && jumpStartIdx !== -1) {
        jumpStartIdx = -1;
      }
      if (
        opp.y > 0.35 &&
        me.hitResult === 'hit' &&
        (prevMe.state === 'startup' || prevMe.state === 'active') &&
        i - lastJumpHandledIdx > 25
      ) {
        stats.antiAirAttempts++;
        stats.antiAirSuccesses++;
        lastJumpHandledIdx = i;
      }

      // Track opponent DI start
      if (opp.state === 'di' && prevOppState !== 'di') {
        diStartIdx = i;
      } else if (opp.state !== 'di' && opp.state !== 'active') {
        diStartIdx = -1;
      }

      // 1) Frame Trap Caught (true 1-3F gap + player pressed button + counter hit)
      if (
        me.hitResult === 'counter' &&
        lastBlockEndIdx > 0 &&
        i - lastTrapIdx > 24
      ) {
        const gap = i - lastBlockEndIdx;
        if (gap >= 1 && gap <= 5) {
          // Verify player actually pressed a button or entered startup in the gap
          let playerButtonName = me.moveName;
          let pressedInGap = me.pressedButton || me.state === 'startup';
          for (let k = lastBlockEndIdx; k <= i; k++) {
            const mk = getFighter(frames[k], meSide);
            if (mk.pressedButton || mk.state === 'startup') {
              pressedInGap = true;
              if (mk.moveName && mk.moveName !== '受击(被康)') {
                playerButtonName = mk.moveName;
              }
              break;
            }
          }
          if (pressedInGap && gap <= 4) {
            const effectiveGap = Math.min(gap, 3);
            const comboDmg = trackComboDamage(frames, Math.max(0, i - 1), meSide);
            const seq = lastGuardedMove ? `${lastGuardedMove} → ${opp.moveName}` : opp.moveName;
            stats.frameTrapsCaught++;
            damageByCategory.frameTrap += comboDmg;
            avoidableDamageTaken += comboDmg;
            roundAvoidable += comboDmg;
            roundEventCount++;
            lastTrapIdx = i;

            events.push({
              id: `${replay.matchId}-r${round.roundNumber}-f${snap.frame}-ft`,
              roundNumber: round.roundNumber,
              frame: snap.frame,
              timestampSec: Number((snap.frame / FPS).toFixed(2)),
              timeLabel: formatTimeLabel(round.roundNumber, snap.frame),
              type: 'frame_trap_caught',
              severity: 'critical',
              title: `${effectiveGap}F 帧陷阱吃康`,
              summary: `防住「${lastGuardedMove || '前段'}」后强抢「${playerButtonName}」，在 ${effectiveGap}F 空隙被「${opp.moveName}」打康。`,
              opponentMove: opp.moveName,
              opponentSequence: seq,
              playerAction: `抢招 ${playerButtonName} (吃康)`,
              gapFrames: effectiveGap,
              frameAdvAtMoment: me.frameAdv,
              distanceMeters: distance,
              damageTaken: comboDmg,
              deterministicAdvice: `${effectiveGap}F 空隙抢 4F 必吃康。优先蹲防到底拿回合；节奏固定可卡点 PP，对面太贪可低频凹 OD升龙。`,
              counterplayKey: seq,
            });
          }
        }
      }

      // 2) Fake Blockstring Gap (4-14F gap, player passively guarded)
      if (
        me.hitResult === 'block' &&
        lastBlockEndIdx > 0 &&
        i - lastFakeGapIdx > 24
      ) {
        const gap = i - lastBlockEndIdx;
        if (gap >= 4 && gap <= 14 && distance <= 2.2) {
          let pressed = false;
          for (let k = lastBlockEndIdx; k < i; k++) {
            const mk = getFighter(frames[k], meSide);
            if (mk.pressedButton || mk.state === 'startup') {
              pressed = true;
              break;
            }
          }
          if (!pressed && lastGuardedMove) {
            const seq = `${lastGuardedMove} → ${opp.moveName}`;
            const punishContext = buildPunishContext(
              snap,
              meSide,
              oppSide,
              playerCharId,
              gap,
              distance
            );
            stats.fakeGapsMissed++;
            roundEventCount++;
            lastFakeGapIdx = i;

            events.push({
              id: `${replay.matchId}-r${round.roundNumber}-f${snap.frame}-fg`,
              roundNumber: round.roundNumber,
              frame: snap.frame,
              timestampSec: Number((snap.frame / FPS).toFixed(2)),
              timeLabel: formatTimeLabel(round.roundNumber, snap.frame),
              type: 'fake_blockstring_gap',
              severity: 'warning',
              title: `${gap}F 伪连空隙`,
              summary: `「${lastGuardedMove}」接「${opp.moveName}」漏了 ${gap}F 空隙，硬防放过反打点。`,
              opponentMove: opp.moveName,
              opponentSequence: seq,
              playerAction: '硬防未还手',
              gapFrames: gap,
              frameAdvAtMoment: gap,
              distanceMeters: distance,
              damageTaken: 0,
              deterministicAdvice: `≥4F 伪连直接抢 ${playerButtonName(playerChar.punish4F)} 打断，节奏固定可抓 PP 反打。`,
              counterplayKey: seq,
              punishContext,
            });
          }
        }
      }

      // 3) Missed Punish / Suboptimal Punish (only within realistic reach to exclude spacing traps)
      if (
        opp.state === 'recovery' &&
        me.hitResult === 'block' &&
        i - lastOppRecoveryHandledIdx > 30
      ) {
        // Trigger check when block frame reveals minus frames
        lastOppRecoveryHandledIdx = i;
      }
      if (
        i > 0 &&
        getFighter(frames[i - 1], meSide).hitResult === 'block' &&
        getFighter(frames[i - 1], meSide).frameAdv >= 4 &&
        distance <= MAX_PUNISH_REACH
      ) {
        const adv = getFighter(frames[i - 1], meSide).frameAdv;
        const punishMove = opp.moveName;
        // Scan ahead to see if player landed a punish counter
        let foundPc = false;
        let pcFrameIdx = -1;
        let pcPlayerMove = '';
        let pcDamage = 0;

        const searchEnd = Math.min(frames.length - 1, i + Math.max(adv + 10, 26));
        for (let k = i; k <= searchEnd; k++) {
          const mk = getFighter(frames[k], meSide);
          if (mk.hitResult === 'punish_counter') {
            foundPc = true;
            pcFrameIdx = k;
            pcPlayerMove = mk.moveName;
            pcDamage = trackComboDamage(frames, Math.max(0, k - 1), oppSide);
            break;
          }
        }

        if (!foundPc) {
          const punishContext = buildPunishContext(
            frames[i - 1],
            meSide,
            oppSide,
            playerCharId,
            adv,
            distance
          );
          const opt = resolveOptimalPunish(punishContext);
          const missedEst = opt.recommended.effectiveDamage;
          stats.missedPunishes++;
          damageByCategory.missedPunishOpportunity += missedEst;
          roundEventCount++;

          events.push({
            id: `${replay.matchId}-r${round.roundNumber}-f${snap.frame}-mp`,
            roundNumber: round.roundNumber,
            frame: snap.frame,
            timestampSec: Number((snap.frame / FPS).toFixed(2)),
            timeLabel: formatTimeLabel(round.roundNumber, snap.frame),
            type: 'missed_punish',
            severity: 'critical',
            title: `漏确反 (-${adv}F)`,
            summary: `防住「${punishMove}」有 +${adv}F（${distance.toFixed(2)}m），未打确反。`,
            opponentMove: punishMove,
            opponentSequence: punishMove,
            playerAction: '未还手',
            frameAdvAtMoment: adv,
            distanceMeters: distance,
            damageTaken: 0,
            missedDamageEstimate: missedEst,
            deterministicAdvice: `${playerChar.nameZh} +${adv}F 确反路线：${recommendPunishText(playerCharId, adv)}。`,
            counterplayKey: punishMove,
            punishContext,
          });
        } else if (adv >= 8 && pcDamage > 0 && pcDamage < 1100 && distance <= CLOSE_HEAVY_REACH) {
          const punishContext = buildPunishContext(
            frames[i - 1],
            meSide,
            oppSide,
            playerCharId,
            adv,
            distance,
            pcDamage
          );
          const opt = resolveOptimalPunish(punishContext);
          const missedEst = opt.extraDamage;
          stats.suboptimalPunishes++;
          damageByCategory.missedPunishOpportunity += missedEst;
          roundEventCount++;

          events.push({
            id: `${replay.matchId}-r${round.roundNumber}-f${frames[pcFrameIdx].frame}-sp`,
            roundNumber: round.roundNumber,
            frame: frames[pcFrameIdx].frame,
            timestampSec: Number((frames[pcFrameIdx].frame / FPS).toFixed(2)),
            timeLabel: formatTimeLabel(round.roundNumber, frames[pcFrameIdx].frame),
            type: 'suboptimal_punish',
            severity: 'warning',
            title: `确反亏伤 (-${adv}F)`,
            summary: `防住「${punishMove}」只打了「${pcPlayerMove}」(${pcDamage}伤)，亏约 ${missedEst}。`,
            opponentMove: punishMove,
            opponentSequence: punishMove,
            playerAction: `仅打 ${pcPlayerMove}`,
            frameAdvAtMoment: adv,
            distanceMeters: distance,
            damageTaken: 0,
            missedDamageEstimate: missedEst,
            deterministicAdvice: `大破绽 -${adv}F 直接上重攻击 PC 确反：${recommendPunishText(playerCharId, adv)}。`,
            counterplayKey: punishMove,
            punishContext,
          });
        }
      }

      // 4) Anti-Air Miss (airborne jump-in hits grounded player who had >= 14 actionable frames)
      if (
        (me.hitResult === 'hit' || me.hitResult === 'counter') &&
        opp.y * coordScale(snap) > 0.25 &&
        distance <= 2.6 &&
        jumpStartIdx >= 0 &&
        i - jumpStartIdx >= 14 &&
        i - lastJumpHandledIdx > 30
      ) {
        const comboDmg = trackComboDamage(frames, Math.max(0, i - 1), meSide);
        stats.antiAirAttempts++;
        damageByCategory.antiAir += comboDmg;
        avoidableDamageTaken += comboDmg;
        roundAvoidable += comboDmg;
        roundEventCount++;
        lastJumpHandledIdx = i;

        events.push({
          id: `${replay.matchId}-r${round.roundNumber}-f${snap.frame}-aa`,
          roundNumber: round.roundNumber,
          frame: snap.frame,
          timestampSec: Number((snap.frame / FPS).toFixed(2)),
          timeLabel: formatTimeLabel(round.roundNumber, snap.frame),
          type: 'anti_air_miss',
          severity: 'critical',
          title: `漏防空`,
          summary: `「${opp.moveName}」滞空 ${i - jumpStartIdx}F 未打落，吃跳入连段 -${comboDmg} HP。`,
          opponentMove: opp.moveName,
          opponentSequence: opp.moveName,
          playerAction: '未对空',
          distanceMeters: distance,
          damageTaken: comboDmg,
          deterministicAdvice: `${playerChar.nameZh}对空：${playerChar.antiAir}；按晚了宁可站防接住。`,
          counterplayKey: opp.moveName,
        });
      }

      // 5) DI Unreacted (opponent Drive Impact lands after >= 14 startup frames)
      if (
        (me.hitResult === 'hit' || me.hitResult === 'punish_counter') &&
        (opp.moveName.includes('DI') || opp.moveName.includes('迸放')) &&
        diStartIdx >= 0 &&
        i - diStartIdx >= 14 &&
        i - lastDiHandledIdx > 35
      ) {
        const comboDmg = trackComboDamage(frames, Math.max(0, i - 1), meSide);
        stats.diUnreacted++;
        damageByCategory.di += comboDmg;
        avoidableDamageTaken += comboDmg;
        roundAvoidable += comboDmg;
        roundEventCount++;
        lastDiHandledIdx = i;

        events.push({
          id: `${replay.matchId}-r${round.roundNumber}-f${snap.frame}-di`,
          roundNumber: round.roundNumber,
          frame: snap.frame,
          timestampSec: Number((snap.frame / FPS).toFixed(2)),
          timeLabel: formatTimeLabel(round.roundNumber, snap.frame),
          type: 'di_unreacted',
          severity: 'critical',
          title: `未反DI`,
          summary: `版边吃 DI 撞墙，损失 ${comboDmg} HP。`,
          opponentMove: 'DI',
          opponentSequence: 'DI',
          playerAction: '未反DI / 未交 SA',
          distanceMeters: distance,
          damageTaken: comboDmg,
          deterministicAdvice: `版边留出反DI注意力；烧干 (Burnout) 留 1 格 SA 破霸体。`,
          counterplayKey: '斗气迸放 (DI)',
        });
      }

      // 6) Shimmy Punished (player whiffed throw and ate Punish Counter within 30f)
      if (
        me.hitResult === 'punish_counter' &&
        lastThrowWhiffIdx > 0 &&
        i - lastThrowWhiffIdx <= 30 &&
        i - lastThrowWhiffIdx > 0
      ) {
        const comboDmg = trackComboDamage(frames, Math.max(0, i - 1), meSide);
        stats.shimmyPunished++;
        damageByCategory.shimmy += comboDmg;
        avoidableDamageTaken += comboDmg;
        roundAvoidable += comboDmg;
        roundEventCount++;
        lastThrowWhiffIdx = -999;

        events.push({
          id: `${replay.matchId}-r${round.roundNumber}-f${snap.frame}-sh`,
          roundNumber: round.roundNumber,
          frame: snap.frame,
          timestampSec: Number((snap.frame / FPS).toFixed(2)),
          timeLabel: formatTimeLabel(round.roundNumber, snap.frame),
          type: 'shimmy_punished',
          severity: 'critical',
          title: `拆投空挥吃垫步`,
          summary: `拆投空挥被垫步 (Shimmy)，吃「${opp.moveName}」PC -${comboDmg} HP。`,
          opponentMove: opp.moveName,
          opponentSequence: `垫步 → ${opp.moveName}`,
          playerAction: '拆投空挥 (吃 PC)',
          distanceMeters: distance,
          damageTaken: comboDmg,
          deterministicAdvice: `吃投只掉 1,200，吃垫步 PC 掉 3,000+。对面露过垫步后少拆投，优先蹲防。`,
          counterplayKey: `垫步 → ${opp.moveName}`,
        });
      }

      prevMeState = me.state;
      prevOppState = opp.state;
    }

    roundSummaries.push({
      roundNumber: round.roundNumber,
      winnerSide: round.winnerSide,
      durationSec: Number((frames.length / FPS).toFixed(1)),
      totalFrames: frames.length,
      eventCount: roundEventCount,
      damageTaken: roundDamageTaken,
      avoidableDamageTaken: roundAvoidable,
    });
  }

  return {
    matchId: replay.matchId,
    perspectiveSide: meSide,
    playerCharId,
    opponentCharId,
    events,
    totalDamageTaken,
    avoidableDamageTaken,
    stats,
    damageByCategory,
    roundSummaries,
  };
}

export function getEventTypeMeta(type: AnalysisEvent['type']): {
  label: string;
  shortLabel: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
} {
  switch (type) {
    case 'frame_trap_caught':
      return {
        label: '真帧陷阱吃康',
        shortLabel: '帧陷阱',
        color: '#B38222',
        bgClass: 'bg-[#B38222]',
        textClass: 'text-white',
        borderClass: 'border-[#B38222]',
      };
    case 'fake_blockstring_gap':
      return {
        label: '伪连空隙未抢',
        shortLabel: '伪连空隙',
        color: '#162246',
        bgClass: 'bg-[#162246]',
        textClass: 'text-white',
        borderClass: 'border-[#162246]',
      };
    case 'missed_punish':
      return {
        label: '漏确反',
        shortLabel: '漏确反',
        color: '#C62828',
        bgClass: 'bg-[#C62828]',
        textClass: 'text-white',
        borderClass: 'border-[#C62828]',
      };
    case 'suboptimal_punish':
      return {
        label: '确反亏伤害',
        shortLabel: '亏确反',
        color: '#3A588C',
        bgClass: 'bg-[#3A588C]',
        textClass: 'text-white',
        borderClass: 'border-[#3A588C]',
      };
    case 'anti_air_miss':
      return {
        label: '漏防空',
        shortLabel: '漏防空',
        color: '#A81E22',
        bgClass: 'bg-[#A81E22]',
        textClass: 'text-white',
        borderClass: 'border-[#A81E22]',
      };
    case 'di_unreacted':
      return {
        label: 'DI 未反应',
        shortLabel: 'DI 未返',
        color: '#5B3F8A',
        bgClass: 'bg-[#5B3F8A]',
        textClass: 'text-white',
        borderClass: 'border-[#5B3F8A]',
      };
    case 'shimmy_punished':
      return {
        label: '吃垫步确反',
        shortLabel: '垫步PC',
        color: '#8E284F',
        bgClass: 'bg-[#8E284F]',
        textClass: 'text-white',
        borderClass: 'border-[#8E284F]',
      };
  }
}

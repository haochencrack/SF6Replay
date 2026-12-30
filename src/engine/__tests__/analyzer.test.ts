import { describe, expect, it } from 'vitest';
import { createDemoReplays } from './fixtures/sampleReplays';
import { analyzeReplay } from '../analyzer';
import { aggregateCharacterHabits } from '../habitAggregator';
import { decodeSharedMatch, encodeSharedMatch } from '../shareCodec';
import type { FighterFrameState, FrameSnapshot, ReplayRecord } from '../../types/replay';

function f(overrides: Partial<FighterFrameState> = {}): FighterFrameState {
  return {
    x: 0,
    y: 0,
    hp: 10000,
    maxHp: 10000,
    drive: 60000,
    burnout: false,
    superMeter: 0,
    actionId: 0,
    moveName: 'idle',
    state: 'idle',
    moveFrame: 0,
    recoveryLeft: 0,
    stunLeft: 0,
    frameAdv: 0,
    hitResult: 'none',
    pressedButton: false,
    ...overrides,
  };
}

function wrapMatch(frames: FrameSnapshot[], matchId = 'test-match'): ReplayRecord {
  return {
    schemaVersion: '1.0',
    matchId,
    playedAt: '2026-12-30T20:00:00+08:00',
    gameVersion: 'SF6 Test',
    playerSide: 1,
    p1: { name: 'P1', characterId: 'ryu', mr: 1700 },
    p2: { name: 'P2', characterId: 'ken', mr: 1750 },
    winnerSide: 2,
    rounds: [{ roundNumber: 1, winnerSide: 2, frames }],
  };
}

describe('SF6 Replay Analyzer', () => {
  it('detects true frame trap, fake gap, missed punish, suboptimal punish, anti-air miss, DI, and shimmy across demo replays', () => {
    const demos = createDemoReplays();
    const analyses = demos.map((d) => analyzeReplay(d));

    const ken1 = analyses[0];
    expect(ken1.stats.frameTrapsCaught).toBe(3);
    expect(ken1.stats.fakeGapsMissed).toBe(1);
    expect(ken1.stats.missedPunishes).toBe(1);

    const ken2 = analyses[1];
    expect(ken2.stats.frameTrapsCaught).toBe(2);
    expect(ken2.stats.shimmyPunished).toBe(1);
    expect(ken2.stats.suboptimalPunishes).toBe(1);
    expect(ken2.stats.missedPunishes).toBe(1);

    const akuma1 = analyses[2];
    expect(akuma1.stats.antiAirAttempts).toBe(2);
    expect(akuma1.stats.antiAirSuccesses).toBe(0);
    expect(akuma1.stats.diUnreacted).toBe(1);
    expect(akuma1.stats.fakeGapsMissed).toBe(1);

    const cammy1 = analyses[3];
    expect(cammy1.stats.frameTrapsCaught).toBe(1);
    expect(cammy1.stats.missedPunishes).toBe(1);
    expect(cammy1.stats.antiAirSuccesses).toBe(2);
  });

  it('does NOT falsely report missed punish on distant spacing trap (> 2.25m)', () => {
    const frames: FrameSnapshot[] = [
      {
        frame: 1,
        p1: f({ x: -1.5, state: 'blockstun', hitResult: 'block', frameAdv: 8 }),
        p2: f({ x: 1.5, state: 'active', moveName: '远距中脚', hitResult: 'block', frameAdv: -8 }),
      },
      {
        frame: 2,
        p1: f({ x: -1.5, state: 'idle' }),
        p2: f({ x: 1.5, state: 'recovery', moveName: '远距中脚', recoveryLeft: 12 }),
      },
      {
        frame: 3,
        p1: f({ x: -1.5, state: 'idle' }),
        p2: f({ x: 1.5, state: 'idle' }),
      },
    ];
    const analysis = analyzeReplay(wrapMatch(frames));
    expect(analysis.stats.missedPunishes).toBe(0);
  });

  it('aggregates recurring Ken habitual mistakes across multiple replays', () => {
    const demos = createDemoReplays();
    const map = new Map(demos.map((d) => [d.matchId, analyzeReplay(d)]));
    const habits = aggregateCharacterHabits(demos, map);

    expect(habits.overall.matches).toBe(4);
    const kenHabit = habits.byCharacter.find((c) => c.opponentCharId === 'ken');
    expect(kenHabit).toBeDefined();
    expect(kenHabit!.matches).toBe(2);
    expect(kenHabit!.frameTrapsCaught).toBe(5);
    const jinraiPattern = kenHabit!.topPatterns.find((p) =>
      p.signature.includes('中迅雷')
    );
    expect(jinraiPattern).toBeDefined();
    expect(jinraiPattern!.occurrences).toBe(3);
    expect(jinraiPattern!.matchesAffected).toBe(2);
  });

  it('round-trips compact share URL hash cleanly', () => {
    const demos = createDemoReplays();
    const analysis = analyzeReplay(demos[0]);
    const hash = encodeSharedMatch(demos[0], analysis);
    expect(hash.startsWith('#share=')).toBe(true);

    const decoded = decodeSharedMatch(hash);
    expect(decoded).not.toBeNull();
    expect(decoded!.matchId).toBe(demos[0].matchId);
    expect(decoded!.events.length).toBe(analysis.events.length);
    expect(decoded!.events[0].localFrames?.length).toBeGreaterThan(0);
  });
});

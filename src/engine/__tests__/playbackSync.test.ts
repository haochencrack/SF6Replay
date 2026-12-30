import { describe, expect, it } from 'vitest';
import {
  calibrateVideoOffset,
  findActiveEventAtFrame,
  findCrossedMistakeEvent,
  findNextMistakeEvent,
  findPrevMistakeEvent,
  frameToVideoTime,
  shouldLoopBack,
  videoTimeToFrame,
} from '../playbackSync';
import type { AnalysisEvent } from '../../types/replay';

function makeEvent(id: string, roundNumber: number, frame: number): AnalysisEvent {
  return {
    id,
    roundNumber,
    frame,
    timestampSec: frame / 60,
    timeLabel: `R${roundNumber} 00:${String(Math.floor(frame / 60)).padStart(2, '0')}`,
    type: 'frame_trap_caught',
    severity: 'critical',
    title: `Event ${id}`,
    summary: '',
    opponentMove: '2MP',
    opponentSequence: '5MP → 2MP',
    playerAction: '2LP',
    distanceMeters: 1.3,
    damageTaken: 2100,
    deterministicAdvice: '',
    counterplayKey: '5MP → 2MP',
  };
}

describe('playbackSync engine', () => {
  const events = [
    makeEvent('e1', 1, 160),
    makeEvent('e2', 1, 340),
    makeEvent('e3', 2, 120),
  ];

  it('detects crossed mistake event and respects ignoreEventId on resume', () => {
    expect(findCrossedMistakeEvent(events, 1, 155, 162)?.id).toBe('e1');
    expect(findCrossedMistakeEvent(events, 1, 155, 162, 'e1')).toBeNull();
    expect(findCrossedMistakeEvent(events, 1, 200, 150)).toBeNull(); // backward scrub ignored
  });

  it('returns the closest active event within lead/trail window', () => {
    expect(findActiveEventAtFrame(events, 1, 140)).toBeNull();
    expect(findActiveEventAtFrame(events, 1, 150)?.id).toBe('e1');
    expect(findActiveEventAtFrame(events, 1, 210)?.id).toBe('e1');
    expect(findActiveEventAtFrame(events, 1, 250)).toBeNull();
    expect(findActiveEventAtFrame(events, 2, 120)?.id).toBe('e3');
  });

  it('navigates previous and next mistake events cleanly within round', () => {
    expect(findNextMistakeEvent(events, 1, 100)?.id).toBe('e1');
    expect(findNextMistakeEvent(events, 1, 160)?.id).toBe('e2');
    expect(findNextMistakeEvent(events, 1, 400)?.id).toBe('e2');

    expect(findPrevMistakeEvent(events, 1, 400)?.id).toBe('e2');
    expect(findPrevMistakeEvent(events, 1, 160)?.id).toBe('e1');
    expect(findPrevMistakeEvent(events, 1, 50)?.id).toBe('e1');
  });

  it('converts between frame index and local video timestamp with offset', () => {
    expect(frameToVideoTime(180, 1.5)).toBeCloseTo(4.5, 4);
    expect(videoTimeToFrame(4.5, 1.5)).toBe(180);
    expect(frameToVideoTime(30, -2.0)).toBe(0);
    expect(videoTimeToFrame(0.2, 1.0)).toBe(0);
  });

  it('calibrates exact video offset and detects A-B loop wraparound', () => {
    // Video shows frame 162 (2.7s in replay) at 14.2s in the OBS recording
    expect(calibrateVideoOffset(14.2, 162)).toBeCloseTo(11.5, 3);
    expect(frameToVideoTime(162, calibrateVideoOffset(14.2, 162))).toBeCloseTo(14.2, 3);

    expect(shouldLoopBack(120, 100, 180)).toBe(false);
    expect(shouldLoopBack(180, 100, 180)).toBe(true);
    expect(shouldLoopBack(200, 100, 180)).toBe(true);
    expect(shouldLoopBack(200, null, 180)).toBe(false);
    expect(shouldLoopBack(200, 180, 100)).toBe(false);
  });
});

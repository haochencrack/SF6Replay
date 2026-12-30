import type { AnalysisEvent } from '../types/replay';

export function getRoundEvents(
  events: AnalysisEvent[],
  roundNumber: number
): AnalysisEvent[] {
  return events
    .filter((e) => e.roundNumber === roundNumber)
    .sort((a, b) => a.frame - b.frame);
}

/**
 * Finds the mistake event active around `currentFrame`.
 * Uses a small lead window before impact and a trail window after impact so
 * the right-hand coaching breakdown stays visible while the mistake unfolds.
 */
export function findActiveEventAtFrame(
  events: AnalysisEvent[],
  roundNumber: number,
  currentFrame: number,
  leadFrames = 15,
  trailFrames = 75
): AnalysisEvent | null {
  const candidates = getRoundEvents(events, roundNumber).filter(
    (e) => currentFrame >= e.frame - leadFrames && currentFrame <= e.frame + trailFrames
  );
  if (!candidates.length) return null;

  return candidates.reduce((best, cur) =>
    Math.abs(cur.frame - currentFrame) < Math.abs(best.frame - currentFrame) ? cur : best
  );
}

/**
 * Detects when forward playback crosses a mistake frame (`prevFrame < ev.frame <= nextFrame`),
 * ignoring `ignoreEventId` so pressing Play to resume after an auto-pause never re-locks.
 */
export function findCrossedMistakeEvent(
  events: AnalysisEvent[],
  roundNumber: number,
  prevFrame: number,
  nextFrame: number,
  ignoreEventId?: string | null
): AnalysisEvent | null {
  if (nextFrame <= prevFrame) return null;
  const roundEvents = getRoundEvents(events, roundNumber);
  for (const ev of roundEvents) {
    if (ignoreEventId && ev.id === ignoreEventId) continue;
    if (prevFrame < ev.frame && nextFrame >= ev.frame) {
      return ev;
    }
  }
  return null;
}

export function findPrevMistakeEvent(
  events: AnalysisEvent[],
  roundNumber: number,
  currentFrame: number
): AnalysisEvent | null {
  const roundEvents = getRoundEvents(events, roundNumber);
  for (let i = roundEvents.length - 1; i >= 0; i--) {
    if (roundEvents[i].frame < currentFrame - 1) {
      return roundEvents[i];
    }
  }
  return roundEvents.length > 0 ? roundEvents[0] : null;
}

export function findNextMistakeEvent(
  events: AnalysisEvent[],
  roundNumber: number,
  currentFrame: number
): AnalysisEvent | null {
  const roundEvents = getRoundEvents(events, roundNumber);
  for (const ev of roundEvents) {
    if (ev.frame > currentFrame + 1) {
      return ev;
    }
  }
  return roundEvents.length > 0 ? roundEvents[roundEvents.length - 1] : null;
}

export function frameToVideoTime(frame: number, offsetSec: number, fps = 60): number {
  return Math.max(0, frame / fps + offsetSec);
}

export function videoTimeToFrame(videoTimeSec: number, offsetSec: number, fps = 60): number {
  return Math.max(0, Math.round((videoTimeSec - offsetSec) * fps));
}

export function calibrateVideoOffset(
  videoTimeSec: number,
  targetFrame: number,
  fps = 60
): number {
  return Number((videoTimeSec - targetFrame / fps).toFixed(3));
}

export function shouldLoopBack(
  currentFrame: number,
  loopA: number | null,
  loopB: number | null
): boolean {
  if (loopA === null || loopB === null || loopB <= loopA) return false;
  return currentFrame >= loopB;
}

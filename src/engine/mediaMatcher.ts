import type { ReplayRecord } from '../types/replay';

export interface VideoCandidate {
  id: string;
  name: string;
  size: number;
  lastModified: number;
  folderLabel: string;
  streamUrl?: string;
  file?: File;
  source: 'local_auto' | 'browser_folder' | 'manual';
}

export interface VideoMatchResult {
  video: VideoCandidate;
  confidence: 'exact' | 'timestamp';
  deltaSec: number;
}

const TIMESTAMP_MATCH_WINDOW_MS = 180_000; // ±3 minutes

function stripExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx > 0 ? name.slice(0, idx) : name;
}

/**
 * Extracts a local timestamp (ms since epoch) from common recording filename formats:
 * - OBS:        2026-12-30 20-14-05.mp4 / 2026-12-30_20-14-05.mp4
 * - ShadowPlay: Street Fighter 6 2026.12.30 - 20.14.00.05.mp4
 * - Compact:    replay_20261230_201400.mp4 / 20261230-201400.mp4
 */
export function parseVideoTimestampMs(filename: string): number | null {
  // 1) OBS style: YYYY-MM-DD HH-MM-SS
  const obs = /(\d{4})-(\d{2})-(\d{2})[ _T](\d{2})[-:](\d{2})[-:](\d{2})/.exec(filename);
  if (obs) {
    const [, y, mo, d, h, mi, s] = obs;
    return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)).getTime();
  }

  // 2) ShadowPlay style: YYYY.MM.DD - HH.MM.SS
  const sp = /(\d{4})\.(\d{2})\.(\d{2})\s*-\s*(\d{2})\.(\d{2})\.(\d{2})/.exec(filename);
  if (sp) {
    const [, y, mo, d, h, mi, s] = sp;
    return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)).getTime();
  }

  // 3) Compact style: YYYYMMDD_HHMMSS
  const compact = /(\d{4})(\d{2})(\d{2})[_-](\d{2})(\d{2})(\d{2})/.exec(filename);
  if (compact) {
    const [, y, mo, d, h, mi, s] = compact;
    return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)).getTime();
  }

  return null;
}

export function matchVideoForReplay(
  replay: ReplayRecord,
  videos: VideoCandidate[]
): VideoMatchResult | null {
  if (!videos.length) return null;

  const matchIdLower = replay.matchId.toLowerCase();
  const sourceStemLower = replay.sourceFileName ? stripExt(replay.sourceFileName).toLowerCase() : '';

  // Priority 1: Exact matchId or matching JSON/video filename stem
  for (const video of videos) {
    const videoStem = stripExt(video.name).toLowerCase();
    if (
      videoStem === matchIdLower ||
      videoStem.includes(matchIdLower) ||
      (sourceStemLower && videoStem === sourceStemLower)
    ) {
      return { video, confidence: 'exact', deltaSec: 0 };
    }
  }

  // Priority 2: Timestamp proximity (filename timestamp or lastModified) within ±3 minutes
  const replayMs = Date.parse(replay.playedAt);
  if (Number.isNaN(replayMs)) return null;

  let bestVideo: VideoCandidate | null = null;
  let bestDeltaMs = Infinity;

  for (const video of videos) {
    const parsedTs = parseVideoTimestampMs(video.name);
    const candidateMs = parsedTs ?? video.lastModified;
    if (!Number.isFinite(candidateMs) || candidateMs <= 0) continue;
    const delta = Math.abs(candidateMs - replayMs);
    if (delta <= TIMESTAMP_MATCH_WINDOW_MS && delta < bestDeltaMs) {
      bestDeltaMs = delta;
      bestVideo = video;
    }
  }

  if (bestVideo) {
    return {
      video: bestVideo,
      confidence: 'timestamp',
      deltaSec: Math.round(bestDeltaMs / 1000),
    };
  }

  return null;
}

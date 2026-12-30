import { describe, expect, it } from 'vitest';
import {
  matchVideoForReplay,
  parseVideoTimestampMs,
  type VideoCandidate,
} from '../mediaMatcher';
import type { ReplayRecord } from '../../types/replay';

function makeReplay(matchId: string, playedAt: string, sourceFileName?: string): ReplayRecord {
  return {
    schemaVersion: '1.0',
    matchId,
    playedAt,
    gameVersion: 'SF6 Test',
    playerSide: 1,
    p1: { name: 'P1', characterId: 'ryu', mr: 1700 },
    p2: { name: 'P2', characterId: 'ken', mr: 1750 },
    winnerSide: 1,
    rounds: [],
    sourceFileName,
  };
}

function makeVideo(
  id: string,
  name: string,
  lastModified = 0
): VideoCandidate {
  return {
    id,
    name,
    size: 1024,
    lastModified,
    folderLabel: 'Videos',
    source: 'local_auto',
  };
}

describe('mediaMatcher auto-pairing engine', () => {
  it('parses OBS, ShadowPlay, and compact recording timestamps', () => {
    const obs = parseVideoTimestampMs('2026-12-30 20-14-05.mp4');
    expect(obs).toBe(new Date(2026, 11, 30, 20, 14, 5).getTime());

    const sp = parseVideoTimestampMs('Street Fighter 6 2026.12.30 - 20.14.00.05.mp4');
    expect(sp).toBe(new Date(2026, 11, 30, 20, 14, 0).getTime());

    const compact = parseVideoTimestampMs('replay_20261230_201400.mp4');
    expect(compact).toBe(new Date(2026, 11, 30, 20, 14, 0).getTime());

    expect(parseVideoTimestampMs('random_clip.mp4')).toBeNull();
  });

  it('matches exact matchId or JSON filename stem before timestamp', () => {
    const replay = makeReplay(
      'sf6-20261230-201400',
      '2026-12-30T20:14:00+08:00',
      'replay_20261230_201400.json'
    );
    const videos = [
      makeVideo('v1', '2026-12-30 20-14-01.mp4'),
      makeVideo('v2', 'replay_20261230_201400.mp4'),
    ];
    const match = matchVideoForReplay(replay, videos);
    expect(match?.video.id).toBe('v2');
    expect(match?.confidence).toBe('exact');
  });

  it('picks closest video within ±3min and rejects unrelated old recordings', () => {
    const played = new Date(2026, 11, 30, 20, 14, 0).toISOString();
    const replay = makeReplay('m-001', played);

    const farVideos = [makeVideo('old', '2026-12-29 12-00-00.mp4')];
    expect(matchVideoForReplay(replay, farVideos)).toBeNull();

    const closeVideos = [
      makeVideo('v-farther', '2026-12-30 20-16-00.mp4'),
      makeVideo('v-closest', 'Street Fighter 6 2026.12.30 - 20.14.22.01.mp4'),
    ];
    const match = matchVideoForReplay(replay, closeVideos);
    expect(match?.video.id).toBe('v-closest');
    expect(match?.confidence).toBe('timestamp');
    expect(match?.deltaSec).toBe(22);
  });
});

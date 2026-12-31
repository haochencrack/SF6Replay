import { describe, expect, it } from 'vitest';
import {
  buildFfmpegCaptureArgs,
  deriveSignalTransition,
  getObsTargetMp4Path,
} from '../../../scripts/sf6-auto-recorder.mjs';

describe('sf6-auto-recorder helpers', () => {
  it('starts recording on new recording signal and ignores duplicate ticks', () => {
    expect(
      deriveSignalTransition(null, false, { state: 'recording', matchId: 'sf6-1' })
    ).toEqual({ action: 'start', matchId: 'sf6-1' });

    expect(
      deriveSignalTransition('sf6-1', true, { state: 'recording', matchId: 'sf6-1' })
    ).toEqual({ action: 'none' });

    expect(
      deriveSignalTransition('sf6-1', true, { state: 'recording', matchId: 'sf6-2' })
    ).toEqual({ action: 'start', matchId: 'sf6-2' });
  });

  it('stops recording cleanly when signal returns to idle', () => {
    expect(
      deriveSignalTransition('sf6-1', true, { state: 'idle', lastMatchId: 'sf6-1' })
    ).toEqual({ action: 'stop', matchId: 'sf6-1' });

    expect(
      deriveSignalTransition(null, false, { state: 'idle', lastMatchId: 'sf6-1' })
    ).toEqual({ action: 'none' });
  });

  it('builds NVENC and libx264 FFmpeg capture arguments with faststart', () => {
    const nv = buildFfmpegCaptureArgs('C:\\Videos\\test.mp4', true, false);
    expect(nv).toContain('h264_nvenc');
    expect(nv).toContain('title=Street Fighter 6');
    expect(nv).toContain('+faststart');

    const cpu = buildFfmpegCaptureArgs('C:\\Videos\\test.mp4', false, true);
    expect(cpu).toContain('libx264');
    expect(cpu).toContain('desktop');
    expect(cpu).toContain('+faststart');
  });

  it('builds sanitized OBS target mp4 path matching matchId', () => {
    const out = getObsTargetMp4Path('C:\\Videos\\SF6Replay', 'sf6-20261231-214100', '.MP4');
    expect(out).toBe('C:\\Videos\\SF6Replay\\sf6-20261231-214100.mp4');
  });
});

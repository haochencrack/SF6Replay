export function deriveSignalTransition(
  prevMatchId: string | null,
  isRecordingNow: boolean,
  signal: Record<string, unknown> | null | undefined
): { action: 'none' | 'start' | 'stop'; matchId?: string };

export function buildFfmpegCaptureArgs(
  outputPath: string,
  useNvenc: boolean,
  useDesktopFallback?: boolean
): string[];

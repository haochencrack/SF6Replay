import type { VideoCandidate } from '../engine/mediaMatcher';
import type { ReplayRecord } from '../types/replay';

export interface DetectedPathInfo {
  path: string;
  kind: 'sf6_replays' | 'videos' | 'custom';
  label: string;
  exists: boolean;
  jsonCount?: number;
  videoCount?: number;
}

export interface RecorderStatus {
  enabled: boolean;
  preferredBackend: 'auto' | 'obs' | 'ffmpeg';
  isRecording: boolean;
  activeBackend: 'obs' | 'ffmpeg' | null;
  activeMatchId: string | null;
  ffmpegAvailable: boolean;
  nvencAvailable: boolean;
  obsWsEnabled: boolean;
  obsAvailable: boolean;
  outputDir: string;
  lastRecordedFile: string | null;
  lastError: string | null;
}

export interface AutoDetectSnapshot {
  connected: boolean;
  baseUrl: string;
  detectedPaths: DetectedPathInfo[];
  customPaths: string[];
  replays: ReplayRecord[];
  videos: VideoCandidate[];
  scannedAt: string | null;
  recorder?: RecorderStatus | null;
}

const OPT_IN_KEY = 'sf6-replay-lab-bridge-optin';
export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:47621/api';

export function getDefaultLocalApiBase(): string {
  return import.meta.env.DEV ? '/api/local' : DEFAULT_BRIDGE_URL;
}

export function shouldAutoConnectLocalApi(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    return window.localStorage.getItem(OPT_IN_KEY) === '1';
  } catch {
    return false;
  }
}

export function setBridgeOptIn(enabled: boolean): void {
  try {
    if (enabled) window.localStorage.setItem(OPT_IN_KEY, '1');
    else window.localStorage.removeItem(OPT_IN_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export async function fetchLocalAutoDetect(baseUrl: string): Promise<AutoDetectSnapshot> {
  const [statusRes, replaysRes, videosRes] = await Promise.all([
    fetch(`${baseUrl}/status`),
    fetch(`${baseUrl}/replays`),
    fetch(`${baseUrl}/videos`),
  ]);

  if (!statusRes.ok || !replaysRes.ok || !videosRes.ok) {
    throw new Error('本机扫描服务未响应');
  }

  const statusData = (await statusRes.json()) as {
    detectedPaths: DetectedPathInfo[];
    customPaths: string[];
    scannedAt: string | null;
    recorder?: RecorderStatus | null;
  };
  const replaysData = (await replaysRes.json()) as { replays: ReplayRecord[] };
  const videosData = (await videosRes.json()) as { videos: VideoCandidate[] };

  return {
    connected: true,
    baseUrl,
    detectedPaths: statusData.detectedPaths ?? [],
    customPaths: statusData.customPaths ?? [],
    replays: replaysData.replays ?? [],
    videos: videosData.videos ?? [],
    scannedAt: statusData.scannedAt ?? null,
    recorder: statusData.recorder ?? null,
  };
}

export async function updateLocalRecorderSettings(
  baseUrl: string,
  patch: { enabled?: boolean; preferredBackend?: 'auto' | 'obs' | 'ffmpeg'; testObs?: boolean }
): Promise<RecorderStatus> {
  const res = await fetch(`${baseUrl}/recorder`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = (await res.json()) as { ok: boolean; error?: string; recorder?: RecorderStatus };
  if (!res.ok || !data.ok || !data.recorder) {
    throw new Error(data.error || '更新自动录制设置失败');
  }
  return data.recorder;
}

export async function triggerLocalRescan(baseUrl: string): Promise<AutoDetectSnapshot> {
  const res = await fetch(`${baseUrl}/rescan`, { method: 'POST' });
  if (!res.ok) throw new Error('重新扫描失败');
  const data = (await res.json()) as {
    detectedPaths: DetectedPathInfo[];
    customPaths: string[];
    replays: ReplayRecord[];
    videos: VideoCandidate[];
    scannedAt: string | null;
  };
  return {
    connected: true,
    baseUrl,
    detectedPaths: data.detectedPaths ?? [],
    customPaths: data.customPaths ?? [],
    replays: data.replays ?? [],
    videos: data.videos ?? [],
    scannedAt: data.scannedAt ?? null,
  };
}

export async function updateCustomLocalPath(
  baseUrl: string,
  action: 'add' | 'remove',
  dirPath: string
): Promise<AutoDetectSnapshot> {
  const res = await fetch(`${baseUrl}/paths`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, path: dirPath }),
  });
  const data = (await res.json()) as {
    ok: boolean;
    error?: string;
    detectedPaths: DetectedPathInfo[];
    customPaths: string[];
    replays: ReplayRecord[];
    videos: VideoCandidate[];
    scannedAt: string | null;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || '更新目录失败');
  }
  return {
    connected: true,
    baseUrl,
    detectedPaths: data.detectedPaths ?? [],
    customPaths: data.customPaths ?? [],
    replays: data.replays ?? [],
    videos: data.videos ?? [],
    scannedAt: data.scannedAt ?? null,
  };
}

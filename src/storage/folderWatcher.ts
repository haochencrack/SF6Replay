import type { VideoCandidate } from '../engine/mediaMatcher';
import { clearDirHandle, getDirHandle, saveDirHandle } from './db';
import type { ReplayRecord } from '../types/replay';

export type WatchStatus = 'unsupported' | 'disconnected' | 'needs_reconnect' | 'watching';

export interface WatcherState {
  status: WatchStatus;
  folderName: string | null;
  lastScanAt: string | null;
  importedCount: number;
  videoCount: number;
}

const SKIP_DIRS = new Set([
  'natives',
  'movie',
  'movies',
  'dlc',
  'node_modules',
  '.git',
  'shadercache',
  'crashreport',
]);

const VIDEO_EXTS = ['.mp4', '.webm', '.mov', '.mkv'];
const MAX_DEPTH = 3;

export function isFolderWatchSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export function validateReplayRecord(data: unknown): data is ReplayRecord {
  if (!data || typeof data !== 'object') return false;
  const r = data as Partial<ReplayRecord>;
  return (
    typeof r.matchId === 'string' &&
    r.matchId.length > 0 &&
    (r.playerSide === 1 || r.playerSide === 2) &&
    !!r.p1 &&
    typeof r.p1.characterId === 'string' &&
    !!r.p2 &&
    typeof r.p2.characterId === 'string' &&
    Array.isArray(r.rounds)
  );
}

export async function parseUploadedReplayFile(file: File): Promise<ReplayRecord> {
  const text = await file.text();
  const parsed: unknown = JSON.parse(text);
  if (!validateReplayRecord(parsed)) {
    throw new Error(`文件「${file.name}」不符合 SF6 Replay Lab JSON Schema v1.0 格式`);
  }
  return {
    ...parsed,
    schemaVersion: '1.0',
    source: 'upload',
    sourceFileName: file.name,
  };
}

async function* walkHandleRecursive(
  dir: FileSystemDirectoryHandle,
  prefix = '',
  depth = 0
): AsyncGenerator<{ relPath: string; entry: FileSystemFileHandle }> {
  for await (const entry of dir.values()) {
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'file') {
      yield { relPath, entry };
    } else if (entry.kind === 'directory' && depth < MAX_DEPTH) {
      if (SKIP_DIRS.has(entry.name.toLowerCase())) continue;
      yield* walkHandleRecursive(entry, relPath, depth + 1);
    }
  }
}

export class ReplayFolderWatcher {
  private handle: FileSystemDirectoryHandle | null = null;
  private timer: number | null = null;
  private seenFiles = new Map<string, number>(); // relPath -> lastModified
  private knownMatchIds = new Set<string>();
  private scanning = false;
  private onImport: (replays: ReplayRecord[]) => void;
  private onVideosDiscovered: (videos: VideoCandidate[]) => void;
  private onStateChange: (state: WatcherState) => void;
  private state: WatcherState;

  constructor(
    onImport: (replays: ReplayRecord[]) => void,
    onVideosDiscovered: (videos: VideoCandidate[]) => void,
    onStateChange: (state: WatcherState) => void
  ) {
    this.onImport = onImport;
    this.onVideosDiscovered = onVideosDiscovered;
    this.onStateChange = onStateChange;
    this.state = {
      status: isFolderWatchSupported() ? 'disconnected' : 'unsupported',
      folderName: null,
      lastScanAt: null,
      importedCount: 0,
      videoCount: 0,
    };
  }

  setKnownMatchIds(ids: string[]) {
    this.knownMatchIds = new Set(ids);
  }

  private emit(patch: Partial<WatcherState>) {
    this.state = { ...this.state, ...patch };
    this.onStateChange(this.state);
  }

  async initFromStorage(): Promise<void> {
    if (!isFolderWatchSupported()) {
      this.emit({ status: 'unsupported', folderName: null });
      return;
    }
    const saved = await getDirHandle();
    if (!saved) {
      this.emit({ status: 'disconnected', folderName: null });
      return;
    }
    this.handle = saved;
    try {
      const perm = await saved.queryPermission({ mode: 'read' });
      if (perm === 'granted') {
        this.emit({ status: 'watching', folderName: saved.name });
        this.startPolling();
      } else {
        this.emit({ status: 'needs_reconnect', folderName: saved.name });
      }
    } catch {
      this.emit({ status: 'needs_reconnect', folderName: saved.name });
    }
  }

  async pickAndWatchDirectory(): Promise<void> {
    if (!isFolderWatchSupported() || !window.showDirectoryPicker) return;
    const handle = await window.showDirectoryPicker({
      id: 'sf6-replay-lab-replays',
      mode: 'read',
    });
    this.handle = handle;
    this.seenFiles.clear();
    await saveDirHandle(handle);
    this.emit({ status: 'watching', folderName: handle.name, importedCount: 0, videoCount: 0 });
    this.startPolling();
  }

  async reconnectSavedDirectory(): Promise<void> {
    if (!this.handle) {
      await this.pickAndWatchDirectory();
      return;
    }
    const perm = await this.handle.requestPermission({ mode: 'read' });
    if (perm === 'granted') {
      this.emit({ status: 'watching', folderName: this.handle.name });
      this.startPolling();
    } else {
      this.emit({ status: 'needs_reconnect', folderName: this.handle.name });
    }
  }

  async disconnect(): Promise<void> {
    this.stopPolling();
    this.handle = null;
    this.seenFiles.clear();
    await clearDirHandle();
    this.onVideosDiscovered([]);
    this.emit({
      status: isFolderWatchSupported() ? 'disconnected' : 'unsupported',
      folderName: null,
      lastScanAt: null,
      importedCount: 0,
      videoCount: 0,
    });
  }

  startPolling() {
    this.stopPolling();
    void this.scanNow();
    this.timer = window.setInterval(() => {
      void this.scanNow();
    }, 3000);
  }

  stopPolling() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  async scanNow(): Promise<void> {
    if (!this.handle || this.scanning) return;
    this.scanning = true;
    const newlyImported: ReplayRecord[] = [];
    const videos: VideoCandidate[] = [];

    try {
      for await (const { relPath, entry } of walkHandleRecursive(this.handle)) {
        const lower = entry.name.toLowerCase();
        const isJson = lower.endsWith('.json');
        const isVideo = VIDEO_EXTS.some((ext) => lower.endsWith(ext));
        if (!isJson && !isVideo) continue;

        const file = await entry.getFile();

        if (isVideo) {
          videos.push({
            id: `bf:${relPath}`,
            name: entry.name,
            size: file.size,
            lastModified: file.lastModified,
            folderLabel: this.handle.name,
            file,
            source: 'browser_folder',
          });
          continue;
        }

        const prevMtime = this.seenFiles.get(relPath);
        if (prevMtime === file.lastModified) continue;
        this.seenFiles.set(relPath, file.lastModified);

        try {
          const text = await file.text();
          const parsed: unknown = JSON.parse(text);
          if (!validateReplayRecord(parsed)) continue;
          if (this.knownMatchIds.has(parsed.matchId)) continue;
          this.knownMatchIds.add(parsed.matchId);
          newlyImported.push({
            ...parsed,
            schemaVersion: '1.0',
            source: 'folder',
            sourceFileName: entry.name,
          });
        } catch {
          this.seenFiles.delete(relPath);
        }
      }

      if (newlyImported.length > 0) {
        this.onImport(newlyImported);
      }
      this.onVideosDiscovered(videos);
      this.emit({
        lastScanAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        importedCount: this.state.importedCount + newlyImported.length,
        videoCount: videos.length,
      });
    } catch {
      this.stopPolling();
      this.emit({ status: 'needs_reconnect' });
    } finally {
      this.scanning = false;
    }
  }
}

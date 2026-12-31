import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ENTRANCE_BG,
  getCharacterEntranceBg,
  getWinnerCharacterId,
} from './data/characterBackgrounds';
import { analyzeReplay } from './engine/analyzer';
import { aggregateCharacterHabits } from './engine/habitAggregator';
import type { VideoCandidate } from './engine/mediaMatcher';
import { decodeSharedMatch, sharedMatchToReplayAndAnalysis } from './engine/shareCodec';
import {
  deleteReplay,
  getAllReplays,
  saveReplay,
  saveReplays,
} from './storage/db';
import {
  parseUploadedReplayFile,
  ReplayFolderWatcher,
  type WatcherState,
} from './storage/folderWatcher';
import {
  fetchLocalAutoDetect,
  getDefaultLocalApiBase,
  setBridgeOptIn,
  shouldAutoConnectLocalApi,
  triggerLocalRescan,
  updateCustomLocalPath,
  updateLocalRecorderSettings,
  type AutoDetectSnapshot,
} from './storage/localAutoImport';
import type { MatchAnalysis, ReplayRecord } from './types/replay';
import { AutoImportDrawer } from './components/AutoImportDrawer';
import { CharacterHabitsView } from './components/CharacterHabitsView';
import { MatchLibraryView } from './components/MatchLibraryView';
import { MatchOverview } from './components/MatchOverview';
import { ShareViewBanner } from './components/ShareViewBanner';
import { TopNav, type NavTab } from './components/TopNav';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [replays, setReplays] = useState<ReplayRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [perspectiveOverrides, setPerspectiveOverrides] = useState<Record<string, 1 | 2>>({});
  const [focusEventId, setFocusEventId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Auto-Import Drawer & local scanner state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [autoSnapshot, setAutoSnapshot] = useState<AutoDetectSnapshot | null>(null);
  const [scanningLocal, setScanningLocal] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [browserVideos, setBrowserVideos] = useState<VideoCandidate[]>([]);

  const [sharedView, setSharedView] = useState<{
    replay: ReplayRecord;
    analysis: MatchAnalysis;
  } | null>(null);

  const [watcherState, setWatcherState] = useState<WatcherState>({
    status: 'disconnected',
    folderName: null,
    lastScanAt: null,
    importedCount: 0,
    videoCount: 0,
  });

  const watcherRef = useRef<ReplayFolderWatcher | null>(null);
  const knownIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const mergeDiscoveredReplays = useCallback(
    async (incoming: ReplayRecord[]) => {
      const fresh = incoming.filter((r) => !knownIdsRef.current.has(r.matchId));
      if (fresh.length === 0) return;
      for (const r of fresh) knownIdsRef.current.add(r.matchId);
      await saveReplays(fresh);
      setReplays((prev) => {
        const map = new Map(prev.map((r) => [r.matchId, r]));
        for (const r of fresh) map.set(r.matchId, r);
        return Array.from(map.values()).sort((a, b) => (b.playedAt > a.playedAt ? 1 : -1));
      });
      setSelectedMatchId((prev) => prev ?? fresh[0].matchId);
      showToast(`自动识别并导入 ${fresh.length} 局新回放`);
    },
    [showToast]
  );

  // Load initial replays from IndexedDB (clean out any legacy demo records)
  useEffect(() => {
    let active = true;
    (async () => {
      const existing = await getAllReplays();
      const legacyDemos = existing.filter(
        (r) => r.source === 'demo' || r.matchId.startsWith('demo-')
      );
      if (legacyDemos.length > 0) {
        await Promise.all(legacyDemos.map((r) => deleteReplay(r.matchId)));
      }
      const userReplays = existing
        .filter((r) => r.source !== 'demo' && !r.matchId.startsWith('demo-'))
        .sort((a, b) => (b.playedAt > a.playedAt ? 1 : -1));
      if (!active) return;
      knownIdsRef.current = new Set(userReplays.map((r) => r.matchId));
      setReplays(userReplays);
      setSelectedMatchId(userReplays[0]?.matchId ?? null);
      setLoaded(true);

      if (window.location.hash.startsWith('#share=')) {
        const decoded = decodeSharedMatch(window.location.hash);
        if (decoded) {
          setSharedView(sharedMatchToReplayAndAnalysis(decoded));
          setActiveTab('overview');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Poll local Windows auto-scanner automatically in dev (or opt-in bridge on static hosting)
  const runLocalSync = useCallback(
    async (baseUrl: string, forceRescan = false) => {
      setScanningLocal(true);
      setLocalError(null);
      try {
        const snap = forceRescan
          ? await triggerLocalRescan(baseUrl)
          : await fetchLocalAutoDetect(baseUrl);
        setAutoSnapshot(snap);
        if (snap.replays.length > 0) {
          await mergeDiscoveredReplays(snap.replays);
        }
      } catch (err) {
        if (forceRescan) {
          setLocalError(err instanceof Error ? err.message : '无法连接本机扫描服务');
        }
      } finally {
        setScanningLocal(false);
      }
    },
    [mergeDiscoveredReplays]
  );

  useEffect(() => {
    if (!shouldAutoConnectLocalApi()) return;
    const baseUrl = getDefaultLocalApiBase();
    void runLocalSync(baseUrl, false);
    const timer = window.setInterval(() => {
      void runLocalSync(baseUrl, false);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [runLocalSync]);

  // Initialize pure-browser recursive FolderWatcher
  useEffect(() => {
    const watcher = new ReplayFolderWatcher(
      async (imported) => {
        await mergeDiscoveredReplays(imported);
      },
      (videos) => {
        setBrowserVideos(videos);
      },
      (st) => setWatcherState(st)
    );
    watcherRef.current = watcher;
    void watcher.initFromStorage();

    return () => {
      watcher.stopPolling();
    };
  }, [mergeDiscoveredReplays]);

  useEffect(() => {
    const ids = replays.map((r) => r.matchId);
    knownIdsRef.current = new Set(ids);
    watcherRef.current?.setKnownMatchIds(ids);
  }, [replays]);

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash.startsWith('#share=')) {
        const decoded = decodeSharedMatch(window.location.hash);
        if (decoded) {
          setSharedView(sharedMatchToReplayAndAnalysis(decoded));
          setActiveTab('overview');
        }
      } else {
        setSharedView(null);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Merge discovered local videos from both auto-scanner and browser recursive folder
  const discoveredVideos = useMemo<VideoCandidate[]>(() => {
    const map = new Map<string, VideoCandidate>();
    for (const v of autoSnapshot?.videos ?? []) map.set(v.id, v);
    for (const v of browserVideos) map.set(v.id, v);
    return Array.from(map.values()).sort((a, b) => b.lastModified - a.lastModified);
  }, [autoSnapshot, browserVideos]);

  const analyses = useMemo(() => {
    const map = new Map<string, MatchAnalysis>();
    for (const r of replays) {
      map.set(r.matchId, analyzeReplay(r, perspectiveOverrides[r.matchId]));
    }
    return map;
  }, [replays, perspectiveOverrides]);

  const habits = useMemo(
    () => aggregateCharacterHabits(replays, analyses),
    [replays, analyses]
  );

  const activeReplay = useMemo(() => {
    if (sharedView && activeTab === 'overview') return sharedView.replay;
    if (!replays.length) return null;
    return replays.find((r) => r.matchId === selectedMatchId) ?? replays[0];
  }, [sharedView, activeTab, replays, selectedMatchId]);

  const activeAnalysis = useMemo(() => {
    if (sharedView && activeTab === 'overview') return sharedView.analysis;
    if (!activeReplay) return null;
    return analyses.get(activeReplay.matchId) ?? null;
  }, [sharedView, activeTab, activeReplay, analyses]);

  const handleBindFolder = async () => {
    try {
      await watcherRef.current?.pickAndWatchDirectory();
      showToast('已绑定目录并开启自动递归扫描');
    } catch {
      // cancelled
    }
  };

  const handleReconnectFolder = async () => {
    try {
      await watcherRef.current?.reconnectSavedDirectory();
    } catch {
      showToast('目录授权未通过，请重试');
    }
  };

  const handleDisconnectFolder = async () => {
    await watcherRef.current?.disconnect();
    showToast('已断开浏览器目录监听');
  };

  const handleConnectBridge = async () => {
    const baseUrl = getDefaultLocalApiBase();
    setBridgeOptIn(true);
    await runLocalSync(baseUrl, true);
  };

  const handleAddCustomPath = async (dirPath: string) => {
    const baseUrl = autoSnapshot?.baseUrl ?? getDefaultLocalApiBase();
    setScanningLocal(true);
    setLocalError(null);
    try {
      const snap = await updateCustomLocalPath(baseUrl, 'add', dirPath);
      setAutoSnapshot(snap);
      await mergeDiscoveredReplays(snap.replays);
      showToast(`已添加扫描目录并发现 ${snap.videos.length} 个视频`);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '添加目录失败');
    } finally {
      setScanningLocal(false);
    }
  };

  const handleRemoveCustomPath = async (dirPath: string) => {
    const baseUrl = autoSnapshot?.baseUrl ?? getDefaultLocalApiBase();
    setScanningLocal(true);
    try {
      const snap = await updateCustomLocalPath(baseUrl, 'remove', dirPath);
      setAutoSnapshot(snap);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '移除目录失败');
    } finally {
      setScanningLocal(false);
    }
  };

  const handleUpdateRecorder = async (patch: {
    enabled?: boolean;
    preferredBackend?: 'auto' | 'obs' | 'ffmpeg';
    testObs?: boolean;
  }) => {
    const baseUrl = autoSnapshot?.baseUrl ?? getDefaultLocalApiBase();
    try {
      const recorder = await updateLocalRecorderSettings(baseUrl, patch);
      setAutoSnapshot((prev) => (prev ? { ...prev, recorder } : prev));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '更新自动录制设置失败');
    }
  };

  const handleUploadFiles = async (files: FileList) => {
    const imported: ReplayRecord[] = [];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      try {
        imported.push(await parseUploadedReplayFile(file));
      } catch (err) {
        errors.push(err instanceof Error ? err.message : file.name);
      }
    }
    if (imported.length > 0) {
      await saveReplays(imported);
      setReplays((prev) => {
        const map = new Map(prev.map((r) => [r.matchId, r]));
        for (const r of imported) map.set(r.matchId, r);
        return Array.from(map.values()).sort((a, b) => (b.playedAt > a.playedAt ? 1 : -1));
      });
      setSharedView(null);
      setSelectedMatchId(imported[0].matchId);
      setActiveTab('overview');
      showToast(`已成功导入 ${imported.length} 局回放`);
    }
    if (errors.length > 0) {
      showToast(`部分文件解析失败: ${errors[0]}`);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    await deleteReplay(matchId);
    setReplays((prev) => {
      const next = prev.filter((r) => r.matchId !== matchId);
      if (selectedMatchId === matchId) {
        setSelectedMatchId(next[0]?.matchId ?? null);
      }
      return next;
    });
    showToast('已从本地库删除该对局');
  };

  const handleSaveSharedToLocal = async () => {
    if (!sharedView) return;
    await saveReplay(sharedView.replay);
    setReplays((prev) => {
      const map = new Map(prev.map((r) => [r.matchId, r]));
      map.set(sharedView.replay.matchId, sharedView.replay);
      return Array.from(map.values()).sort((a, b) => (b.playedAt > a.playedAt ? 1 : -1));
    });
    setSelectedMatchId(sharedView.replay.matchId);
    window.history.replaceState(null, '', window.location.pathname);
    setSharedView(null);
    showToast('已将分享复盘存入本地对局库');
  };

  const handleExitShare = () => {
    window.history.replaceState(null, '', window.location.pathname);
    setSharedView(null);
  };

  const handleJumpToEvent = (matchId: string, eventId: string) => {
    setSharedView(null);
    setSelectedMatchId(matchId);
    setFocusEventId(eventId);
    setActiveTab('overview');
  };

  const detectedDirCount = autoSnapshot?.detectedPaths.filter((p) => p.exists).length ?? 0;
  const winnerCharId = useMemo(() => getWinnerCharacterId(activeReplay), [activeReplay]);
  const winnerEntranceBg = useMemo(
    () => getCharacterEntranceBg(winnerCharId),
    [winnerCharId]
  );

  return (
    <div className="relative flex min-h-screen flex-col text-[#111318]">
      {/* Fixed Full-Page Dynamic Winner Character Entrance Background */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F4F1EA]">
        <img
          key={winnerEntranceBg}
          src={winnerEntranceBg}
          alt=""
          aria-hidden="true"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.src.endsWith('jamie.jpg')) {
              img.src = DEFAULT_ENTRANCE_BG;
            }
          }}
          className="h-full w-full object-cover object-center transition-opacity duration-500"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(244,241,234,0.72) 0%, rgba(244,241,234,0.80) 52%, rgba(244,241,234,0.86) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
      <TopNav
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'overview') setFocusEventId(null);
        }}
        autoConnected={Boolean(autoSnapshot?.connected)}
        detectedDirCount={detectedDirCount}
        discoveredVideoCount={discoveredVideos.length}
        isRecordingVideo={Boolean(autoSnapshot?.recorder?.isRecording)}
        watcherState={watcherState}
        onOpenAutoImport={() => setDrawerOpen(true)}
        onUploadFiles={handleUploadFiles}
        lastToast={toast}
        isSharedMode={Boolean(sharedView && activeTab === 'overview')}
      />

      <AutoImportDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        autoSnapshot={autoSnapshot}
        scanning={scanningLocal}
        errorMsg={localError}
        watcherState={watcherState}
        onRescanLocal={() => void runLocalSync(autoSnapshot?.baseUrl ?? getDefaultLocalApiBase(), true)}
        onConnectBridge={() => void handleConnectBridge()}
        onAddCustomPath={(p) => void handleAddCustomPath(p)}
        onRemoveCustomPath={(p) => void handleRemoveCustomPath(p)}
        onBindBrowserFolder={() => void handleBindFolder()}
        onReconnectBrowserFolder={() => void handleReconnectFolder()}
        onDisconnectBrowserFolder={() => void handleDisconnectFolder()}
        onUpdateRecorder={(patch) => void handleUpdateRecorder(patch)}
      />

      <main className="flex-1">
        {!loaded ? (
          <div className="flex h-64 items-center justify-center text-sm font-bold text-[#4E5361]">
            正在加载本地回放记录...
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <>
                {sharedView && (
                  <ShareViewBanner
                    matchId={sharedView.replay.matchId}
                    onSaveToLocal={handleSaveSharedToLocal}
                    onExitShare={handleExitShare}
                  />
                )}
                {activeReplay && activeAnalysis ? (
                  <MatchOverview
                    replays={replays}
                    analyses={analyses}
                    replay={activeReplay}
                    analysis={activeAnalysis}
                    discoveredVideos={discoveredVideos}
                    winnerCharId={winnerCharId}
                    winnerEntranceBg={winnerEntranceBg}
                    isSharedMode={Boolean(sharedView)}
                    focusEventId={focusEventId}
                    onClearFocusEvent={() => setFocusEventId(null)}
                    onOpenAutoImport={() => setDrawerOpen(true)}
                    onSelectMatch={(id) => {
                      setSharedView(null);
                      setSelectedMatchId(id);
                    }}
                    onTogglePerspective={() => {
                      setPerspectiveOverrides((prev) => {
                        const cur = prev[activeReplay.matchId] ?? activeReplay.playerSide;
                        return {
                          ...prev,
                          [activeReplay.matchId]: cur === 1 ? 2 : 1,
                        };
                      });
                    }}
                  />
                ) : (
                  <div className="mx-auto max-w-xl px-4 py-24 text-center">
                    <div className="border-2 border-[#111318] bg-[#FCFBF8]/92 px-6 py-8">
                      <h2 className="text-lg font-black text-[#111318]">暂无回放记录</h2>
                      <p className="mt-2 text-xs leading-relaxed text-[#4E5361]">
                        绑定本机路径自动扫描，或直接导入由 REFramework 导出的对局 JSON 文件开始复盘。
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => setDrawerOpen(true)}
                          className="bg-[#162246] px-4 py-2 text-xs font-bold text-white hover:bg-[#111318]"
                        >
                          自动识别本地路径
                        </button>
                        <label className="cursor-pointer bg-[#C62828] px-4 py-2 text-xs font-bold text-white hover:bg-[#A81E22]">
                          导入 JSON 回放
                          <input
                            type="file"
                            accept=".json,application/json"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files && e.target.files.length > 0) {
                                void handleUploadFiles(e.target.files);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {activeTab === 'habits' && (
              <CharacterHabitsView
                habits={habits}
                winnerEntranceBg={winnerEntranceBg}
                onJumpToEvent={handleJumpToEvent}
              />
            )}

            {activeTab === 'library' && (
              <MatchLibraryView
                replays={replays}
                analyses={analyses}
                onOpenMatch={(id) => {
                  setSharedView(null);
                  setSelectedMatchId(id);
                  setActiveTab('overview');
                }}
                onDeleteMatch={handleDeleteMatch}
                onUploadFiles={handleUploadFiles}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#D5CFC2] bg-[#EAE5DA]/85 px-4 py-2.5 text-center text-[11px] text-[#4E5361]">
        SF6Replay · 本地离线复盘
      </footer>
      </div>
    </div>
  );
}

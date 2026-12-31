import { useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  FolderPlus,
  RefreshCw,
  Terminal,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type { WatcherState } from '../storage/folderWatcher';
import type { AutoDetectSnapshot, RecorderStatus } from '../storage/localAutoImport';

interface AutoImportDrawerProps {
  open: boolean;
  onClose: () => void;
  autoSnapshot: AutoDetectSnapshot | null;
  scanning: boolean;
  errorMsg: string | null;
  watcherState: WatcherState;
  onRescanLocal: () => void;
  onConnectBridge: () => void;
  onAddCustomPath: (dirPath: string) => void;
  onRemoveCustomPath: (dirPath: string) => void;
  onBindBrowserFolder: () => void;
  onReconnectBrowserFolder: () => void;
  onDisconnectBrowserFolder: () => void;
  onUpdateRecorder?: (patch: {
    enabled?: boolean;
    preferredBackend?: 'auto' | 'obs' | 'ffmpeg';
    testObs?: boolean;
  }) => void;
}

export function AutoImportDrawer({
  open,
  onClose,
  autoSnapshot,
  scanning,
  errorMsg,
  watcherState,
  onRescanLocal,
  onConnectBridge,
  onAddCustomPath,
  onRemoveCustomPath,
  onBindBrowserFolder,
  onReconnectBrowserFolder,
  onDisconnectBrowserFolder,
  onUpdateRecorder,
}: AutoImportDrawerProps) {
  const [customInput, setCustomInput] = useState('');

  if (!open) return null;

  const existsCount = autoSnapshot?.detectedPaths.filter((p) => p.exists).length ?? 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const val = customInput.trim();
    if (!val) return;
    onAddCustomPath(val);
    setCustomInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0B0C10]/55" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col border-l-2 border-[#111318] bg-[#F4F1EA] text-[#111318]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#111318] bg-[#162246] px-5 py-3 text-white">
          <div>
            <h2 className="text-sm font-black tracking-wide">自动路径识别与文件导入</h2>
            <p className="telemetry-mono mt-0.5 text-[10px] text-[#CBD4E8]">
              自动扫描 SF6 回放 JSON 与本地真实录像并按时间配对
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-white/80 hover:text-white"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Section 0: Full-Auto Video Recorder (OBS / FFmpeg) */}
          {autoSnapshot?.connected && autoSnapshot.recorder && (() => {
            const rec: RecorderStatus = autoSnapshot.recorder;
            const backendLabel = rec.isRecording
              ? `录制中 · ${rec.activeBackend === 'obs' ? 'OBS' : 'FFmpeg'}`
              : !rec.enabled
              ? '已关闭'
              : rec.obsAvailable && rec.preferredBackend !== 'ffmpeg'
              ? '就绪 · OBS 已连接'
              : rec.preferredBackend === 'obs'
              ? '待机 · 请打开 OBS'
              : rec.ffmpegAvailable
              ? `就绪 · FFmpeg${rec.nvencAvailable ? ' (NVENC)' : ''}`
              : '未检测到录制工具';

            const badgeColor = rec.isRecording
              ? 'bg-[#C62828]'
              : !rec.enabled
              ? 'bg-[#767B8A]'
              : rec.obsAvailable && rec.preferredBackend !== 'ffmpeg'
              ? 'bg-[#1D7A52]'
              : rec.preferredBackend === 'obs'
              ? 'bg-[#B38222]'
              : rec.ffmpegAvailable
              ? 'bg-[#1D7A52]'
              : 'bg-[#767B8A]';

            return (
              <section className="space-y-2.5 border border-[#16181F] bg-[#FCFBF8] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-[#111318]">
                      回放视频自动联动录制
                    </span>
                    <span className={`px-1.5 py-0.5 text-[10px] font-bold text-white ${badgeColor}`}>
                      {backendLabel}
                    </span>
                  </div>
                  {onUpdateRecorder && (
                    <div className="flex items-center gap-1.5">
                      {rec.preferredBackend !== 'ffmpeg' && (
                        <button
                          type="button"
                          onClick={() => onUpdateRecorder({ testObs: true })}
                          className="border border-[#162246] bg-[#FCFBF8] px-2 py-1 text-[10px] font-bold text-[#162246] hover:bg-[#162246] hover:text-white"
                        >
                          检测 OBS
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onUpdateRecorder({ enabled: !rec.enabled })}
                        className={`px-2.5 py-1 text-[10px] font-bold ${
                          rec.enabled
                            ? 'border border-[#16181F] bg-[#EAE5DA] text-[#111318] hover:bg-[#111318] hover:text-white'
                            : 'bg-[#1D7A52] text-white hover:bg-[#15603F]'
                        }`}
                      >
                        {rec.enabled ? '停用' : '开启'}
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed text-[#4E5361]">
                  推荐 <strong>OBS WebSocket</strong>（原生支持 DX12 游戏采集，不黑屏）。打开 OBS 并确保场景里有「游戏采集」或「窗口采集 (WGC)」指向 Street Fighter 6，播回放时会自动启停录制并按对局 ID 归档配对。
                </p>

                {onUpdateRecorder && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="font-bold text-[#4E5361]">录制后端：</span>
                    {(['obs', 'auto', 'ffmpeg'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateRecorder({ preferredBackend: mode })}
                        className={`px-2 py-0.5 font-bold ${
                          rec.preferredBackend === mode
                            ? 'bg-[#162246] text-white'
                            : 'border border-[#B5AE9E] bg-[#F4F1EA] text-[#111318] hover:border-[#111318]'
                        }`}
                      >
                        {mode === 'obs'
                          ? 'OBS (推荐 DX12)'
                          : mode === 'auto'
                          ? '自动'
                          : 'FFmpeg'}
                      </button>
                    ))}
                  </div>
                )}

                <div className="telemetry-mono truncate text-[10px] text-[#767B8A]" title={rec.outputDir}>
                  输出目录：{rec.outputDir}
                </div>
                {rec.lastRecordedFile && (
                  <div className="telemetry-mono text-[10px] font-bold text-[#1D7A52]">
                    最近自动录制：{rec.lastRecordedFile}
                  </div>
                )}
                {rec.lastError && (
                  <div className="text-[10px] font-bold text-[#C62828]">{rec.lastError}</div>
                )}
              </section>
            );
          })()}

          {/* Section 1: Automatic Windows Path Scanner */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#111318] pb-1.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-[#111318]">
                  本机路径自动扫描
                </span>
                {autoSnapshot?.connected ? (
                  <span className="bg-[#1D7A52] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    已连接 · {existsCount} 目录
                  </span>
                ) : (
                  <span className="border border-[#767B8A] px-1.5 py-0.5 text-[10px] font-bold text-[#4E5361]">
                    未连接
                  </span>
                )}
              </div>

              {autoSnapshot?.connected ? (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={onRescanLocal}
                  className="flex items-center gap-1 bg-[#111318] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#C62828] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${scanning ? 'animate-spin' : ''}`} />
                  {scanning ? '扫描中' : '立即扫描'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onConnectBridge}
                  className="bg-[#162246] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#C62828]"
                >
                  连接本机服务
                </button>
              )}
            </div>

            {errorMsg && (
              <div className="border-l-[3px] border-[#C62828] bg-[#EAE3D2] px-3 py-2 text-xs text-[#C62828]">
                {errorMsg}
              </div>
            )}

            {autoSnapshot?.connected ? (
              <>
                <div className="divide-y divide-[#D5CFC2] border border-[#16181F] bg-[#FCFBF8]">
                  {autoSnapshot.detectedPaths.map((dp) => (
                    <div key={dp.path} className="flex items-start justify-between gap-2 px-3 py-2.5 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {dp.exists ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#1D7A52]" />
                          ) : (
                            <span className="h-2.5 w-2.5 shrink-0 border border-[#767B8A]" />
                          )}
                          <span className="font-bold text-[#111318]">{dp.label}</span>
                          {dp.exists && (
                            <span className="telemetry-mono text-[10px] text-[#4E5361]">
                              {dp.jsonCount ?? 0} JSON · {dp.videoCount ?? 0} 视频
                            </span>
                          )}
                        </div>
                        <div
                          className="telemetry-mono mt-0.5 truncate text-[10px] text-[#767B8A]"
                          title={dp.path}
                        >
                          {dp.path}
                        </div>
                      </div>
                      {dp.kind === 'custom' && (
                        <button
                          type="button"
                          onClick={() => onRemoveCustomPath(dp.path)}
                          title="移除自定义目录"
                          className="shrink-0 p-1 text-[#767B8A] hover:text-[#C62828]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Add custom directory */}
                <form onSubmit={handleAdd} className="flex gap-1.5">
                  <input
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="添加自定义路径，如 D:\OBS\SF6"
                    className="min-w-0 flex-1 border border-[#16181F] bg-[#FCFBF8] px-2.5 py-1.5 text-xs text-[#111318] placeholder:text-[#767B8A] focus:border-[#C62828] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex shrink-0 items-center gap-1 bg-[#111318] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#C62828]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    添加
                  </button>
                </form>

                {autoSnapshot.scannedAt && (
                  <div className="telemetry-mono text-[10px] text-[#767B8A]">
                    上次扫描：{new Date(autoSnapshot.scannedAt).toLocaleTimeString('zh-CN', { hour12: false })}
                    {' '}· 发现 {autoSnapshot.replays.length} 份回放 JSON，{autoSnapshot.videos.length} 个录像文件
                  </div>
                )}
              </>
            ) : (
              <div className="border border-dashed border-[#B5AE9E] bg-[#EAE5DA] p-3.5 text-xs text-[#353945]">
                <div className="flex items-center gap-1.5 font-bold text-[#111318]">
                  <Terminal className="h-3.5 w-3.5" />
                  静态部署下如需自动扫描本机 Steam / OBS 路径：
                </div>
                <pre className="telemetry-mono mt-2 bg-[#111318] px-2.5 py-1.5 text-[11px] text-[#F4DA9B]">
                  npm.cmd run bridge
                </pre>
                <p className="mt-1.5 text-[11px] text-[#4E5361]">
                  本地使用 <code className="telemetry-mono font-bold">npm.cmd run dev</code> 时已内置该服务，无需手动启动。
                </p>
              </div>
            )}
          </section>

          {/* Section 2: Pure-Browser Recursive Folder Watcher */}
          <section className="space-y-3 border-t border-[#D5CFC2] pt-5">
            <div className="flex items-center justify-between border-b border-[#111318] pb-1.5">
              <span className="text-xs font-black text-[#111318]">
                浏览器目录监听（递归扫描）
              </span>
              {watcherState.status === 'watching' && (
                <span className="bg-[#1D7A52] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  监听中
                </span>
              )}
            </div>

            <p className="text-xs leading-relaxed text-[#4E5361]">
              直接选择 <code className="telemetry-mono bg-[#EAE5DA] px-1">Street Fighter 6</code> 或{' '}
              <code className="telemetry-mono bg-[#EAE5DA] px-1">Videos</code> 根目录，浏览器会自动递归发现其中的回放 JSON 与{' '}
              <code className="telemetry-mono bg-[#EAE5DA] px-1">.mp4/.webm/.mov</code> 录像。
            </p>

            {watcherState.status === 'watching' && (
              <div className="flex items-center justify-between border border-[#1D7A52] bg-[#FCFBF8] px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-[#111318]">{watcherState.folderName}/</span>
                  <span className="telemetry-mono ml-2 text-[11px] text-[#4E5361]">
                    {watcherState.importedCount} 新导入 · {watcherState.videoCount} 视频
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDisconnectBrowserFolder}
                  className="flex items-center gap-1 text-[11px] font-bold text-[#C62828] hover:underline"
                >
                  <Unlink className="h-3 w-3" />
                  断开
                </button>
              </div>
            )}

            {watcherState.status === 'needs_reconnect' && (
              <button
                type="button"
                onClick={onReconnectBrowserFolder}
                className="flex w-full items-center justify-center gap-1.5 bg-[#B38222] px-3 py-2 text-xs font-bold text-white hover:bg-[#966A15]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                一键恢复「{watcherState.folderName}」监听
              </button>
            )}

            {watcherState.status !== 'unsupported' ? (
              <button
                type="button"
                onClick={onBindBrowserFolder}
                className="flex w-full items-center justify-center gap-1.5 border border-[#16181F] bg-[#FCFBF8] px-3 py-2 text-xs font-bold text-[#111318] hover:bg-[#111318] hover:text-white"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {watcherState.status === 'watching' ? '更换监听目录' : '选择目录（自动递归识别）'}
              </button>
            ) : (
              <div className="text-xs text-[#767B8A]">
                当前浏览器不支持 File System Access API，请使用 Chrome / Edge 或使用上方本机扫描服务。
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

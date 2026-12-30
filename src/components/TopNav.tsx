import { useRef } from 'react';
import { FolderSearch, RotateCcw, Upload } from 'lucide-react';
import type { WatcherState } from '../storage/folderWatcher';

export type NavTab = 'overview' | 'habits' | 'library';

interface TopNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  autoConnected: boolean;
  detectedDirCount: number;
  discoveredVideoCount: number;
  watcherState: WatcherState;
  onOpenAutoImport: () => void;
  onUploadFiles: (files: FileList) => void;
  onResetDemos: () => void;
  lastToast?: string | null;
  replayCount: number;
  isSharedMode: boolean;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'overview', label: '复盘' },
  { id: 'habits', label: '习惯' },
  { id: 'library', label: '记录' },
];

export function TopNav({
  activeTab,
  onChangeTab,
  autoConnected,
  detectedDirCount,
  discoveredVideoCount,
  watcherState,
  onOpenAutoImport,
  onUploadFiles,
  onResetDemos,
  lastToast,
  replayCount,
  isSharedMode,
}: TopNavProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const isActiveSync = autoConnected || watcherState.status === 'watching';
  const syncLabel = autoConnected
    ? `自动识别 ${detectedDirCount}${discoveredVideoCount > 0 ? `/${discoveredVideoCount}` : ''}`
    : watcherState.status === 'watching'
    ? `监听 ${watcherState.folderName}/`
    : watcherState.status === 'needs_reconnect'
    ? '恢复监听'
    : '自动导入';

  return (
    <header className="sticky top-0 z-30 border-b border-white/15 bg-[#111A36]">
      <div className="mx-auto flex h-11 max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-6">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2">
          <span className="telemetry-mono bg-[#C62828] px-1.5 py-0.5 text-[11px] font-black tracking-wider text-white">
            SF6
          </span>
          <span className="telemetry-mono text-sm font-black tracking-tight text-white">
            SF6Replay
          </span>
          {isSharedMode && (
            <span className="bg-[#B38222] px-1.5 py-0.5 text-[10px] font-bold text-white">
              分享
            </span>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex h-full items-center gap-1 sm:gap-5">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`relative flex h-full items-center px-2 text-xs font-bold sm:px-1 sm:text-[13px] ${
                  active ? 'text-white' : 'text-[#A8B3CF] hover:text-white'
                }`}
              >
                <span>
                  {item.label}
                  {item.id === 'library' && (
                    <span className="telemetry-mono ml-1 text-[11px] opacity-75">
                      ({replayCount})
                    </span>
                  )}
                </span>
                {active && (
                  <span className="absolute right-0 bottom-0 left-0 h-[3px] bg-[#E03A3E]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenAutoImport}
            className={`flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold ${
              isActiveSync
                ? 'border-[#4EA87E] bg-[#1D7A52]/30 text-[#C8F5DD] hover:bg-[#1D7A52]/45'
                : watcherState.status === 'needs_reconnect'
                ? 'border-[#D4A645] text-[#F4DA9B] hover:bg-white/10'
                : 'border-white/30 text-white hover:bg-white/10'
            }`}
          >
            <FolderSearch className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{syncLabel}</span>
          </button>

          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex items-center gap-1 border border-white/25 px-2.5 py-1 text-[11px] font-semibold text-[#DCE3F2] hover:bg-white/10 hover:text-white"
          >
            <Upload className="h-3 w-3" />
            <span className="hidden md:inline">导入</span>
          </button>

          <button
            type="button"
            onClick={onResetDemos}
            title="重载示范数据"
            className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#A8B3CF] hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden xl:inline">示范</span>
          </button>
        </div>
      </div>

      {lastToast && (
        <div className="border-t border-[#16181F] bg-[#EAE3D2] px-4 py-1.5 text-center text-xs font-bold text-[#111318]">
          {lastToast}
        </div>
      )}
    </header>
  );
}

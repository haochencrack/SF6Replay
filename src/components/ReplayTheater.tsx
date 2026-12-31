import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Crosshair,
  Eraser,
  Film,
  MoveUpRight,
  Pause,
  Pencil,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  StickyNote,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getEventTypeMeta } from '../engine/analyzer';
import type { VideoCandidate } from '../engine/mediaMatcher';
import type {
  AnalysisEvent,
  AnalysisEventType,
  FighterFrameState,
  FrameNote,
  FrameSnapshot,
} from '../types/replay';
import { TelestratorOverlay, type Stroke, type TelestratorTool } from './TelestratorOverlay';

export type EventFilterKey = 'all' | 'frame_trap' | 'fake_gap' | 'punish' | 'anti_air' | 'di_shimmy';

interface ReplayTheaterProps {
  roundNumber: number;
  roundFrames: FrameSnapshot[];
  currentFrameIdx: number;
  isPlaying: boolean;
  playbackSpeed: number;
  autoPauseOnMistake: boolean;
  isMuted: boolean;
  roundEvents: AnalysisEvent[];
  filteredEvents: AnalysisEvent[];
  eventFilter: EventFilterKey;
  roundNotes: FrameNote[];
  activeEvent: AnalysisEvent | null;
  selectedEvent: AnalysisEvent | null;
  perspectiveSide: 1 | 2;
  p1Label: string;
  p2Label: string;
  posterBg: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoUrl: string | null;
  videoName: string | null;
  videoMatchHint?: string | null;
  discoveredVideos?: VideoCandidate[];
  videoOffsetSec: number;
  loopA: number | null;
  loopB: number | null;
  onTogglePlay: () => void;
  onSeekFrameIdx: (idx: number) => void;
  onStepFrame: (delta: number) => void;
  onSetSpeed: (speed: number) => void;
  onToggleAutoPause: () => void;
  onToggleMute: () => void;
  onRewindTwoSeconds: () => void;
  onPrevEvent: () => void;
  onNextEvent: () => void;
  onSelectEvent: (ev: AnalysisEvent) => void;
  onSelectNote: (note: FrameNote) => void;
  onSetEventFilter: (filter: EventFilterKey) => void;
  onQuickAddNote: () => void;
  onAttachVideo: (file: File) => void;
  onSelectDiscoveredVideo?: (video: VideoCandidate) => void;
  onOpenAutoImport?: () => void;
  onClearVideo: () => void;
  onAdjustVideoOffset: (deltaSec: number) => void;
  onCalibrateVideoToEvent: () => void;
  onSetLoopA: () => void;
  onSetLoopB: () => void;
  onClearLoop: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5];

const FILTER_OPTIONS: Array<{ key: EventFilterKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'frame_trap', label: '帧陷阱' },
  { key: 'fake_gap', label: '伪连' },
  { key: 'punish', label: '确反' },
  { key: 'anti_air', label: '防空' },
  { key: 'di_shimmy', label: 'DI/垫步' },
];

const DRAW_COLORS = ['#E63946', '#F2C45A', '#38BDF8'];

export function matchesEventFilter(type: AnalysisEventType, filter: EventFilterKey): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'frame_trap':
      return type === 'frame_trap_caught';
    case 'fake_gap':
      return type === 'fake_blockstring_gap';
    case 'punish':
      return type === 'missed_punish' || type === 'suboptimal_punish';
    case 'anti_air':
      return type === 'anti_air_miss';
    case 'di_shimmy':
      return type === 'di_unreacted' || type === 'shimmy_punished';
  }
}

function getStateColor(fighter: FighterFrameState): { bg: string; label: string } {
  if (fighter.hitResult === 'counter') return { bg: '#E9A825', label: '打康 Counter' };
  if (fighter.hitResult === 'punish_counter') return { bg: '#D8437F', label: '确反 Punish Counter' };
  switch (fighter.state) {
    case 'startup':
      return { bg: '#00B4D8', label: '发生 Startup' };
    case 'active':
      return { bg: '#E63946', label: '持续 Active' };
    case 'recovery':
      return { bg: '#3A7CA5', label: '收招 Recovery' };
    case 'blockstun':
      return { bg: '#7A8499', label: '防御硬直' };
    case 'hitstun':
    case 'knockdown':
      return { bg: '#C47D1D', label: '受击/倒地' };
    case 'di':
      return { bg: '#8B5CF6', label: 'DI' };
    case 'throw':
      return { bg: '#20A38D', label: '投技' };
    case 'jump':
      return { bg: '#7CB342', label: '空中' };
    case 'drive_rush':
      return { bg: '#22A86B', label: '绿冲' };
    case 'parry':
      return { bg: '#4FC3F7', label: '招架' };
    default:
      return { bg: '#23262F', label: '待机' };
  }
}

function formatTimecode(frame: number): string {
  const sec = frame / 60;
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(Math.floor(sec % 60)).padStart(2, '0');
  const cc = String(Math.floor((sec % 1) * 100)).padStart(2, '0');
  return `${mm}:${ss}.${cc}`;
}

export function ReplayTheater({
  roundNumber,
  roundFrames,
  currentFrameIdx,
  isPlaying,
  playbackSpeed,
  autoPauseOnMistake,
  isMuted,
  roundEvents,
  filteredEvents,
  eventFilter,
  roundNotes,
  activeEvent,
  selectedEvent,
  perspectiveSide,
  p1Label,
  p2Label,
  posterBg,
  videoRef,
  videoUrl,
  videoName,
  videoMatchHint,
  discoveredVideos = [],
  videoOffsetSec,
  loopA,
  loopB,
  onTogglePlay,
  onSeekFrameIdx,
  onStepFrame,
  onSetSpeed,
  onToggleAutoPause,
  onToggleMute,
  onRewindTwoSeconds,
  onPrevEvent,
  onNextEvent,
  onSelectEvent,
  onSelectNote,
  onSetEventFilter,
  onQuickAddNote,
  onAttachVideo,
  onSelectDiscoveredVideo,
  onOpenAutoImport,
  onClearVideo,
  onAdjustVideoOffset,
  onCalibrateVideoToEvent,
  onSetLoopA,
  onSetLoopB,
  onClearLoop,
}: ReplayTheaterProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [draggingVideo, setDraggingVideo] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [copiedTs, setCopiedTs] = useState(false);

  // Telestrator state (kept local to player viewport)
  const [drawTool, setDrawTool] = useState<TelestratorTool>('none');
  const [drawColor, setDrawColor] = useState<string>(DRAW_COLORS[0]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);

  const safeIdx = Math.max(0, Math.min(roundFrames.length - 1, currentFrameIdx));
  const currentSnap = roundFrames[safeIdx] ?? null;
  const totalFrames = roundFrames[roundFrames.length - 1]?.frame ?? roundFrames.length;
  const curFrameNum = currentSnap?.frame ?? 0;

  // Rolling 54-frame SF6 Frame Meter window
  const meterWindow = useMemo(() => {
    if (!roundFrames.length) return [];
    const halfBefore = 26;
    const halfAfter = 28;
    const start = Math.max(0, safeIdx - halfBefore);
    const end = Math.min(roundFrames.length, start + halfBefore + halfAfter);
    const adjustedStart = Math.max(0, end - (halfBefore + halfAfter));
    return roundFrames.slice(adjustedStart, end);
  }, [roundFrames, safeIdx]);

  const inspectedSnap =
    hoveredIdx !== null && meterWindow[hoveredIdx] ? meterWindow[hoveredIdx] : currentSnap;
  const activeCoordScale = inspectedSnap
    ? Math.abs(inspectedSnap.p1.x) > 15 ||
      Math.abs(inspectedSnap.p2.x) > 15 ||
      Math.abs(inspectedSnap.p1.x - inspectedSnap.p2.x) > 15 ||
      Math.abs(inspectedSnap.p1.y) > 10 ||
      Math.abs(inspectedSnap.p2.y) > 10
      ? 0.01
      : 1
    : 1;
  const activeDist = inspectedSnap
    ? (Math.abs(inspectedSnap.p1.x - inspectedSnap.p2.x) * activeCoordScale).toFixed(2)
    : '0.00';

  const frameToPct = (frameNum: number) => {
    if (roundFrames.length <= 1) return 0;
    const idx = roundFrames.findIndex((f) => f.frame >= frameNum);
    if (idx < 0) return frameNum <= roundFrames[0].frame ? 0 : 100;
    return (idx / (roundFrames.length - 1)) * 100;
  };

  const progressPct = roundFrames.length > 1 ? (safeIdx / (roundFrames.length - 1)) * 100 : 0;
  const hasLoop = loopA !== null && loopB !== null && loopB > loopA;
  const loopLeftPct = hasLoop ? frameToPct(loopA) : 0;
  const loopWidthPct = hasLoop ? Math.max(1, frameToPct(loopB) - loopLeftPct) : 0;

  const copyTimestamp = async () => {
    const target = activeEvent ?? selectedEvent;
    const text = target
      ? `${target.timeLabel} (F${target.frame}) · ${target.title}`
      : `R${roundNumber} ${formatTimecode(curFrameNum)} (F${curFrameNum})`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    setCopiedTs(true);
    window.setTimeout(() => setCopiedTs(false), 1500);
  };

  const handleDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    setDraggingVideo(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onAttachVideo(file);
    }
  };

  return (
    <div className="min-w-0 space-y-2.5">
      {/* Real Video Viewport (drag & drop .mp4 / .webm / .mov) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingVideo(true);
        }}
        onDragLeave={() => setDraggingVideo(false)}
        onDrop={handleDropFile}
        className={`relative aspect-video w-full overflow-hidden border-2 bg-[#0B0C10] ${
          draggingVideo ? 'border-[#E9A825]' : 'border-[#111318]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              onAttachVideo(f);
              e.target.value = '';
            }
          }}
        />

        {videoUrl ? (
          <>
            <video
              ref={videoRef}
              src={videoUrl}
              muted={isMuted}
              playsInline
              onClick={() => {
                if (drawTool === 'none') onTogglePlay();
              }}
              className="h-full w-full cursor-pointer object-contain"
            />
            <TelestratorOverlay
              tool={drawTool}
              color={drawColor}
              strokes={strokes}
              onAddStroke={(s) => setStrokes((prev) => [...prev, s])}
            />
            {/* Floating mistake overlay when paused/passing a mistake */}
            {activeEvent && (
              <div className="pointer-events-none absolute right-0 bottom-0 left-0 z-10 flex items-center justify-between gap-3 bg-[#111318]/90 px-3.5 py-2 text-white">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="shrink-0 px-1.5 py-0.5 text-[10px] font-black text-white"
                    style={{ backgroundColor: getEventTypeMeta(activeEvent.type).color }}
                  >
                    {getEventTypeMeta(activeEvent.type).shortLabel}
                  </span>
                  <span className="truncate text-xs font-bold">
                    {activeEvent.title} · {activeEvent.opponentSequence}
                  </span>
                </div>
                <span className="telemetry-mono shrink-0 text-[11px] font-bold text-[#F2C45A]">
                  {isPlaying ? '实时播报' : '已暂停'}
                </span>
              </div>
            )}
          </>
        ) : (
          /* Clean cinema drop-stage using winning character's entrance artwork */
          <div className="relative flex h-full w-full items-center justify-center">
            <img
              key={posterBg}
              src={posterBg}
              alt="Winner Character Entrance"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_20%] opacity-65 transition-opacity duration-500"
            />
            <div className="pointer-events-none absolute inset-0 bg-[#0B0C10]/52" />

            <div className="relative z-10 flex max-w-md flex-col items-center px-6 text-center text-white">
              <div className="flex h-11 w-11 items-center justify-center border border-white/30 bg-[#162246]/90">
                <Film className="h-5 w-5 text-[#F2C45A]" />
              </div>
              <h2 className="mt-3 text-base font-black tracking-tight">
                拖入本局录像 (.mp4 / .webm / .mov)
              </h2>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 bg-[#C62828] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#A81E22]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  选择录像
                </button>
                {onOpenAutoImport && (
                  <button
                    type="button"
                    onClick={onOpenAutoImport}
                    className="border border-white/35 bg-[#162246]/90 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15"
                  >
                    扫描路径
                  </button>
                )}
              </div>

              {discoveredVideos.length > 0 && onSelectDiscoveredVideo && (
                <div className="mt-4 w-full border-t border-white/20 pt-3">
                  <div className="mb-1.5 text-[10px] font-bold text-[#F2C45A]">
                    已发现本地录像：
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {discoveredVideos.slice(0, 4).map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => onSelectDiscoveredVideo(v)}
                        className="telemetry-mono max-w-[200px] truncate border border-white/25 bg-[#111318]/85 px-2 py-1 text-[10px] text-[#EAE5DA] hover:border-[#DCA942] hover:text-white"
                        title={`${v.folderLabel} · ${v.name}`}
                      >
                        {v.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="telemetry-mono mt-3 text-[11px] text-[#9AA7C8]">
                {roundEvents.length} 处失误 · F{curFrameNum}/{totalFrames}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Primary NLE Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#111318] bg-[#EAE5DA] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex items-center gap-1 bg-[#111318] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#C62828]"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? '暂停' : '播放'}
          </button>

          <button
            type="button"
            onClick={onRewindTwoSeconds}
            title="回到当前节点前 2 秒播放"
            className="flex items-center gap-1 border border-[#16181F] bg-[#FCFBF8] px-2 py-1 text-[11px] font-bold text-[#111318] hover:bg-[#111318] hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            前2s
          </button>

          <div className="flex items-center border border-[#16181F] bg-[#FCFBF8]">
            <button
              type="button"
              onClick={() => onStepFrame(-1)}
              title="上一帧 (← / ,)"
              className="border-r border-[#D5CFC2] px-1.5 py-1 text-[#111318] hover:bg-[#111318] hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="telemetry-mono px-1.5 text-[10px] font-bold text-[#4E5361]">1F</span>
            <button
              type="button"
              onClick={() => onStepFrame(1)}
              title="下一帧 (→ / .)"
              className="border-l border-[#D5CFC2] px-1.5 py-1 text-[#111318] hover:bg-[#111318] hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center border border-[#16181F] bg-[#FCFBF8]">
            <button
              type="button"
              onClick={onPrevEvent}
              title="上一失误 ([)"
              className="border-r border-[#D5CFC2] px-1.5 py-1 text-[#111318] hover:bg-[#111318] hover:text-white"
            >
              <SkipBack className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onNextEvent}
              title="下一失误 (])"
              className="px-1.5 py-1 text-[#111318] hover:bg-[#111318] hover:text-white"
            >
              <SkipForward className="h-3 w-3" />
            </button>
          </div>

          <span className="telemetry-mono ml-1 text-[11px] font-bold text-[#111318]">
            {formatTimecode(curFrameNum)} · F{curFrameNum}/{totalFrames}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Speed */}
          <div className="flex items-center border border-[#16181F] bg-[#FCFBF8]">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onSetSpeed(sp)}
                className={`telemetry-mono px-1.5 py-1 text-[10px] font-bold ${
                  playbackSpeed === sp
                    ? 'bg-[#162246] text-white'
                    : 'text-[#111318] hover:bg-[#EAE5DA]'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>

          {/* A-B Loop */}
          <div className="flex items-center border border-[#16181F] bg-[#FCFBF8]">
            <button
              type="button"
              onClick={onSetLoopA}
              title="将当前帧设为循环起点 A"
              className={`telemetry-mono border-r border-[#D5CFC2] px-1.5 py-1 text-[10px] font-bold ${
                loopA !== null ? 'bg-[#B38222] text-white' : 'text-[#111318] hover:bg-[#EAE5DA]'
              }`}
            >
              A{loopA !== null ? `:${loopA}` : ''}
            </button>
            <button
              type="button"
              onClick={onSetLoopB}
              title="将当前帧设为循环终点 B"
              className={`telemetry-mono px-1.5 py-1 text-[10px] font-bold ${
                loopB !== null ? 'bg-[#B38222] text-white' : 'text-[#111318] hover:bg-[#EAE5DA]'
              }`}
            >
              B{loopB !== null ? `:${loopB}` : ''}
            </button>
            {hasLoop && (
              <button
                type="button"
                onClick={onClearLoop}
                title="清除 A-B 循环"
                className="border-l border-[#D5CFC2] px-1.5 py-1 text-[#C62828] hover:bg-[#EAE5DA]"
              >
                <Repeat className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Auto-pause toggle */}
          <button
            type="button"
            onClick={onToggleAutoPause}
            className={`border px-2 py-1 text-[10px] font-bold ${
              autoPauseOnMistake
                ? 'border-[#C62828] bg-[#C62828] text-white'
                : 'border-[#16181F] bg-[#FCFBF8] text-[#111318]'
            }`}
          >
            失误暂停
          </button>

          {videoUrl && (
            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted ? '取消静音' : '静音'}
              className="border border-[#16181F] bg-[#FCFBF8] p-1 text-[#111318] hover:bg-[#EAE5DA]"
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 border border-[#16181F] bg-[#FCFBF8] px-2 py-1 text-[10px] font-bold text-[#111318] hover:bg-[#111318] hover:text-white"
          >
            <Upload className="h-3 w-3" />
            {videoUrl ? '换录像' : '挂载录像'}
          </button>
        </div>
      </div>

      {/* Telestrator & Video Sync Strip (shown only when a real video is mounted) */}
      {videoUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 font-bold text-[#4E5361]">标注：</span>
            {[
              { tool: 'pen' as const, icon: Pencil, label: '画笔' },
              { tool: 'arrow' as const, icon: MoveUpRight, label: '箭头' },
              { tool: 'circle' as const, icon: Circle, label: '圆圈' },
            ].map((item) => {
              const Icon = item.icon;
              const active = drawTool === item.tool;
              return (
                <button
                  key={item.tool}
                  type="button"
                  onClick={() => setDrawTool(active ? 'none' : item.tool)}
                  className={`flex items-center gap-1 border px-2 py-0.5 font-bold ${
                    active
                      ? 'border-[#111318] bg-[#111318] text-white'
                      : 'border-[#C9C2B2] bg-[#FCFBF8] text-[#111318] hover:border-[#111318]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {item.label}
                </button>
              );
            })}
            <div className="mx-1 flex items-center gap-1">
              {DRAW_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`画笔颜色 ${c}`}
                  onClick={() => setDrawColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-3.5 w-3.5 ${
                    drawColor === c ? 'ring-2 ring-[#111318] ring-offset-1 ring-offset-[#F4F1EA]' : ''
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              title="撤销"
              className="border border-[#C9C2B2] bg-[#FCFBF8] p-1 text-[#111318] disabled:opacity-35"
            >
              <Undo2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => setStrokes([])}
              title="清空"
              className="border border-[#C9C2B2] bg-[#FCFBF8] p-1 text-[#111318] disabled:opacity-35"
            >
              <Eraser className="h-3 w-3" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border border-[#16181F] bg-[#FCFBF8] px-2 py-0.5">
            <span className="max-w-[140px] truncate font-semibold text-[#162246]" title={videoName ?? ''}>
              {videoName}
            </span>
            {videoMatchHint && (
              <span className="bg-[#1D7A52] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {videoMatchHint}
              </span>
            )}
            <button
              type="button"
              onClick={onCalibrateVideoToEvent}
              title="将当前视频画面时间点对齐到选中的失误帧"
              className="flex items-center gap-1 bg-[#162246] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#C62828]"
            >
              <Crosshair className="h-3 w-3" />
              对齐此帧
            </button>
            <button
              type="button"
              onClick={() => onAdjustVideoOffset(-0.1)}
              className="telemetry-mono border border-[#C9C2B2] px-1 hover:border-[#111318]"
            >
              -0.1s
            </button>
            <span className="telemetry-mono font-bold text-[#C62828]">
              {videoOffsetSec >= 0 ? `+${videoOffsetSec.toFixed(1)}s` : `${videoOffsetSec.toFixed(1)}s`}
            </span>
            <button
              type="button"
              onClick={() => onAdjustVideoOffset(0.1)}
              className="telemetry-mono border border-[#C9C2B2] px-1 hover:border-[#111318]"
            >
              +0.1s
            </button>
            <button
              type="button"
              onClick={onClearVideo}
              title="移除录像"
              className="text-[#C62828] hover:opacity-75"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* 3-Track Pro Timeline (Event Track + Notes Track + 60FPS Frame Meter) */}
      <div className="space-y-2 border-t border-[#111318] pt-2.5">
        {/* Track Filters & Quick Note */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {FILTER_OPTIONS.map((f) => {
              const active = eventFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => onSetEventFilter(f.key)}
                  className={`px-2 py-0.5 text-[10px] font-bold ${
                    active
                      ? 'bg-[#111318] text-white'
                      : 'border border-[#C9C2B2] bg-[#FCFBF8] text-[#4E5361] hover:border-[#111318] hover:text-[#111318]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={copyTimestamp}
              title="复制 Replay Takeover 跳转时间戳"
              className="telemetry-mono flex items-center gap-1 border border-[#C9C2B2] bg-[#FCFBF8] px-2 py-0.5 text-[10px] font-bold text-[#111318] hover:border-[#111318]"
            >
              {copiedTs ? <Check className="h-3 w-3 text-[#1D7A52]" /> : <Copy className="h-3 w-3" />}
              {copiedTs ? '已复制' : '定位'}
            </button>
            <button
              type="button"
              onClick={onQuickAddNote}
              className="flex items-center gap-1 border border-[#B38222] bg-[#FCFBF8] px-2 py-0.5 text-[10px] font-bold text-[#966A15] hover:bg-[#B38222] hover:text-white"
            >
              <StickyNote className="h-3 w-3" />
              记笔记 (N)
            </button>
          </div>
        </div>

        {/* Stacked Tracks 1 & 2 */}
        <div className="space-y-1 bg-[#EAE5DA] p-2">
          {/* Track 1: Automated Mistake Events */}
          <div className="flex items-center gap-2">
            <span className="w-10 shrink-0 text-[10px] font-bold text-[#4E5361]">事件</span>
            <div className="relative h-5 flex-1 bg-[#D8D1C2]">
              {hasLoop && (
                <div
                  className="pointer-events-none absolute inset-y-0 bg-[#B38222]/30 border-x-2 border-[#B38222]"
                  style={{ left: `${loopLeftPct}%`, width: `${loopWidthPct}%` }}
                />
              )}
              {filteredEvents.map((ev) => {
                const pct = frameToPct(ev.frame);
                const meta = getEventTypeMeta(ev.type);
                const isSel = activeEvent?.id === ev.id || selectedEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    style={{ left: `${pct}%`, backgroundColor: meta.color }}
                    title={`${ev.timeLabel} · ${ev.title}`}
                    className={`absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 ${
                      isSel ? 'h-5 w-3 ring-2 ring-[#111318]' : 'h-4 w-2 opacity-90 hover:scale-125'
                    }`}
                  />
                );
              })}
              <input
                type="range"
                min={0}
                max={Math.max(0, roundFrames.length - 1)}
                value={safeIdx}
                onChange={(e) => onSeekFrameIdx(Number(e.target.value))}
                aria-label="事件轨进度"
                className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
              />
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] -translate-x-1/2 bg-[#111318]"
                style={{ left: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Track 2: User Pinned Frame Notes (hidden when empty) */}
          {roundNotes.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="w-10 shrink-0 text-[10px] font-bold text-[#4E5361]">
                笔记({roundNotes.length})
              </span>
              <div className="relative h-3.5 flex-1 bg-[#DED8CA]">
                {roundNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onSelectNote(n)}
                    style={{ left: `${frameToPct(n.frame)}%` }}
                    title={`F${n.frame}: ${n.text}`}
                    className="absolute top-1/2 z-10 h-3 w-2.5 -translate-x-1/2 -translate-y-1/2 bg-[#B38222] hover:bg-[#111318]"
                  />
                ))}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-[#111318]"
                  style={{ left: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Track 3: Pitch-Black Rolling 60FPS Frame Meter */}
        <div className="overflow-x-auto bg-[#111318] p-2.5 text-white">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#BFC5D4]">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">60FPS 帧数轨</span>
              {activeEvent?.gapFrames !== undefined && (
                <span className="telemetry-mono bg-[#B38222] px-1.5 py-0.5 font-bold text-white">
                  空隙 {activeEvent.gapFrames}F
                </span>
              )}
              {activeEvent?.frameAdvAtMoment !== undefined && (
                <span className="telemetry-mono border border-white/25 px-1.5 py-0.5 font-bold text-white">
                  帧差 {activeEvent.frameAdvAtMoment >= 0 ? `+${activeEvent.frameAdvAtMoment}` : activeEvent.frameAdvAtMoment}F
                </span>
              )}
            </div>
            <span className="telemetry-mono">
              间距 <strong className="text-white">{activeDist}m</strong>
              {inspectedSnap && (
                <>
                  {' '}· <strong className="text-[#E9A825]">F{inspectedSnap.frame}</strong>
                </>
              )}
            </span>
          </div>

          <div className="min-w-[520px] space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 truncate text-[10px] font-bold text-[#EAE5DA]">
                {p1Label}
                {perspectiveSide === 1 ? '*' : ''}
              </span>
              <div
                className="grid flex-1 gap-[2px]"
                style={{ gridTemplateColumns: `repeat(${Math.max(meterWindow.length, 1)}, minmax(0, 1fr))` }}
              >
                {meterWindow.map((snap, idx) => {
                  const st = getStateColor(snap.p1);
                  const isPlayhead = curFrameNum === snap.frame;
                  return (
                    <button
                      key={`p1-${snap.frame}`}
                      type="button"
                      onClick={() => {
                        const target = roundFrames.findIndex((f) => f.frame === snap.frame);
                        if (target >= 0) onSeekFrameIdx(target);
                      }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      style={{ backgroundColor: st.bg }}
                      title={`F${snap.frame} | ${p1Label}: ${snap.p1.moveName} (${st.label})`}
                      className={`h-5 ${isPlayhead ? 'z-10 ring-2 ring-white' : ''}`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 truncate text-[10px] font-bold text-[#EAE5DA]">
                {p2Label}
                {perspectiveSide === 2 ? '*' : ''}
              </span>
              <div
                className="grid flex-1 gap-[2px]"
                style={{ gridTemplateColumns: `repeat(${Math.max(meterWindow.length, 1)}, minmax(0, 1fr))` }}
              >
                {meterWindow.map((snap, idx) => {
                  const st = getStateColor(snap.p2);
                  const isPlayhead = curFrameNum === snap.frame;
                  return (
                    <button
                      key={`p2-${snap.frame}`}
                      type="button"
                      onClick={() => {
                        const target = roundFrames.findIndex((f) => f.frame === snap.frame);
                        if (target >= 0) onSeekFrameIdx(target);
                      }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      style={{ backgroundColor: st.bg }}
                      title={`F${snap.frame} | ${p2Label}: ${snap.p2.moveName} (${st.label})`}
                      className={`h-5 ${isPlayhead ? 'z-10 ring-2 ring-white' : ''}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

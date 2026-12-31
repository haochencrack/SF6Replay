import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Check, Link2 } from 'lucide-react';
import { getCharacter } from '../data/characters';
import { matchVideoForReplay, type VideoCandidate } from '../engine/mediaMatcher';
import {
  calibrateVideoOffset,
  findActiveEventAtFrame,
  findCrossedMistakeEvent,
  findNextMistakeEvent,
  findPrevMistakeEvent,
  frameToVideoTime,
  getRoundEvents,
  shouldLoopBack,
  videoTimeToFrame,
} from '../engine/playbackSync';
import { buildShareUrl } from '../engine/shareCodec';
import { getMatchNotes, saveMatchNotes } from '../storage/db';
import type { AnalysisEvent, FrameNote, MatchAnalysis, ReplayRecord } from '../types/replay';
import { LiveCoachPanel, type InspectorTab } from './LiveCoachPanel';
import {
  matchesEventFilter,
  ReplayTheater,
  type EventFilterKey,
} from './ReplayTheater';

interface MatchOverviewProps {
  replays: ReplayRecord[];
  analyses: Map<string, MatchAnalysis>;
  replay: ReplayRecord;
  analysis: MatchAnalysis;
  discoveredVideos: VideoCandidate[];
  winnerCharId: string;
  winnerEntranceBg: string;
  onSelectMatch: (matchId: string) => void;
  onTogglePerspective: () => void;
  onOpenAutoImport: () => void;
  focusEventId?: string | null;
  onClearFocusEvent?: () => void;
  isSharedMode?: boolean;
}

export function MatchOverview({
  replays,
  analyses,
  replay,
  analysis,
  discoveredVideos,
  winnerCharId,
  winnerEntranceBg,
  onSelectMatch,
  onTogglePerspective,
  onOpenAutoImport,
  focusEventId,
  onClearFocusEvent,
  isSharedMode = false,
}: MatchOverviewProps) {
  const [selectedRound, setSelectedRound] = useState<number>(1);
  const [currentFrameIdx, setCurrentFrameIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [autoPauseOnMistake, setAutoPauseOnMistake] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState<EventFilterKey>('all');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('solution');
  const [focusNoteTrigger, setFocusNoteTrigger] = useState<number>(0);
  const [copiedShare, setCopiedShare] = useState(false);

  // A-B Loop
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  // Real local video playback (auto-paired or manual)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string | null>(null);
  const [videoIsBlob, setVideoIsBlob] = useState<boolean>(false);
  const [videoMatchHint, setVideoMatchHint] = useState<string | null>(null);
  const [manualVideoMatchId, setManualVideoMatchId] = useState<string | null>(null);
  const [videoOffsetSec, setVideoOffsetSec] = useState<number>(0);

  // Personal pinned frame notes stored in IndexedDB
  const [notes, setNotes] = useState<FrameNote[]>([]);

  const ignoreAutoPauseEventIdRef = useRef<string | null>(null);
  const frameAccumRef = useRef<number>(0);
  const prevIdxRef = useRef<number>(0);

  // Revoke blob object URL cleanly (never revoke HTTP stream URLs)
  useEffect(() => {
    return () => {
      if (videoUrl && videoIsBlob) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl, videoIsBlob]);

  // Automatic Replay JSON <-> Real Video pairing
  useEffect(() => {
    if (manualVideoMatchId === replay.matchId) return;
    const match = matchVideoForReplay(replay, discoveredVideos);
    if (!match) return;
    if (match.video.name === videoName) return;

    if (match.video.streamUrl) {
      if (videoUrl && videoIsBlob) URL.revokeObjectURL(videoUrl);
      setVideoUrl(match.video.streamUrl);
      setVideoIsBlob(false);
      setVideoName(match.video.name);
      setVideoOffsetSec(0);
      setVideoMatchHint(
        match.confidence === 'exact'
          ? '已自动精确配对'
          : `已按时间自动配对 (Δ${match.deltaSec}s)`
      );
    } else if (match.video.file) {
      if (videoUrl && videoIsBlob) URL.revokeObjectURL(videoUrl);
      setVideoUrl(URL.createObjectURL(match.video.file));
      setVideoIsBlob(true);
      setVideoName(match.video.name);
      setVideoOffsetSec(0);
      setVideoMatchHint(
        match.confidence === 'exact'
          ? '已自动精确配对'
          : `已按时间自动配对 (Δ${match.deltaSec}s)`
      );
    }
  }, [replay.matchId, discoveredVideos, manualVideoMatchId]);

  // Load persisted notes per match
  useEffect(() => {
    let active = true;
    void getMatchNotes(replay.matchId).then((loaded) => {
      if (active) setNotes(loaded);
    });
    return () => {
      active = false;
    };
  }, [replay.matchId]);

  // Reset round/frame on match / perspective / focus jump
  useEffect(() => {
    setIsPlaying(false);
    setLoopA(null);
    setLoopB(null);
    frameAccumRef.current = 0;

    if (focusEventId) {
      const target = analysis.events.find((e) => e.id === focusEventId);
      if (target) {
        setSelectedRound(target.roundNumber);
        setSelectedEventId(target.id);
        setInspectorTab('solution');
        const rFrames =
          replay.rounds.find((r) => r.roundNumber === target.roundNumber)?.frames ??
          target.localFrames ??
          [];
        const idx = Math.max(0, rFrames.findIndex((f) => f.frame >= target.frame));
        setCurrentFrameIdx(idx);
        prevIdxRef.current = idx;
        ignoreAutoPauseEventIdRef.current = target.id;
        onClearFocusEvent?.();
        return;
      }
    }

    const firstEvent = analysis.events[0];
    const defaultRound = firstEvent?.roundNumber ?? replay.rounds[0]?.roundNumber ?? 1;
    setSelectedRound(defaultRound);
    setSelectedEventId(firstEvent?.id ?? null);
    setCurrentFrameIdx(0);
    prevIdxRef.current = 0;
    ignoreAutoPauseEventIdRef.current = null;
  }, [replay.matchId, analysis.perspectiveSide, focusEventId]);

  const roundEvents = useMemo(
    () => getRoundEvents(analysis.events, selectedRound),
    [analysis.events, selectedRound]
  );

  const filteredEvents = useMemo(
    () => roundEvents.filter((e) => matchesEventFilter(e.type, eventFilter)),
    [roundEvents, eventFilter]
  );

  const roundNotes = useMemo(
    () => notes.filter((n) => n.roundNumber === selectedRound).sort((a, b) => a.frame - b.frame),
    [notes, selectedRound]
  );

  const roundFrames = useMemo(() => {
    const full = replay.rounds.find((r) => r.roundNumber === selectedRound)?.frames ?? [];
    if (full.length > 0) return full;
    const sel = roundEvents.find((e) => e.id === selectedEventId) ?? roundEvents[0] ?? null;
    return sel?.localFrames ?? [];
  }, [replay.rounds, selectedRound, roundEvents, selectedEventId]);

  const safeIdx = Math.max(0, Math.min(roundFrames.length - 1, currentFrameIdx));
  const currentSnap = roundFrames[safeIdx] ?? null;
  const currentFrameNumber = currentSnap?.frame ?? 0;

  const activeEvent: AnalysisEvent | null = useMemo(() => {
    if (!currentSnap) return null;
    return findActiveEventAtFrame(analysis.events, selectedRound, currentSnap.frame);
  }, [analysis.events, selectedRound, currentSnap]);

  const selectedEvent: AnalysisEvent | null = useMemo(() => {
    if (!roundEvents.length) return null;
    return roundEvents.find((e) => e.id === selectedEventId) ?? roundEvents[0];
  }, [roundEvents, selectedEventId]);

  useEffect(() => {
    if (activeEvent && activeEvent.id !== selectedEventId) {
      setSelectedEventId(activeEvent.id);
    }
  }, [activeEvent, selectedEventId]);

  // Sync <video> time on paused seeks or offset adjustments
  const seekVideoToFrame = useCallback(
    (frameNum: number, offsetOverride?: number) => {
      const v = videoRef.current;
      if (!v || !videoUrl) return;
      const t = frameToVideoTime(frameNum, offsetOverride ?? videoOffsetSec);
      try {
        v.currentTime = t;
      } catch {
        // ignore before metadata
      }
    },
    [videoUrl, videoOffsetSec]
  );

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoUrl) return;
    v.playbackRate = playbackSpeed;
    if (isPlaying && v.paused) {
      seekVideoToFrame(currentFrameNumber);
      void v.play().catch(() => {});
    } else if (!isPlaying && !v.paused) {
      v.pause();
    }
  }, [isPlaying, playbackSpeed, videoUrl]);

  const jumpToEvent = useCallback(
    (ev: AnalysisEvent, autoPlayFromLead = false) => {
      const targetFrames =
        replay.rounds.find((r) => r.roundNumber === ev.roundNumber)?.frames ??
        ev.localFrames ??
        [];
      if (ev.roundNumber !== selectedRound) {
        setSelectedRound(ev.roundNumber);
        setLoopA(null);
        setLoopB(null);
      }
      setSelectedEventId(ev.id);
      setInspectorTab('solution');

      const exactIdx = targetFrames.findIndex((f) => f.frame >= ev.frame);
      const baseIdx = exactIdx >= 0 ? exactIdx : 0;

      if (autoPlayFromLead) {
        const leadIdx = Math.max(0, baseIdx - 120);
        const leadFrame = targetFrames[leadIdx]?.frame ?? 0;
        setCurrentFrameIdx(leadIdx);
        prevIdxRef.current = leadIdx;
        frameAccumRef.current = 0;
        ignoreAutoPauseEventIdRef.current = null;
        seekVideoToFrame(leadFrame);
        setIsPlaying(true);
      } else {
        setCurrentFrameIdx(baseIdx);
        prevIdxRef.current = baseIdx;
        frameAccumRef.current = 0;
        ignoreAutoPauseEventIdRef.current = ev.id;
        seekVideoToFrame(ev.frame);
        setIsPlaying(false);
      }
    },
    [replay.rounds, selectedRound, seekVideoToFrame]
  );

  const handleTogglePlay = useCallback(() => {
    if (!roundFrames.length) return;
    setIsPlaying((prev) => {
      if (!prev) {
        if (activeEvent) ignoreAutoPauseEventIdRef.current = activeEvent.id;
        if (safeIdx >= roundFrames.length - 1) {
          setCurrentFrameIdx(0);
          prevIdxRef.current = 0;
          ignoreAutoPauseEventIdRef.current = null;
          seekVideoToFrame(roundFrames[0]?.frame ?? 0);
        }
        frameAccumRef.current = 0;
      }
      return !prev;
    });
  }, [roundFrames, activeEvent, safeIdx, seekVideoToFrame]);

  const handleSeekFrameIdx = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(roundFrames.length - 1, nextIdx));
      setCurrentFrameIdx(clamped);
      prevIdxRef.current = clamped;
      frameAccumRef.current = 0;
      ignoreAutoPauseEventIdRef.current = null;
      seekVideoToFrame(roundFrames[clamped]?.frame ?? 0);
    },
    [roundFrames, seekVideoToFrame]
  );

  const handleStepFrame = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      setCurrentFrameIdx((prev) => {
        const next = Math.max(0, Math.min(roundFrames.length - 1, prev + delta));
        prevIdxRef.current = next;
        seekVideoToFrame(roundFrames[next]?.frame ?? 0);
        return next;
      });
    },
    [roundFrames, seekVideoToFrame]
  );

  const handleRewindTwoSeconds = useCallback(() => {
    if (!roundFrames.length) return;
    const anchor = activeEvent ?? selectedEvent;
    if (anchor) {
      jumpToEvent(anchor, true);
      return;
    }
    const backIdx = Math.max(0, safeIdx - 120);
    setCurrentFrameIdx(backIdx);
    prevIdxRef.current = backIdx;
    frameAccumRef.current = 0;
    ignoreAutoPauseEventIdRef.current = null;
    seekVideoToFrame(roundFrames[backIdx]?.frame ?? 0);
    setIsPlaying(true);
  }, [roundFrames, activeEvent, selectedEvent, jumpToEvent, safeIdx, seekVideoToFrame]);

  const handlePrevEvent = useCallback(() => {
    const prev = findPrevMistakeEvent(analysis.events, selectedRound, currentFrameNumber);
    if (prev) jumpToEvent(prev, false);
  }, [analysis.events, selectedRound, currentFrameNumber, jumpToEvent]);

  const handleNextEvent = useCallback(() => {
    const next = findNextMistakeEvent(analysis.events, selectedRound, currentFrameNumber);
    if (next) jumpToEvent(next, false);
  }, [analysis.events, selectedRound, currentFrameNumber, jumpToEvent]);

  // Playback loop: driven by <video>.currentTime when video is loaded, or frame clock otherwise
  useEffect(() => {
    if (!isPlaying || !roundFrames.length) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const prevIdx = prevIdxRef.current;
      const prevFrame = roundFrames[prevIdx]?.frame ?? 0;
      let nextIdx = prevIdx;

      const v = videoRef.current;
      if (videoUrl && v && !v.paused && v.readyState >= 2) {
        const videoFrame = videoTimeToFrame(v.currentTime, videoOffsetSec);
        const found = roundFrames.findIndex((f) => f.frame >= videoFrame);
        nextIdx = found >= 0 ? found : roundFrames.length - 1;
      } else {
        const dtSec = Math.min(0.1, (now - lastTs) / 1000);
        lastTs = now;
        frameAccumRef.current += dtSec * 60 * playbackSpeed;
        const step = Math.floor(frameAccumRef.current);
        if (step >= 1) {
          frameAccumRef.current -= step;
          nextIdx = Math.min(roundFrames.length - 1, prevIdx + step);
        }
      }

      if (nextIdx !== prevIdx) {
        const nextFrame = roundFrames[nextIdx]?.frame ?? prevFrame;

        // A-B Loop wrap-around
        if (shouldLoopBack(nextFrame, loopA, loopB) && loopA !== null) {
          const loopIdx = Math.max(0, roundFrames.findIndex((f) => f.frame >= loopA));
          prevIdxRef.current = loopIdx;
          setCurrentFrameIdx(loopIdx);
          ignoreAutoPauseEventIdRef.current = null;
          seekVideoToFrame(roundFrames[loopIdx]?.frame ?? loopA);
          rafId = requestAnimationFrame(tick);
          return;
        }

        // Auto-pause on mistake frame
        if (autoPauseOnMistake) {
          const crossed = findCrossedMistakeEvent(
            analysis.events,
            selectedRound,
            prevFrame,
            nextFrame,
            ignoreAutoPauseEventIdRef.current
          );
          if (crossed) {
            const targetIdx = roundFrames.findIndex((f) => f.frame >= crossed.frame);
            const stopIdx = targetIdx >= 0 ? targetIdx : nextIdx;
            prevIdxRef.current = stopIdx;
            setCurrentFrameIdx(stopIdx);
            setSelectedEventId(crossed.id);
            ignoreAutoPauseEventIdRef.current = crossed.id;
            seekVideoToFrame(crossed.frame);
            setIsPlaying(false);
            return;
          }
        }

        prevIdxRef.current = nextIdx;
        setCurrentFrameIdx(nextIdx);
        if (nextIdx >= roundFrames.length - 1) {
          setIsPlaying(false);
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    roundFrames,
    videoUrl,
    videoOffsetSec,
    playbackSpeed,
    autoPauseOnMistake,
    analysis.events,
    selectedRound,
    loopA,
    loopB,
    seekVideoToFrame,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft' || e.key === ',') {
        e.preventDefault();
        handleStepFrame(-1);
      } else if (e.key === 'ArrowRight' || e.key === '.') {
        e.preventDefault();
        handleStepFrame(1);
      } else if (e.key === '[') {
        handlePrevEvent();
      } else if (e.key === ']') {
        handleNextEvent();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setIsPlaying(false);
        setInspectorTab('notes');
        setFocusNoteTrigger((c) => c + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleStepFrame, handlePrevEvent, handleNextEvent]);

  const handleAttachVideo = (file: File) => {
    if (videoUrl && videoIsBlob) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setVideoIsBlob(true);
    setVideoName(file.name);
    setVideoMatchHint(null);
    setManualVideoMatchId(replay.matchId);
    setVideoOffsetSec(0);
    setIsPlaying(false);
  };

  const handleSelectDiscoveredVideo = (v: VideoCandidate) => {
    if (videoUrl && videoIsBlob) URL.revokeObjectURL(videoUrl);
    if (v.streamUrl) {
      setVideoUrl(v.streamUrl);
      setVideoIsBlob(false);
    } else if (v.file) {
      setVideoUrl(URL.createObjectURL(v.file));
      setVideoIsBlob(true);
    } else {
      return;
    }
    setVideoName(v.name);
    setVideoMatchHint('已从自动识别目录载入');
    setManualVideoMatchId(replay.matchId);
    setVideoOffsetSec(0);
    setIsPlaying(false);
  };

  const handleClearVideo = () => {
    if (videoUrl && videoIsBlob) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setVideoIsBlob(false);
    setVideoName(null);
    setVideoMatchHint(null);
    setManualVideoMatchId(replay.matchId);
    setVideoOffsetSec(0);
    setIsPlaying(false);
  };

  const handleCalibrateVideoToEvent = () => {
    const v = videoRef.current;
    const target = activeEvent ?? selectedEvent;
    if (!v || !target) return;
    const nextOffset = calibrateVideoOffset(v.currentTime, target.frame);
    setVideoOffsetSec(nextOffset);
    const idx = roundFrames.findIndex((f) => f.frame >= target.frame);
    if (idx >= 0) {
      setCurrentFrameIdx(idx);
      prevIdxRef.current = idx;
    }
  };

  const handleAddNote = (text: string) => {
    const note: FrameNote = {
      id: `note-${Date.now()}`,
      matchId: replay.matchId,
      roundNumber: selectedRound,
      frame: currentFrameNumber,
      text,
      createdAt: new Date().toISOString(),
    };
    const next = [...notes, note].sort(
      (a, b) => a.roundNumber - b.roundNumber || a.frame - b.frame
    );
    setNotes(next);
    void saveMatchNotes(replay.matchId, next);
  };

  const handleDeleteNote = (noteId: string) => {
    const next = notes.filter((n) => n.id !== noteId);
    setNotes(next);
    void saveMatchNotes(replay.matchId, next);
  };

  const handleJumpToNote = (note: FrameNote) => {
    setIsPlaying(false);
    if (note.roundNumber !== selectedRound) setSelectedRound(note.roundNumber);
    const frames = replay.rounds.find((r) => r.roundNumber === note.roundNumber)?.frames ?? [];
    const idx = Math.max(0, frames.findIndex((f) => f.frame >= note.frame));
    setCurrentFrameIdx(idx);
    prevIdxRef.current = idx;
    seekVideoToFrame(note.frame);
    setInspectorTab('notes');
  };

  const p1Char = getCharacter(replay.p1.characterId);
  const p2Char = getCharacter(replay.p2.characterId);
  const avoidableRatio =
    analysis.totalDamageTaken > 0
      ? Math.min(100, Math.round((analysis.avoidableDamageTaken / analysis.totalDamageTaken) * 100))
      : 0;
  const aaRate =
    analysis.stats.antiAirAttempts > 0
      ? Math.round((analysis.stats.antiAirSuccesses / analysis.stats.antiAirAttempts) * 100)
      : null;

  const handleCopyShareLink = async () => {
    const url = buildShareUrl(replay, analysis);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('复制以下轻量复盘链接:', url);
    }
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2000);
  };

  return (
    <div>
      {/* Tight 42px Match & Round Context Bar (no bloated hero banner) */}
      <div className="border-b-2 border-[#111318] bg-[#162246] text-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 lg:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {!isSharedMode ? (
              <select
                value={replay.matchId}
                onChange={(e) => onSelectMatch(e.target.value)}
                aria-label="切换对局"
                className="border border-white/30 bg-[#0E1630] px-2.5 py-1 text-xs font-bold text-white focus:border-[#DCA942] focus:outline-none"
              >
                {replays.map((r) => {
                  const a = analyses.get(r.matchId);
                  const meSide = a?.perspectiveSide ?? r.playerSide;
                  const c1 = getCharacter(meSide === 1 ? r.p1.characterId : r.p2.characterId);
                  const c2 = getCharacter(meSide === 1 ? r.p2.characterId : r.p1.characterId);
                  const r1 = a?.roundSummaries.filter((x) => x.winnerSide === meSide).length ?? 0;
                  const r2 = a?.roundSummaries.filter((x) => x.winnerSide !== meSide).length ?? 0;
                  const mr = meSide === 1 ? r.p2.mr : r.p1.mr;
                  return (
                    <option key={r.matchId} value={r.matchId}>
                      {c1.nameZh} {r1}:{r2} {c2.nameZh} {mr > 0 ? `(${mr} MR)` : ''}
                    </option>
                  );
                })}
              </select>
            ) : (
              <span className="text-xs font-black">
                {p1Char.nameZh} vs {p2Char.nameZh}
              </span>
            )}

            {/* Round pills */}
            <div className="flex items-center gap-1">
              {analysis.roundSummaries.map((rs) => {
                const win = rs.winnerSide === analysis.perspectiveSide;
                const active = selectedRound === rs.roundNumber;
                return (
                  <button
                    key={rs.roundNumber}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setSelectedRound(rs.roundNumber);
                      setLoopA(null);
                      setLoopB(null);
                      setCurrentFrameIdx(0);
                      prevIdxRef.current = 0;
                      frameAccumRef.current = 0;
                      ignoreAutoPauseEventIdRef.current = null;
                      const first = analysis.events.find((e) => e.roundNumber === rs.roundNumber);
                      setSelectedEventId(first?.id ?? null);
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold ${
                      active
                        ? 'bg-[#F4F1EA] text-[#111318]'
                        : 'border border-white/25 text-white hover:bg-white/15'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 ${win ? 'bg-[#1D7A52]' : 'bg-[#E03A3E]'}`} />
                    <span className="telemetry-mono">R{rs.roundNumber}</span>
                    <span className="telemetry-mono text-[10px] opacity-75">{rs.eventCount}</span>
                  </button>
                );
              })}
            </div>

            {/* Inline compact stats */}
            <div className="telemetry-mono hidden items-center gap-3 border-l border-white/20 pl-3 text-[11px] text-[#CBD4E8] xl:flex">
              <span className="bg-[#DCA942]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#F4DA9B]">
                胜方 · {getCharacter(winnerCharId).nameZh}
              </span>
              <span>
                可避免失血 <strong className="text-[#F4DA9B]">{avoidableRatio}%</strong>
              </span>
              <span>
                帧陷阱 <strong className="text-white">{analysis.stats.frameTrapsCaught}</strong>
              </span>
              <span>
                漏确反 <strong className="text-[#FF8C94]">{analysis.stats.missedPunishes}</strong>
              </span>
              <span>
                防空 <strong className="text-white">{aaRate === null ? '—' : `${aaRate}%`}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!isSharedMode && (
              <button
                type="button"
                onClick={onTogglePerspective}
                className="flex items-center gap-1 border border-white/30 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-white/15"
              >
                <ArrowLeftRight className="h-3 w-3" />
                {analysis.perspectiveSide === 1 ? p1Char.nameZh : p2Char.nameZh}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="flex items-center gap-1 bg-[#C62828] px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-[#A81E22]"
            >
              {copiedShare ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
              {copiedShare ? '已复制' : '分享'}
            </button>
          </div>
        </div>
      </div>

      {/* Dense Pro VOD Split-Screen Workbench */}
      <div className="mx-auto max-w-[1440px] px-4 py-4 lg:px-6">
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.42fr)_minmax(380px,1fr)]">
          <ReplayTheater
            roundNumber={selectedRound}
            roundFrames={roundFrames}
            currentFrameIdx={safeIdx}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            autoPauseOnMistake={autoPauseOnMistake}
            isMuted={isMuted}
            roundEvents={roundEvents}
            filteredEvents={filteredEvents}
            eventFilter={eventFilter}
            roundNotes={roundNotes}
            activeEvent={activeEvent}
            selectedEvent={selectedEvent}
            perspectiveSide={analysis.perspectiveSide}
            p1Label={p1Char.nameZh}
            p2Label={p2Char.nameZh}
            posterBg={winnerEntranceBg}
            videoRef={videoRef}
            videoUrl={videoUrl}
            videoName={videoName}
            videoMatchHint={videoMatchHint}
            discoveredVideos={discoveredVideos}
            videoOffsetSec={videoOffsetSec}
            loopA={loopA}
            loopB={loopB}
            onTogglePlay={handleTogglePlay}
            onSeekFrameIdx={handleSeekFrameIdx}
            onStepFrame={handleStepFrame}
            onSetSpeed={setPlaybackSpeed}
            onToggleAutoPause={() => setAutoPauseOnMistake((v) => !v)}
            onToggleMute={() => setIsMuted((v) => !v)}
            onRewindTwoSeconds={handleRewindTwoSeconds}
            onPrevEvent={handlePrevEvent}
            onNextEvent={handleNextEvent}
            onSelectEvent={(ev) => jumpToEvent(ev, false)}
            onSelectNote={handleJumpToNote}
            onSetEventFilter={setEventFilter}
            onQuickAddNote={() => {
              setIsPlaying(false);
              setInspectorTab('notes');
              setFocusNoteTrigger((c) => c + 1);
            }}
            onAttachVideo={handleAttachVideo}
            onSelectDiscoveredVideo={handleSelectDiscoveredVideo}
            onOpenAutoImport={onOpenAutoImport}
            onClearVideo={handleClearVideo}
            onAdjustVideoOffset={(d) => {
              setVideoOffsetSec((v) => {
                const next = Number((v + d).toFixed(2));
                seekVideoToFrame(currentFrameNumber, next);
                return next;
              });
            }}
            onCalibrateVideoToEvent={handleCalibrateVideoToEvent}
            onSetLoopA={() => setLoopA(currentFrameNumber)}
            onSetLoopB={() => {
              if (loopA !== null && currentFrameNumber > loopA) {
                setLoopB(currentFrameNumber);
              } else {
                setLoopB(currentFrameNumber);
                if (loopA === null) setLoopA(Math.max(0, currentFrameNumber - 120));
              }
            }}
            onClearLoop={() => {
              setLoopA(null);
              setLoopB(null);
            }}
          />

          <LiveCoachPanel
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            focusNoteTrigger={focusNoteTrigger}
            currentSnap={currentSnap}
            roundNumber={selectedRound}
            roundEvents={roundEvents}
            allMatchEvents={analysis.events}
            roundNotes={roundNotes}
            activeEvent={activeEvent}
            selectedEvent={selectedEvent}
            isPlaying={isPlaying}
            perspectiveSide={analysis.perspectiveSide}
            playerCharId={analysis.playerCharId}
            opponentCharId={analysis.opponentCharId}
            p1Label={p1Char.nameZh}
            p2Label={p2Char.nameZh}
            onSelectEvent={(ev, playLead) => jumpToEvent(ev, Boolean(playLead))}
            onResumePlay={handleTogglePlay}
            onRewindTwoSeconds={handleRewindTwoSeconds}
            onAddNote={handleAddNote}
            onDeleteNote={handleDeleteNote}
            onJumpToNote={handleJumpToNote}
          />
        </section>
      </div>
    </div>
  );
}

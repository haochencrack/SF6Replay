import { useEffect, useRef, useState } from 'react';
import { Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { getEventTypeMeta } from '../engine/analyzer';
import { lookupMasterCounterplay } from '../engine/masterCounterplay';
import type {
  AnalysisEvent,
  FrameNote,
  FrameSnapshot,
  PunishSituationContext,
} from '../types/replay';
import { PunishComboStrip } from './PunishComboStrip';

export type InspectorTab = 'solution' | 'log' | 'notes';

interface LiveCoachPanelProps {
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  focusNoteTrigger: number;
  currentSnap: FrameSnapshot | null;
  roundNumber: number;
  roundEvents: AnalysisEvent[];
  allMatchEvents: AnalysisEvent[];
  roundNotes: FrameNote[];
  activeEvent: AnalysisEvent | null;
  selectedEvent: AnalysisEvent | null;
  isPlaying: boolean;
  perspectiveSide: 1 | 2;
  playerCharId: string;
  opponentCharId: string;
  p1Label: string;
  p2Label: string;
  onSelectEvent: (ev: AnalysisEvent, playLead?: boolean) => void;
  onResumePlay: () => void;
  onRewindTwoSeconds: () => void;
  onAddNote: (text: string) => void;
  onDeleteNote: (noteId: string) => void;
  onJumpToNote: (note: FrameNote) => void;
}

const RISK_LABEL: Record<'safe' | 'balanced' | 'high_risk', { text: string; cls: string }> = {
  safe: { text: '稳健', cls: 'bg-[#1D7A52] text-white' },
  balanced: { text: '均衡', cls: 'bg-[#B38222] text-white' },
  high_risk: { text: '高风险', cls: 'bg-[#C62828] text-white' },
};

export function LiveCoachPanel({
  activeTab,
  onChangeTab,
  focusNoteTrigger,
  currentSnap,
  roundNumber,
  roundEvents,
  allMatchEvents,
  roundNotes,
  activeEvent,
  selectedEvent,
  isPlaying,
  perspectiveSide,
  playerCharId,
  opponentCharId,
  p1Label,
  p2Label,
  onSelectEvent,
  onResumePlay,
  onRewindTwoSeconds,
  onAddNote,
  onDeleteNote,
  onJumpToNote,
}: LiveCoachPanelProps) {
  const [noteDraft, setNoteDraft] = useState('');
  const noteInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusNoteTrigger > 0) {
      window.setTimeout(() => noteInputRef.current?.focus(), 40);
    }
  }, [focusNoteTrigger]);

  const curFrame = currentSnap?.frame ?? 0;
  const upcomingEvent = roundEvents.find((e) => e.frame > curFrame + 1) ?? null;
  const displayEvent = activeEvent ?? selectedEvent ?? upcomingEvent ?? roundEvents[0] ?? null;

  const isPausedOnMistake = Boolean(!isPlaying && activeEvent);
  const secondsToNext = upcomingEvent
    ? Math.max(0, (upcomingEvent.frame - curFrame) / 60).toFixed(1)
    : null;

  const liveMe = currentSnap
    ? perspectiveSide === 1
      ? currentSnap.p1
      : currentSnap.p2
    : null;
  const liveOpp = currentSnap
    ? perspectiveSide === 1
      ? currentSnap.p2
      : currentSnap.p1
    : null;
  const coordScale = currentSnap
    ? Math.abs(currentSnap.p1.x) > 15 ||
      Math.abs(currentSnap.p2.x) > 15 ||
      Math.abs(currentSnap.p1.x - currentSnap.p2.x) > 15 ||
      Math.abs(currentSnap.p1.y) > 10 ||
      Math.abs(currentSnap.p2.y) > 10
      ? 0.01
      : 1
    : 1;
  const liveDist = currentSnap
    ? (Math.abs(currentSnap.p1.x - currentSnap.p2.x) * coordScale).toFixed(2)
    : '0.00';

  const masterData = displayEvent
    ? lookupMasterCounterplay(
        opponentCharId,
        displayEvent.type,
        displayEvent.counterplayKey || displayEvent.opponentSequence || displayEvent.opponentMove
      )
    : null;

  const punishContext: PunishSituationContext | null = (() => {
    if (!displayEvent) return null;
    if (displayEvent.punishContext) return displayEvent.punishContext;
    if (
      (displayEvent.type === 'missed_punish' ||
        displayEvent.type === 'suboptimal_punish' ||
        displayEvent.type === 'fake_blockstring_gap') &&
      liveMe &&
      liveOpp
    ) {
      const adv = displayEvent.frameAdvAtMoment ?? displayEvent.gapFrames ?? 4;
      let driveBars = 0;
      if (!liveMe.burnout) {
        driveBars = Math.min(6, Math.max(0, Math.floor(liveMe.drive / 10000)));
        if (driveBars === 0 && liveMe.drive > 0) driveBars = 1;
      }
      const superStocks = Math.min(
        3,
        Math.max(0, Math.floor(liveMe.superMeter / 10000))
      ) as 0 | 1 | 2 | 3;
      return {
        playerCharId,
        frameAdv: adv,
        distanceMeters: displayEvent.distanceMeters,
        inCorner: Math.abs(liveOpp.x * coordScale) >= 5.2,
        driveBars,
        burnout: liveMe.burnout,
        superStocks,
        isCA: superStocks === 3 && liveMe.hp <= Math.floor(liveMe.maxHp * 0.25),
        playerHp: liveMe.hp,
        opponentHp: liveOpp.hp,
      };
    }
    return null;
  })();

  const submitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteDraft.trim();
    if (!trimmed) return;
    onAddNote(trimmed);
    setNoteDraft('');
  };

  return (
    <div className="flex min-w-0 flex-col lg:border-l lg:border-[#D5CFC2] lg:pl-5">
      {/* Compact 3-Tab Pro Inspector Switcher */}
      <div className="flex border-b-2 border-[#111318]">
        {[
          { id: 'solution' as const, label: '解法' },
          { id: 'log' as const, label: `日志 (${allMatchEvents.length})` },
          { id: 'notes' as const, label: `笔记 (${roundNotes.length})` },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`px-3 py-2 text-xs font-black ${
                active
                  ? 'bg-[#111318] text-white'
                  : 'text-[#4E5361] hover:bg-[#EAE5DA] hover:text-[#111318]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Live Status Ticker */}
      <div className="border-b border-[#D5CFC2] py-2.5">
        {isPausedOnMistake && activeEvent ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="bg-[#C62828] px-1.5 py-0.5 text-[10px] font-black text-white">
                已暂停
              </span>
              <span className="telemetry-mono text-[11px] font-bold text-[#111318]">
                {activeEvent.timeLabel} · F{activeEvent.frame}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onRewindTwoSeconds}
                className="flex items-center gap-1 border border-[#16181F] bg-[#FCFBF8] px-2 py-0.5 text-[10px] font-bold text-[#111318] hover:bg-[#111318] hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                前2s
              </button>
              <button
                type="button"
                onClick={onResumePlay}
                className="flex items-center gap-1 bg-[#111318] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#C62828]"
              >
                <Play className="h-3 w-3" />
                继续
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className={`font-black ${isPlaying ? 'text-[#1D7A52]' : 'text-[#162246]'}`}>
                {isPlaying ? '▶ 播放中' : '已暂停'}
              </span>
              {upcomingEvent && secondsToNext !== null && (
                <span className="telemetry-mono font-bold text-[#B38222]">
                  {secondsToNext}s 后 · {upcomingEvent.timeLabel}
                </span>
              )}
            </div>
            {currentSnap && liveMe && liveOpp && (
              <div className="telemetry-mono flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-[#4E5361]">
                <span>
                  {perspectiveSide === 1 ? p1Label : p2Label}:{' '}
                  <strong className="text-[#111318]">{liveMe.moveName}</strong>
                </span>
                <span>
                  对手: <strong className="text-[#111318]">{liveOpp.moveName}</strong>
                </span>
                <span>间距 {liveDist}m</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tab Body */}
      <div className="flex-1 pt-3.5">
        {activeTab === 'solution' && (
          displayEvent && masterData ? (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold ${getEventTypeMeta(displayEvent.type).bgClass} ${getEventTypeMeta(displayEvent.type).textClass}`}
                      >
                        {getEventTypeMeta(displayEvent.type).label}
                      </span>
                      <span className="telemetry-mono text-[11px] font-semibold text-[#767B8A]">
                        {displayEvent.timeLabel} · F{displayEvent.frame}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-black tracking-tight text-[#111318]">
                      {displayEvent.title}
                    </h3>
                  </div>

                  {displayEvent.damageTaken > 0 ? (
                    <span className="telemetry-mono shrink-0 bg-[#C62828] px-2 py-1 text-xs font-black text-white">
                      -{displayEvent.damageTaken.toLocaleString()} HP
                    </span>
                  ) : displayEvent.missedDamageEstimate ? (
                    <span className="telemetry-mono shrink-0 bg-[#B38222] px-2 py-1 text-xs font-black text-white">
                      亏 ~{displayEvent.missedDamageEstimate.toLocaleString()}
                    </span>
                  ) : null}
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-[#353945]">
                  {displayEvent.summary}
                </p>

                <table className="mt-2.5 w-full border-collapse border border-[#16181F] bg-[#FCFBF8]/92 text-[11px]">
                  <tbody className="divide-y divide-[#D5CFC2]">
                    <tr>
                      <th className="w-20 border-r border-[#D5CFC2] bg-[#EAE5DA] px-2 py-1.5 text-left font-bold text-[#111318]">
                        对手招式
                      </th>
                      <td className="px-2 py-1.5 font-bold text-[#111318]">
                        {displayEvent.opponentSequence}
                      </td>
                    </tr>
                    <tr>
                      <th className="w-20 border-r border-[#D5CFC2] bg-[#EAE5DA] px-2 py-1.5 text-left font-bold text-[#111318]">
                        我方动作
                      </th>
                      <td className="px-2 py-1.5 font-bold text-[#111318]">
                        {displayEvent.playerAction}
                      </td>
                    </tr>
                    <tr>
                      <th className="w-20 border-r border-[#D5CFC2] bg-[#EAE5DA] px-2 py-1.5 text-left font-bold text-[#111318]">
                        距离/帧
                      </th>
                      <td className="telemetry-mono px-2 py-1.5 font-bold text-[#111318]">
                        {displayEvent.distanceMeters.toFixed(2)}m
                        {displayEvent.gapFrames !== undefined ? ` · 空隙 ${displayEvent.gapFrames}F` : ''}
                        {displayEvent.gapFrames === undefined && displayEvent.frameAdvAtMoment !== undefined
                          ? ` · 帧差 ${displayEvent.frameAdvAtMoment >= 0 ? '+' : ''}${displayEvent.frameAdvAtMoment}F`
                          : ''}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="border-l-[3px] border-[#1D7A52] pl-3">
                <div className="text-[11px] font-black text-[#1D7A52]">确反 / 应对</div>
                <p className="mt-0.5 text-xs leading-relaxed text-[#111318]">
                  {displayEvent.deterministicAdvice}
                </p>
              </div>

              {punishContext && <PunishComboStrip context={punishContext} />}

              <div className="border-t border-[#D5CFC2] pt-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] font-black text-[#111318]">
                    1800+ MR 实战选择
                  </span>
                  <span className="telemetry-mono text-[10px] text-[#4E5361]">
                    n={masterData.sampleSize}
                  </span>
                </div>
                <div className="mt-1.5 divide-y divide-[#DDD7C8]">
                  {masterData.options.map((opt) => {
                    const rl = RISK_LABEL[opt.riskLevel];
                    return (
                      <div key={opt.label} className="py-2 first:pt-1">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-[#111318]">{opt.label}</span>
                            <span className={`px-1 py-0.5 text-[9px] font-bold ${rl.cls}`}>
                              {rl.text}
                            </span>
                          </div>
                          <div className="telemetry-mono flex items-center gap-2">
                            <span className="text-[#767B8A]">胜{opt.successRate}%</span>
                            <span className="w-7 text-right font-black text-[#111318]">
                              {opt.percentage}%
                            </span>
                          </div>
                        </div>
                        <div className="mt-1 h-1.5 w-full bg-[#E2DDD0]">
                          <div
                            className="h-full"
                            style={{
                              width: `${opt.percentage}%`,
                              backgroundColor:
                                opt.riskLevel === 'safe'
                                  ? '#1D7A52'
                                  : opt.riskLevel === 'balanced'
                                  ? '#B38222'
                                  : '#C62828',
                            }}
                          />
                        </div>
                        <div className="mt-0.5 flex flex-wrap justify-between gap-1 text-[10px] text-[#4E5361]">
                          <span>{opt.note}</span>
                          <span className="telemetry-mono font-bold text-[#111318]">
                            {opt.avgImpact}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-dashed border-[#B5AE9E] p-6 text-center text-xs text-[#4E5361]">
              本回合无失误节点，切换其他回合或挂载录像做帧笔记。
            </div>
          )
        )}

        {activeTab === 'log' && (
          <div className="max-h-[540px] divide-y divide-[#D5CFC2] overflow-y-auto pr-1">
            {allMatchEvents.map((ev) => {
              const meta = getEventTypeMeta(ev.type);
              const isSel = displayEvent?.id === ev.id;
              return (
                <div
                  key={ev.id}
                  className={`flex items-start justify-between gap-2 py-2.5 ${
                    isSel ? 'bg-[#EAE5DA] px-2 -mx-2' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev, false)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="telemetry-mono text-[11px] font-bold text-[#162246]">
                        {ev.timeLabel}
                      </span>
                      <span
                        className={`px-1 py-0.5 text-[9px] font-bold ${meta.bgClass} ${meta.textClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="truncate text-xs font-bold text-[#111318]">
                        {ev.title}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#4E5361]">
                      {ev.opponentSequence} · {ev.playerAction}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev, true)}
                    title="从前 2 秒开始播放该失误"
                    className="shrink-0 border border-[#C9C2B2] bg-[#FCFBF8] px-1.5 py-0.5 text-[10px] font-bold text-[#111318] hover:border-[#111318]"
                  >
                    前2s
                  </button>
                </div>
              );
            })}
            {allMatchEvents.length === 0 && (
              <div className="py-8 text-center text-xs text-[#767B8A]">本局暂无检测到的失误事件。</div>
            )}
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="space-y-3">
            <form onSubmit={submitNote} className="space-y-2">
              <div className="telemetry-mono text-[10px] font-bold text-[#4E5361]">
                将笔记固定到当前帧：R{roundNumber} · F{curFrame}
              </div>
              <div className="flex gap-1.5">
                <input
                  ref={noteInputRef}
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="记下当时思路或应对要点，回车保存..."
                  className="min-w-0 flex-1 border border-[#16181F] bg-[#FCFBF8] px-2.5 py-1.5 text-xs text-[#111318] placeholder:text-[#767B8A] focus:border-[#C62828] focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex shrink-0 items-center gap-1 bg-[#111318] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#C62828]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  记录
                </button>
              </div>
            </form>

            <div className="max-h-[460px] divide-y divide-[#D5CFC2] overflow-y-auto">
              {roundNotes.map((n) => (
                <div key={n.id} className="flex items-start justify-between gap-2 py-2.5">
                  <button
                    type="button"
                    onClick={() => onJumpToNote(n)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="telemetry-mono text-[10px] font-bold text-[#B38222]">
                      R{n.roundNumber} · F{n.frame}
                    </div>
                    <p className="mt-0.5 break-words text-xs text-[#111318]">{n.text}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(n.id)}
                    title="删除笔记"
                    className="shrink-0 p-1 text-[#767B8A] hover:text-[#C62828]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {roundNotes.length === 0 && (
                <div className="py-8 text-center text-xs text-[#767B8A]">
                  本回合暂无帧笔记。播放时按 N 即可随时标注当前帧。
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

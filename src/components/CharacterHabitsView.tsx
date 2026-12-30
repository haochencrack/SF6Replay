import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { getCharacter } from '../data/characters';
import { getEventTypeMeta } from '../engine/analyzer';
import type { HabitAggregationResult } from '../engine/habitAggregator';

interface CharacterHabitsViewProps {
  habits: HabitAggregationResult;
  winnerEntranceBg: string;
  onJumpToEvent: (matchId: string, eventId: string) => void;
}

export function CharacterHabitsView({
  habits,
  winnerEntranceBg,
  onJumpToEvent,
}: CharacterHabitsViewProps) {
  const [selectedCharId, setSelectedCharId] = useState<string>('all');

  const activeSummary =
    selectedCharId === 'all'
      ? habits.overall
      : habits.byCharacter.find((c) => c.opponentCharId === selectedCharId) ?? habits.overall;

  const damageBuckets = [
    { label: '帧陷阱抢招吃康', value: activeSummary.damageByCategory.frameTrap, color: '#B38222' },
    { label: '拆投空挥吃垫步', value: activeSummary.damageByCategory.shimmy, color: '#8E284F' },
    { label: '漏防空吃跳入', value: activeSummary.damageByCategory.antiAir, color: '#C62828' },
    { label: '未反打 DI 撞墙', value: activeSummary.damageByCategory.di, color: '#5B3F8A' },
    {
      label: '漏确反 / 亏伤害 (机会成本)',
      value: activeSummary.damageByCategory.missedPunishOpportunity,
      color: '#162246',
    },
  ];
  const maxBucket = Math.max(...damageBuckets.map((b) => b.value), 1);

  const aaRate =
    activeSummary.antiAirAttempts > 0
      ? Math.round((activeSummary.antiAirSuccesses / activeSummary.antiAirAttempts) * 100)
      : null;

  return (
    <div>
      {/* Full-bleed Indigo Header Band */}
      <section className="relative w-full overflow-hidden border-b-2 border-[#111318] bg-[#162246]">
        <img
          key={winnerEntranceBg}
          src={winnerEntranceBg}
          alt="SF6 Winner Backdrop"
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3 object-cover object-[right_28%] opacity-80 sm:w-1/2"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, #162246 0%, #162246 44%, rgba(22,34,70,0.65) 68%, rgba(22,34,70,0.22) 100%)',
          }}
        />
        <div className="relative z-10 mx-auto max-w-[1440px] px-4 py-5 lg:px-6">
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            角色习惯弱点
          </h1>
          <div className="telemetry-mono mt-2 flex flex-wrap items-center gap-4 text-xs text-[#DCE3F2]">
            <span>
              总样本 <strong className="text-white">{habits.overall.matches} 局</strong>
            </span>
            <span className="text-white/30">|</span>
            <span>
              总胜率 <strong className="text-[#6FE0A8]">{habits.overall.winRate}%</strong>
            </span>
            <span className="text-white/30">|</span>
            <span>
              累计失误 <strong className="text-[#F4DA9B]">{habits.overall.totalEvents} 处</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Open Washi Paper Body */}
      <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 lg:px-8">
        {/* Character filter strip */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#D5CFC2] pb-4">
          <span className="mr-1 text-xs font-bold text-[#4E5361]">筛选对手：</span>
          <button
            type="button"
            onClick={() => setSelectedCharId('all')}
            className={`border px-3 py-1.5 text-xs font-bold ${
              selectedCharId === 'all'
                ? 'border-[#111318] bg-[#111318] text-white'
                : 'border-[#16181F] bg-[#FCFBF8] text-[#111318] hover:bg-[#EAE5DA]'
            }`}
          >
            全部 ({habits.overall.matches}局)
          </button>

          {habits.byCharacter.map((ch) => {
            const info = getCharacter(ch.opponentCharId);
            const isSel = selectedCharId === ch.opponentCharId;
            return (
              <button
                key={ch.opponentCharId}
                type="button"
                onClick={() => setSelectedCharId(ch.opponentCharId)}
                className={`border px-3 py-1.5 text-xs font-bold ${
                  isSel
                    ? 'border-[#C62828] bg-[#C62828] text-white'
                    : 'border-[#C9C2B2] bg-[#FCFBF8] text-[#111318] hover:border-[#111318]'
                }`}
              >
                {info.nameZh}
                <span className="telemetry-mono ml-1.5 text-[11px] opacity-80">
                  {ch.matches}局 · {ch.winRate}%
                </span>
              </button>
            );
          })}
        </div>

        {/* Diagnostic Conclusions */}
        {activeSummary.insights.length > 0 && (
          <section className="border-l-[4px] border-[#C62828] pl-4">
            <div className="text-xs font-black text-[#C62828]">重点诊断结论</div>
            <ul className="mt-1.5 space-y-1.5 text-sm font-medium text-[#111318]">
              {activeSummary.insights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        )}

        {/* 2-Column Ruled Summary */}
        <section className="grid grid-cols-1 gap-8 border-b border-[#D5CFC2] pb-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="border-b-2 border-[#111318] pb-2 text-sm font-black text-[#111318]">
              失血与机会损失来源分布
            </div>
            <div className="mt-4 space-y-3.5">
              {damageBuckets.map((b) => (
                <div key={b.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-bold text-[#111318]">{b.label}</span>
                    <span className="telemetry-mono font-black text-[#111318]">
                      {b.value.toLocaleString()} HP
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[#E2DDD0]">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.round((b.value / maxBucket) * 100)}%`,
                        backgroundColor: b.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="border-b-2 border-[#111318] pb-2 text-sm font-black text-[#111318]">
              核心防守指标
            </div>
            <div className="divide-y divide-[#DDD7C8] text-sm">
              <div className="flex items-baseline justify-between py-3">
                <span className="font-semibold text-[#4E5361]">帧陷阱吃康次数</span>
                <span className="telemetry-mono text-2xl font-black text-[#B38222]">
                  {activeSummary.frameTrapsCaught}
                  <span className="ml-2 text-xs font-normal text-[#767B8A]">
                    场均 {activeSummary.matches ? (activeSummary.frameTrapsCaught / activeSummary.matches).toFixed(1) : '0'}
                  </span>
                </span>
              </div>
              <div className="flex items-baseline justify-between py-3">
                <span className="font-semibold text-[#4E5361]">伪连空隙未抢</span>
                <span className="telemetry-mono text-2xl font-black text-[#162246]">
                  {activeSummary.fakeGapsMissed}
                </span>
              </div>
              <div className="flex items-baseline justify-between py-3">
                <span className="font-semibold text-[#4E5361]">漏确反 / 亏伤害</span>
                <span className="telemetry-mono text-2xl font-black text-[#C62828]">
                  {activeSummary.missedPunishes} / {activeSummary.suboptimalPunishes}
                </span>
              </div>
              <div className="flex items-baseline justify-between py-3">
                <span className="font-semibold text-[#4E5361]">综合防空成功率</span>
                <span
                  className={`telemetry-mono text-2xl font-black ${
                    aaRate === null
                      ? 'text-[#767B8A]'
                      : aaRate >= 65
                      ? 'text-[#1D7A52]'
                      : 'text-[#C62828]'
                  }`}
                >
                  {aaRate === null ? '—' : `${aaRate}%`}
                  {aaRate !== null && (
                    <span className="ml-2 text-xs font-normal text-[#767B8A]">
                      ({activeSummary.antiAirSuccesses}/{activeSummary.antiAirAttempts})
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Top Recurring Habitual Mistakes Ledger */}
        <section>
          <div className="flex items-baseline justify-between border-b-2 border-[#111318] pb-2">
            <h2 className="text-base font-black text-[#111318]">
              高频习惯性失误榜
            </h2>
            <span className="telemetry-mono text-xs text-[#767B8A]">
              共 {activeSummary.topPatterns.length} 类模式
            </span>
          </div>

          <div className="divide-y divide-[#D5CFC2]">
            {activeSummary.topPatterns.map((p) => {
              const info = getCharacter(p.opponentCharId);
              const meta = getEventTypeMeta(p.type);
              return (
                <div
                  key={p.patternKey}
                  className="flex flex-wrap items-center justify-between gap-4 py-4 hover:bg-[#EAE5DA]/60 px-2 -mx-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-[#162246] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        VS {info.nameZh}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold ${meta.bgClass} ${meta.textClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="text-sm font-black text-[#111318]">{p.signature}</span>
                      <span className="telemetry-mono text-xs text-[#4E5361]">
                        {p.occurrences} 次 / {p.matchesAffected} 局（场均 {p.perMatchRate}）
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#4E5361]">{p.takeaway}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-4">
                    {p.totalDamage > 0 ? (
                      <span className="telemetry-mono text-sm font-black text-[#C62828]">
                        -{p.totalDamage.toLocaleString()} HP
                      </span>
                    ) : p.totalMissedDamage > 0 ? (
                      <span className="telemetry-mono text-sm font-black text-[#B38222]">
                        亏 ~{p.totalMissedDamage.toLocaleString()}
                      </span>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => onJumpToEvent(p.latestMatchId, p.latestEventId)}
                      className="flex items-center gap-1 bg-[#111318] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#C62828]"
                    >
                      <span>定位 ({p.latestTimeLabel})</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {activeSummary.topPatterns.length === 0 && (
              <div className="py-10 text-center text-sm text-[#767B8A]">
                当前筛选条件下暂无失误记录。
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

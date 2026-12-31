import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Flame, Skull } from 'lucide-react';
import { getCharacter } from '../data/characters';
import {
  formatRouteAsText,
  parseClassicNotation,
  resolveOptimalPunish,
  type ClassicButtonCategory,
  type EvaluatedPunishRoute,
} from '../engine/punishOptimizer';
import type { PunishSituationContext } from '../types/replay';

interface PunishComboStripProps {
  context: PunishSituationContext;
}

type RouteTabKey = 'recommended' | 'maxDamage' | 'meterless';

function buttonBadgeStyle(category: ClassicButtonCategory, isCA: boolean): string {
  switch (category) {
    case 'light':
      return 'bg-[#1D6FD6] text-white border-[#0F4994]';
    case 'medium':
      return 'bg-[#C98200] text-white border-[#8C5A00]';
    case 'heavy':
      return 'bg-[#C62828] text-white border-[#8A1818]';
    case 'od':
      return 'bg-[#111318] text-[#F2C45A] border-[#B38222]';
    case 'drive':
      return 'bg-[#1D7A52] text-white border-[#125236]';
    case 'super':
      return isCA
        ? 'bg-[#991B1B] text-[#FDE68A] border-[#F2C45A]'
        : 'bg-[#162246] text-white border-[#0E162E]';
  }
}

export function PunishComboStrip({ context }: PunishComboStripProps) {
  const [activeTab, setActiveTab] = useState<RouteTabKey>('recommended');
  const [copied, setCopied] = useState(false);

  const result = useMemo(() => resolveOptimalPunish(context), [context]);
  const charInfo = getCharacter(context.playerCharId);

  // Reset to recommended whenever context switches
  useEffect(() => {
    setActiveTab('recommended');
  }, [
    context.playerCharId,
    context.frameAdv,
    context.driveBars,
    context.superStocks,
    context.inCorner,
    context.opponentHp,
  ]);

  const tabs = useMemo(() => {
    const items: Array<{ key: RouteTabKey; label: string; item: EvaluatedPunishRoute }> = [
      {
        key: 'recommended',
        label: result.recommended.isKill ? '可斩杀 KO' : '推荐最优',
        item: result.recommended,
      },
    ];
    if (result.maxDamage.route.id !== result.recommended.route.id) {
      items.push({
        key: 'maxDamage',
        label: '满资源最大伤',
        item: result.maxDamage,
      });
    }
    if (
      result.meterless.route.id !== result.recommended.route.id &&
      result.meterless.route.id !== result.maxDamage.route.id
    ) {
      items.push({
        key: 'meterless',
        label: '无资源保底',
        item: result.meterless,
      });
    }
    return items;
  }, [result]);

  const currentTab = tabs.find((t) => t.key === activeTab) ?? tabs[0];
  const activeRoute = currentTab.item;

  const costParts: string[] = [];
  if (activeRoute.route.driveCost > 0) costParts.push(`耗 ${activeRoute.route.driveCost} 斗气`);
  if (activeRoute.route.superCost > 0) {
    costParts.push(activeRoute.usesCA ? 'CA' : `SA${activeRoute.route.superCost}`);
  }
  const costText = costParts.length > 0 ? costParts.join(' · ') : '零消耗';

  const handleCopy = async () => {
    const text = `${charInfo.nameZh} (+${context.frameAdv}F · 约${activeRoute.effectiveDamage}伤): ${formatRouteAsText(activeRoute)}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="border border-[#16181F] bg-[#FCFBF8]/95">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#111318] bg-[#162246] px-2.5 py-1.5 text-white">
        <div className="text-[11px] font-black tracking-wide">
          当前状态最大伤确反 · 经典 6 键
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="flex items-center gap-1 border border-white/30 px-1.5 py-0.5 text-[10px] font-bold text-[#EAE5DA] hover:bg-white/15"
        >
          {copied ? <Check className="h-3 w-3 text-[#4EA87E]" /> : <Copy className="h-3 w-3" />}
          {copied ? '已复制' : '复制连段'}
        </button>
      </div>

      {/* State Snapshot Bar */}
      <div className="telemetry-mono flex flex-wrap items-center gap-1.5 border-b border-[#D5CFC2] bg-[#EAE5DA] px-2.5 py-1.5 text-[10px] font-bold text-[#111318]">
        <span className="bg-[#111318] px-1.5 py-0.5 text-white">+{context.frameAdv}F</span>
        <span
          className={
            context.burnout
              ? 'bg-[#C62828] px-1.5 py-0.5 text-white'
              : 'border border-[#B5AE9E] bg-[#FCFBF8] px-1.5 py-0.5'
          }
        >
          {context.burnout ? '烧干 Burnout' : `斗气 ${context.driveBars}格`}
        </span>
        <span
          className={
            context.isCA
              ? 'bg-[#991B1B] px-1.5 py-0.5 text-[#FDE68A]'
              : 'border border-[#B5AE9E] bg-[#FCFBF8] px-1.5 py-0.5'
          }
        >
          {context.isCA ? 'CA 残血' : `SA${context.superStocks}`}
        </span>
        <span className="border border-[#B5AE9E] bg-[#FCFBF8] px-1.5 py-0.5">
          {context.inCorner ? '版边' : '版中'}
        </span>
        <span className="ml-auto text-[#4E5361]">
          对手 {context.opponentHp.toLocaleString()} HP
        </span>
      </div>

      {/* Route Tabs */}
      {tabs.length > 1 && (
        <div className="flex border-b border-[#D5CFC2] bg-[#F4F1EA]">
          {tabs.map((t) => {
            const active = t.key === currentTab.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-2.5 py-1 text-[10px] font-black transition-colors ${
                  active
                    ? 'border-b-2 border-[#C62828] bg-[#FCFBF8] text-[#111318]'
                    : 'text-[#4E5361] hover:text-[#111318]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Damage / Resource Summary & Visual Classic Buttons */}
      <div className="space-y-2.5 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="telemetry-mono text-sm font-black text-[#111318]">
              ~{activeRoute.effectiveDamage.toLocaleString()} 伤
            </span>
            {activeRoute.isKill && (
              <span className="inline-flex items-center gap-0.5 bg-[#C62828] px-1.5 py-0.5 text-[9px] font-black text-white">
                <Skull className="h-2.5 w-2.5" />
                可斩杀 KO
              </span>
            )}
            {activeRoute.willBurnout && (
              <span className="inline-flex items-center gap-0.5 bg-[#B38222] px-1.5 py-0.5 text-[9px] font-black text-white">
                <Flame className="h-2.5 w-2.5" />
                会烧干
              </span>
            )}
            {context.actualDamage !== undefined && activeRoute.effectiveDamage > context.actualDamage && (
              <span className="telemetry-mono text-[10px] font-bold text-[#1D7A52]">
                +{(activeRoute.effectiveDamage - context.actualDamage).toLocaleString()} 提升
              </span>
            )}
          </div>
          <span className="telemetry-mono text-[10px] font-bold text-[#4E5361]">{costText}</span>
        </div>

        {/* Classic 6-Button Strip */}
        <div className="flex flex-wrap items-center gap-y-2 gap-x-1">
          {activeRoute.steps.map((step, idx) => {
            const parsed = parseClassicNotation(step.notation);
            const badgeCls = buttonBadgeStyle(
              parsed.category,
              parsed.buttonLabel === 'CA' || step.tag === 'CA'
            );
            return (
              <div key={`${step.notation}-${idx}`} className="flex items-center gap-1">
                {idx > 0 && (
                  <span className="telemetry-mono text-[10px] font-black text-[#9B9486]">→</span>
                )}
                <div className="flex flex-col items-center border border-[#D5CFC2] bg-[#F4F1EA] px-1.5 py-1">
                  <div className="flex items-center gap-0.5">
                    {parsed.directionLabel && (
                      <span className="telemetry-mono text-[11px] font-black text-[#111318]">
                        {parsed.directionLabel}
                      </span>
                    )}
                    <span
                      className={`telemetry-mono inline-flex min-w-[24px] items-center justify-center rounded-full border px-1.5 py-0.5 text-[9px] font-black leading-none ${badgeCls}`}
                    >
                      {parsed.buttonLabel}
                    </span>
                  </div>
                  <span className="mt-0.5 text-[9px] font-bold text-[#4E5361] whitespace-nowrap">
                    {step.labelZh}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {(activeRoute.route.note || activeRoute.route.title) && (
          <div className="text-[10px] text-[#4E5361]">
            <span className="font-bold text-[#111318]">{activeRoute.route.title}</span>
            {activeRoute.route.note ? ` · ${activeRoute.route.note}` : ''}
          </div>
        )}
      </div>
    </div>
  );
}

import {
  getPunishRoutesForCharacter,
  type ComboStep,
  type PunishComboRoute,
} from '../data/punishCombos';
import type { PunishSituationContext } from '../types/replay';

export type ClassicButtonCategory =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'od'
  | 'drive'
  | 'super';

export interface ParsedClassicInput {
  raw: string;
  directionLabel: string;
  buttonLabel: string;
  category: ClassicButtonCategory;
}

export interface EvaluatedPunishRoute {
  route: PunishComboRoute;
  steps: ComboStep[];
  effectiveDamage: number;
  willBurnout: boolean;
  isKill: boolean;
  usesCA: boolean;
}

export interface OptimalPunishResult {
  recommended: EvaluatedPunishRoute;
  maxDamage: EvaluatedPunishRoute;
  meterless: EvaluatedPunishRoute;
  extraDamage: number;
}

const DIRECTION_MAP: Array<[string, string]> = [
  ['236236', '↓↘→×2'],
  ['214214', '↓↙←×2'],
  ['63214', '→↘↓↙←'],
  ['41236', '←↙↓↘→'],
  ['[4]6', '蓄←→'],
  ['[2]8', '蓄↓↑'],
  ['720', '⟳⟳'],
  ['360', '⟳'],
  ['236', '↓↘→'],
  ['214', '↓↙←'],
  ['623', '→↓↘'],
  ['421', '←↓↙'],
  ['22', '↓↓'],
  ['j.', '跳'],
  ['1', '↙'],
  ['2', '↓'],
  ['3', '↘'],
  ['4', '←'],
  ['5', ''],
  ['6', '→'],
  ['7', '↖'],
  ['8', '↑'],
  ['9', '↗'],
];

function classifyButton(btn: string): ClassicButtonCategory {
  const b = btn.toUpperCase();
  if (b === 'DRC' || b === 'DR' || b === 'MP+MK') return 'drive';
  if (b === 'SA1' || b === 'SA2' || b === 'SA3' || b === 'CA' || b === 'PPP' || b === 'KKK') {
    return 'super';
  }
  if (b === 'PP' || b === 'KK' || b === 'LP+LK' || b === 'HP+HK') return 'od';
  if (b === 'LP' || b === 'LK') return 'light';
  if (b === 'MP' || b === 'MK') return 'medium';
  if (b === 'HP' || b === 'HK') return 'heavy';
  if (b === 'P' || b === 'K') return 'medium';
  return 'medium';
}

export function parseClassicNotation(notation: string): ParsedClassicInput {
  const raw = notation.trim();
  const upper = raw.toUpperCase();

  if (upper === 'DRC' || upper === 'DR') {
    return { raw, directionLabel: '', buttonLabel: upper, category: 'drive' };
  }
  if (upper === 'SA1' || upper === 'SA2' || upper === 'SA3' || upper === 'CA') {
    return { raw, directionLabel: '', buttonLabel: upper, category: 'super' };
  }

  for (const [prefix, glyph] of DIRECTION_MAP) {
    if (raw.startsWith(prefix)) {
      const rest = raw.slice(prefix.length);
      if (rest.length > 0) {
        return {
          raw,
          directionLabel: glyph,
          buttonLabel: rest.toUpperCase(),
          category: classifyButton(rest),
        };
      }
    }
  }

  return {
    raw,
    directionLabel: '',
    buttonLabel: upper,
    category: classifyButton(upper),
  };
}

function adaptStepsForCA(steps: ComboStep[], usesCA: boolean): ComboStep[] {
  if (!usesCA) return steps;
  return steps.map((st) => {
    const up = st.notation.toUpperCase();
    if (up === 'SA3') {
      return { ...st, notation: 'CA', labelZh: 'CA 残血', tag: 'CA' };
    }
    if (up === '720PPP') {
      return { ...st, labelZh: 'CA 终极打桩', tag: 'CA' };
    }
    return st;
  });
}

function evaluateRoute(
  route: PunishComboRoute,
  ctx: PunishSituationContext
): EvaluatedPunishRoute | null {
  if (route.minAdv > ctx.frameAdv) return null;
  if (route.cornerOnly && !ctx.inCorner) return null;
  if (route.superCost > ctx.superStocks) return null;

  let willBurnout = false;
  if (ctx.burnout) {
    if (route.driveCost > 0) return null;
  } else if (route.driveCost > 0) {
    if (ctx.driveBars <= 0) return null;
    if (route.driveCost > ctx.driveBars) {
      // Allow overspending by up to 2 bars (e.g. DRC 3 bars when holding 1-2 bars) -> triggers burnout
      if (route.driveCost <= ctx.driveBars + 2) {
        willBurnout = true;
      } else {
        return null;
      }
    }
  }

  const usesCA = ctx.isCA && route.superCost === 3;
  const effectiveDamage = route.damage + (usesCA ? (route.caBonus ?? 500) : 0);
  const isKill = ctx.opponentHp > 0 && effectiveDamage >= ctx.opponentHp;

  return {
    route,
    steps: adaptStepsForCA(route.steps, usesCA),
    effectiveDamage,
    willBurnout,
    isKill,
    usesCA,
  };
}

function resourceScore(r: EvaluatedPunishRoute): number {
  return (r.willBurnout ? 100 : 0) + r.route.superCost * 10 + r.route.driveCost;
}

export function resolveOptimalPunish(ctx: PunishSituationContext): OptimalPunishResult {
  const allRoutes = getPunishRoutesForCharacter(ctx.playerCharId);

  // Primary filter: reach check
  let candidates = allRoutes.filter((r) => r.minAdv <= ctx.frameAdv && r.maxRange >= ctx.distanceMeters);
  if (candidates.length === 0) {
    // Graceful fallback: pick routes matching minAdv with longest reach
    candidates = allRoutes.filter((r) => r.minAdv <= ctx.frameAdv);
  }
  if (candidates.length === 0) {
    // Final safety fallback: 4F meterless
    candidates = [allRoutes[0]];
  }

  const evaluated = candidates
    .map((r) => evaluateRoute(r, ctx))
    .filter((x): x is EvaluatedPunishRoute => x !== null);

  // Absolute safety fallback if nothing passed
  const safeFallback =
    evaluated.length > 0
      ? evaluated
      : [
          {
            route: allRoutes[0],
            steps: allRoutes[0].steps,
            effectiveDamage: allRoutes[0].damage,
            willBurnout: false,
            isKill: ctx.opponentHp > 0 && allRoutes[0].damage >= ctx.opponentHp,
            usesCA: false,
          },
        ];

  // 1) Meterless baseline (burnout-safe)
  const meterlessPool = safeFallback.filter(
    (e) => e.route.driveCost === 0 && e.route.superCost === 0
  );
  const meterless = (meterlessPool.length > 0 ? meterlessPool : safeFallback).reduce((best, cur) =>
    cur.effectiveDamage > best.effectiveDamage ? cur : best
  );

  // 2) Absolute max damage legal in current state (may burn out if higher)
  const maxDamage = safeFallback.reduce((best, cur) => {
    if (cur.effectiveDamage !== best.effectiveDamage) {
      return cur.effectiveDamage > best.effectiveDamage ? cur : best;
    }
    return resourceScore(cur) < resourceScore(best) ? cur : best;
  });

  // 3) Recommended optimal:
  //    - If any legal route kills, pick the cheapest kill (prefer non-burnout, lowest SA, lowest drive)
  //    - Else pick highest-damage non-burnout route (fallback to maxDamage)
  const killPool = safeFallback.filter((e) => e.isKill);
  let recommended: EvaluatedPunishRoute;
  if (killPool.length > 0) {
    recommended = [...killPool].sort((a, b) => {
      const diff = resourceScore(a) - resourceScore(b);
      if (diff !== 0) return diff;
      return b.effectiveDamage - a.effectiveDamage;
    })[0];
  } else {
    const noBurnoutPool = safeFallback.filter((e) => !e.willBurnout);
    const pool = noBurnoutPool.length > 0 ? noBurnoutPool : safeFallback;
    recommended = pool.reduce((best, cur) => {
      if (cur.effectiveDamage !== best.effectiveDamage) {
        return cur.effectiveDamage > best.effectiveDamage ? cur : best;
      }
      return resourceScore(cur) < resourceScore(best) ? cur : best;
    });
  }

  return {
    recommended,
    maxDamage,
    meterless,
    extraDamage: Math.max(0, recommended.effectiveDamage - (ctx.actualDamage ?? 0)),
  };
}

export function formatRouteAsText(evaluated: EvaluatedPunishRoute): string {
  return evaluated.steps.map((s) => `${s.notation}(${s.labelZh})`).join(' → ');
}

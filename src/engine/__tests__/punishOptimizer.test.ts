import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../data/characters';
import {
  CHARACTER_PUNISH_COMBOS,
  getPunishRoutesForCharacter,
  normalizePunishCharId,
} from '../../data/punishCombos';
import {
  formatRouteAsText,
  parseClassicNotation,
  resolveOptimalPunish,
} from '../punishOptimizer';
import type { PunishSituationContext } from '../../types/replay';

function ctx(overrides: Partial<PunishSituationContext> = {}): PunishSituationContext {
  return {
    playerCharId: 'ryu',
    frameAdv: 14,
    distanceMeters: 1.5,
    inCorner: false,
    driveBars: 6,
    burnout: false,
    superStocks: 3,
    isCA: false,
    playerHp: 8000,
    opponentHp: 10000,
    ...overrides,
  };
}

describe('punishOptimizer & 30-character Classic database', () => {
  it('covers all 30 characters in CHARACTERS with 4F/6F/8F/12F+ routes and valid Classic tokens', () => {
    const keys = Object.keys(CHARACTERS);
    expect(keys.length).toBe(30);

    for (const id of keys) {
      const routes = CHARACTER_PUNISH_COMBOS[id];
      expect(routes, `Missing punish combos for ${id}`).toBeDefined();
      expect(routes.some((r) => r.minAdv === 4 && r.driveCost === 0 && r.superCost === 0)).toBe(true);
      expect(routes.some((r) => r.minAdv === 6 && r.driveCost === 0 && r.superCost === 0)).toBe(true);
      expect(routes.some((r) => r.minAdv === 8 && r.driveCost === 0 && r.superCost === 0)).toBe(true);
      expect(routes.some((r) => r.minAdv >= 12 && r.driveCost === 0 && r.superCost === 0)).toBe(true);
      expect(routes.some((r) => r.minAdv >= 12 && r.superCost === 3)).toBe(true);

      for (const route of routes) {
        expect(route.damage).toBeGreaterThan(1000);
        expect(route.steps.length).toBeGreaterThan(0);
        for (const step of route.steps) {
          const parsed = parseClassicNotation(step.notation);
          expect(parsed.buttonLabel.length).toBeGreaterThan(0);
          // Ensure no raw unparsed leading digits remain inside buttonLabel
          expect(parsed.buttonLabel).not.toMatch(/^\d/);
        }
      }
    }
  });

  it('normalizes REFramework character aliases properly', () => {
    expect(normalizePunishCharId('gouki')).toBe('akuma');
    expect(normalizePunishCharId('gouki_akuma')).toBe('akuma');
    expect(normalizePunishCharId('M.Bison')).toBe('bison');
    expect(normalizePunishCharId('vega_mbison')).toBe('bison');
    expect(normalizePunishCharId('chun-li')).toBe('chunli');
    expect(normalizePunishCharId('dee_jay')).toBe('deejay');
    expect(normalizePunishCharId('e_honda')).toBe('ehonda');
    expect(normalizePunishCharId('A.K.I.')).toBe('aki');
    expect(normalizePunishCharId('c_viper')).toBe('cviper');
    expect(getPunishRoutesForCharacter('gouki')).toBe(CHARACTER_PUNISH_COMBOS.akuma);
  });

  it('disables DRC/OD when burned out and picks meterless route', () => {
    const res = resolveOptimalPunish(
      ctx({ burnout: true, driveBars: 0, superStocks: 0 })
    );
    expect(res.recommended.route.driveCost).toBe(0);
    expect(res.recommended.route.superCost).toBe(0);
    expect(res.recommended.willBurnout).toBe(false);
    expect(res.maxDamage.route.driveCost).toBe(0);
  });

  it('promotes SA3 to CA and adds CA damage bonus at <=25% HP with 3 super stocks', () => {
    const normal = resolveOptimalPunish(
      ctx({ playerCharId: 'ryu', playerHp: 8000, isCA: false, superStocks: 3, driveBars: 6 })
    );
    const ca = resolveOptimalPunish(
      ctx({ playerCharId: 'ryu', playerHp: 2000, isCA: true, superStocks: 3, driveBars: 6 })
    );
    expect(ca.recommended.usesCA).toBe(true);
    expect(ca.recommended.effectiveDamage).toBe(normal.recommended.effectiveDamage + 500);
    expect(ca.recommended.steps.some((s) => s.notation === 'CA')).toBe(true);
  });

  it('unlocks corner-only high-damage route when opponent is in the corner', () => {
    const mid = resolveOptimalPunish(ctx({ playerCharId: 'ryu', inCorner: false }));
    const corner = resolveOptimalPunish(ctx({ playerCharId: 'ryu', inCorner: true }));
    expect(corner.maxDamage.route.cornerOnly).toBe(true);
    expect(corner.maxDamage.effectiveDamage).toBeGreaterThan(mid.maxDamage.effectiveDamage);
  });

  it('selects lowest-resource lethal kill route when opponent HP is low', () => {
    const res = resolveOptimalPunish(
      ctx({
        playerCharId: 'ryu',
        frameAdv: 14,
        driveBars: 6,
        superStocks: 3,
        opponentHp: 2800,
      })
    );
    expect(res.recommended.isKill).toBe(true);
    expect(res.recommended.route.driveCost).toBe(0);
    expect(res.recommended.route.superCost).toBe(0);
    expect(res.maxDamage.effectiveDamage).toBeGreaterThan(res.recommended.effectiveDamage);
    expect(formatRouteAsText(res.recommended)).toContain('5HP');
  });

  it('flags willBurnout when overspending drive bars for DRC', () => {
    const res = resolveOptimalPunish(
      ctx({
        playerCharId: 'ryu',
        frameAdv: 14,
        driveBars: 1,
        burnout: false,
        superStocks: 0,
        opponentHp: 10000,
      })
    );
    // Recommended avoids burnout; maxDamage shows the higher-damage burnout option
    expect(res.recommended.willBurnout).toBe(false);
    expect(res.maxDamage.willBurnout).toBe(true);
    expect(res.maxDamage.effectiveDamage).toBeGreaterThan(res.recommended.effectiveDamage);
  });

  it('parses Classic directional motions and buttons cleanly', () => {
    expect(parseClassicNotation('2LP')).toEqual({
      raw: '2LP',
      directionLabel: '↓',
      buttonLabel: 'LP',
      category: 'light',
    });
    expect(parseClassicNotation('623HP')).toEqual({
      raw: '623HP',
      directionLabel: '→↓↘',
      buttonLabel: 'HP',
      category: 'heavy',
    });
    expect(parseClassicNotation('214PP')).toEqual({
      raw: '214PP',
      directionLabel: '↓↙←',
      buttonLabel: 'PP',
      category: 'od',
    });
    expect(parseClassicNotation('[2]8HK')).toEqual({
      raw: '[2]8HK',
      directionLabel: '蓄↓↑',
      buttonLabel: 'HK',
      category: 'heavy',
    });
    expect(parseClassicNotation('DRC')).toEqual({
      raw: 'DRC',
      directionLabel: '',
      buttonLabel: 'DRC',
      category: 'drive',
    });
    expect(parseClassicNotation('CA')).toEqual({
      raw: 'CA',
      directionLabel: '',
      buttonLabel: 'CA',
      category: 'super',
    });
  });
});

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ENTRANCE_BG,
  getCharacterEntranceBg,
  getWinnerCharacterId,
} from '../../data/characterBackgrounds';
import type { ReplayRecord } from '../../types/replay';

function makeReplay(winnerSide: 1 | 2, p1Char: string, p2Char: string): ReplayRecord {
  return {
    schemaVersion: '1.0',
    matchId: 'bg-test',
    playedAt: '2026-12-30T20:00:00+08:00',
    gameVersion: 'SF6 Test',
    playerSide: 1,
    p1: { name: 'P1', characterId: p1Char, mr: 1700 },
    p2: { name: 'P2', characterId: p2Char, mr: 1750 },
    winnerSide,
    rounds: [],
  };
}

describe('characterBackgrounds', () => {
  it('extracts winning character id for both P1 and P2 wins', () => {
    expect(getWinnerCharacterId(makeReplay(1, 'ryu', 'cammy'))).toBe('ryu');
    expect(getWinnerCharacterId(makeReplay(2, 'ryu', 'akuma'))).toBe('akuma');
    expect(getWinnerCharacterId(null)).toBe('jamie');
  });

  it('maps known characters to their unique official entrance artwork and falls back safely', () => {
    expect(getCharacterEntranceBg('ryu')).toBe('./assets/challengers/ryu.jpg');
    expect(getCharacterEntranceBg('KEN')).toBe('./assets/challengers/ken.jpg');
    expect(getCharacterEntranceBg('akuma')).toBe('./assets/challengers/akuma.jpg');
    expect(getCharacterEntranceBg('cammy')).toBe('./assets/challengers/cammy.jpg');
    expect(getCharacterEntranceBg('jamie')).toBe('./assets/challengers/jamie.jpg');
    expect(getCharacterEntranceBg('luke')).toBe('./assets/challengers/luke.jpg');
    expect(getCharacterEntranceBg('chunli')).toBe('./assets/challengers/chunli.jpg');
    expect(getCharacterEntranceBg('bison')).toBe('./assets/challengers/bison.jpg');
    expect(getCharacterEntranceBg('manon')).toBe('./assets/challengers/manon.jpg');
    expect(getCharacterEntranceBg('aki')).toBe('./assets/challengers/aki.jpg');
    expect(getCharacterEntranceBg('ehonda')).toBe('./assets/challengers/ehonda.jpg');
    expect(getCharacterEntranceBg('elena')).toBe('./assets/challengers/elena.jpg');
    expect(getCharacterEntranceBg('sagat')).toBe('./assets/challengers/sagat.jpg');
    expect(getCharacterEntranceBg('cviper')).toBe('./assets/challengers/cviper.jpg');
    expect(getCharacterEntranceBg('alex')).toBe('./assets/challengers/alex.jpg');
    expect(getCharacterEntranceBg('ingrid')).toBe('./assets/challengers/ingrid.jpg');
    expect(getCharacterEntranceBg('unmapped_char')).toBe(DEFAULT_ENTRANCE_BG);
  });

  it('normalizes alternate REFramework character IDs', () => {
    expect(getCharacterEntranceBg('gouki')).toBe('./assets/challengers/akuma.jpg');
    expect(getCharacterEntranceBg('gouki_akuma')).toBe('./assets/challengers/akuma.jpg');
    expect(getCharacterEntranceBg('chun-li')).toBe('./assets/challengers/chunli.jpg');
    expect(getCharacterEntranceBg('mbison')).toBe('./assets/challengers/bison.jpg');
    expect(getCharacterEntranceBg('M.Bison')).toBe('./assets/challengers/bison.jpg');
    expect(getCharacterEntranceBg('vega_mbison')).toBe('./assets/challengers/bison.jpg');
    expect(getCharacterEntranceBg('dee_jay')).toBe('./assets/challengers/deejay.jpg');
    expect(getCharacterEntranceBg('e_honda')).toBe('./assets/challengers/ehonda.jpg');
    expect(getCharacterEntranceBg('A.K.I.')).toBe('./assets/challengers/aki.jpg');
    expect(getCharacterEntranceBg('c_viper')).toBe('./assets/challengers/cviper.jpg');
  });
});

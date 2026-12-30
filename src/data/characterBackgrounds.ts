import type { ReplayRecord } from '../types/replay';

export const DEFAULT_ENTRANCE_BG = './assets/challengers/jamie.jpg';

/**
 * One official Capcom SF6 Challenger / character entrance artwork per fighter.
 * Stored locally under `public/assets/challengers/<id>.jpg` for offline reliability.
 */
export const CHARACTER_ENTRANCE_MAP: Record<string, string> = {
  ryu: './assets/challengers/ryu.jpg',
  ken: './assets/challengers/ken.jpg',
  akuma: './assets/challengers/akuma.jpg',
  cammy: './assets/challengers/cammy.jpg',
  jamie: './assets/challengers/jamie.jpg',
  luke: './assets/challengers/luke.jpg',
  chunli: './assets/challengers/chunli.jpg',
  guile: './assets/challengers/guile.jpg',
  juri: './assets/challengers/juri.jpg',
  bison: './assets/challengers/bison.jpg',
  jp: './assets/challengers/jp.jpg',
  ed: './assets/challengers/ed.jpg',
  zangief: './assets/challengers/zangief.jpg',
  rashid: './assets/challengers/rashid.jpg',
  marisa: './assets/challengers/marisa.jpg',
  deejay: './assets/challengers/deejay.jpg',
  terry: './assets/challengers/terry.jpg',
  mai: './assets/challengers/mai.jpg',
  manon: './assets/challengers/manon.jpg',
  aki: './assets/challengers/aki.jpg',
  kimberly: './assets/challengers/kimberly.jpg',
  lily: './assets/challengers/lily.jpg',
  blanka: './assets/challengers/blanka.jpg',
  ehonda: './assets/challengers/ehonda.jpg',
  dhalsim: './assets/challengers/dhalsim.jpg',
  elena: './assets/challengers/elena.jpg',
  sagat: './assets/challengers/sagat.jpg',
  cviper: './assets/challengers/cviper.jpg',
  alex: './assets/challengers/alex.jpg',
  ingrid: './assets/challengers/ingrid.jpg',
};

const CHARACTER_ID_ALIASES: Record<string, string> = {
  gouki: 'akuma',
  gouki_akuma: 'akuma',
  mbison: 'bison',
  vega: 'bison',
  vega_mbison: 'bison',
  'm.bison': 'bison',
  'm bison': 'bison',
  'chun-li': 'chunli',
  chun_li: 'chunli',
  'chun li': 'chunli',
  dee_jay: 'deejay',
  'dee jay': 'deejay',
  e_honda: 'ehonda',
  'e.honda': 'ehonda',
  'e honda': 'ehonda',
  honda: 'ehonda',
  'a.k.i.': 'aki',
  'a.k.i': 'aki',
  c_viper: 'cviper',
  'c.viper': 'cviper',
  'c viper': 'cviper',
};

function normalizeCharacterId(characterId: string): string {
  const key = (characterId || '').trim().toLowerCase();
  return CHARACTER_ID_ALIASES[key] ?? key;
}

export function getWinnerCharacterId(replay: ReplayRecord | null): string {
  if (!replay) return 'jamie';
  const winnerMeta = replay.winnerSide === 1 ? replay.p1 : replay.p2;
  return (winnerMeta?.characterId || 'jamie').toLowerCase();
}

export function getCharacterEntranceBg(characterId: string): string {
  const key = normalizeCharacterId(characterId);
  return CHARACTER_ENTRANCE_MAP[key] ?? DEFAULT_ENTRANCE_BG;
}

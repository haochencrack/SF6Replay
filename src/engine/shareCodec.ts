import type {
  AnalysisEvent,
  CompactSharedMatch,
  MatchAnalysis,
  ReplayRecord,
} from '../types/replay';

const SHARE_PREFIX = '#share=';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSharedMatch(
  replay: ReplayRecord,
  analysis: MatchAnalysis
): string {
  const compactEvents: AnalysisEvent[] = analysis.events.slice(0, 12).map((ev) => {
    const round = replay.rounds.find((r) => r.roundNumber === ev.roundNumber);
    let localFrames = ev.localFrames;
    if (!localFrames && round) {
      const idx = round.frames.findIndex((f) => f.frame >= ev.frame);
      if (idx >= 0) {
        const start = Math.max(0, idx - 22);
        const end = Math.min(round.frames.length, idx + 18);
        localFrames = round.frames.slice(start, end);
      }
    }
    return {
      ...ev,
      localFrames,
    };
  });

  const payload: CompactSharedMatch = {
    v: 1,
    matchId: replay.matchId,
    playedAt: replay.playedAt,
    gameVersion: replay.gameVersion,
    playerSide: analysis.perspectiveSide,
    p1: replay.p1,
    p2: replay.p2,
    winnerSide: replay.winnerSide,
    roundSummaries: analysis.roundSummaries,
    stats: analysis.stats,
    totalDamageTaken: analysis.totalDamageTaken,
    avoidableDamageTaken: analysis.avoidableDamageTaken,
    damageByCategory: analysis.damageByCategory,
    events: compactEvents,
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `${SHARE_PREFIX}${toBase64Url(bytes)}`;
}

export function decodeSharedMatch(hash: string): CompactSharedMatch | null {
  try {
    const trimmed = hash.trim();
    const raw = trimmed.startsWith(SHARE_PREFIX)
      ? trimmed.slice(SHARE_PREFIX.length)
      : trimmed;
    if (!raw) return null;
    const bytes = fromBase64Url(raw);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as CompactSharedMatch;
    if (!parsed || parsed.v !== 1 || !parsed.matchId || !Array.isArray(parsed.events)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sharedMatchToReplayAndAnalysis(shared: CompactSharedMatch): {
  replay: ReplayRecord;
  analysis: MatchAnalysis;
} {
  const replay: ReplayRecord = {
    schemaVersion: '1.0',
    matchId: shared.matchId,
    playedAt: shared.playedAt,
    gameVersion: shared.gameVersion,
    playerSide: shared.playerSide,
    p1: shared.p1,
    p2: shared.p2,
    winnerSide: shared.winnerSide,
    source: 'shared',
    rounds: shared.roundSummaries.map((rs) => ({
      roundNumber: rs.roundNumber,
      winnerSide: rs.winnerSide,
      frames: [],
    })),
  };

  const analysis: MatchAnalysis = {
    matchId: shared.matchId,
    perspectiveSide: shared.playerSide,
    playerCharId: shared.playerSide === 1 ? shared.p1.characterId : shared.p2.characterId,
    opponentCharId: shared.playerSide === 1 ? shared.p2.characterId : shared.p1.characterId,
    events: shared.events,
    totalDamageTaken: shared.totalDamageTaken,
    avoidableDamageTaken: shared.avoidableDamageTaken,
    stats: shared.stats,
    damageByCategory: shared.damageByCategory,
    roundSummaries: shared.roundSummaries,
  };

  return { replay, analysis };
}

export function buildShareUrl(replay: ReplayRecord, analysis: MatchAnalysis): string {
  const hash = encodeSharedMatch(replay, analysis);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${hash}`;
}

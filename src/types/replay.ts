export type FighterState =
  | 'idle'
  | 'walk_fwd'
  | 'walk_back'
  | 'crouch'
  | 'jump'
  | 'startup'
  | 'active'
  | 'recovery'
  | 'blockstun'
  | 'hitstun'
  | 'knockdown'
  | 'wakeup'
  | 'parry'
  | 'di'
  | 'drive_rush'
  | 'throw';

export type HitResult = 'none' | 'hit' | 'block' | 'counter' | 'punish_counter' | 'whiff';

export interface FighterFrameState {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  drive: number; // 0 - 60000
  burnout: boolean;
  superMeter: number; // 0 - 30000
  actionId: number;
  moveName: string;
  state: FighterState;
  moveFrame: number;
  recoveryLeft: number;
  stunLeft: number;
  frameAdv: number;
  hitResult: HitResult;
  pressedButton: boolean;
}

export interface FrameSnapshot {
  frame: number;
  p1: FighterFrameState;
  p2: FighterFrameState;
}

export interface PlayerMeta {
  name: string;
  characterId: string;
  mr: number;
  rankLabel?: string;
}

export interface RoundRecord {
  roundNumber: number;
  winnerSide: 1 | 2;
  frames: FrameSnapshot[];
}

export type ReplaySource = 'demo' | 'folder' | 'upload' | 'shared';

export interface ReplayRecord {
  schemaVersion: '1.0';
  matchId: string;
  playedAt: string; // ISO string
  gameVersion: string;
  playerSide: 1 | 2;
  p1: PlayerMeta;
  p2: PlayerMeta;
  winnerSide: 1 | 2;
  rounds: RoundRecord[];
  source?: ReplaySource;
  sourceFileName?: string;
}

export type AnalysisEventType =
  | 'frame_trap_caught'
  | 'fake_blockstring_gap'
  | 'missed_punish'
  | 'suboptimal_punish'
  | 'anti_air_miss'
  | 'di_unreacted'
  | 'shimmy_punished';

export type EventSeverity = 'critical' | 'warning' | 'info';

export interface PunishSituationContext {
  playerCharId: string;
  frameAdv: number;
  distanceMeters: number;
  inCorner: boolean;
  driveBars: number; // 0-6 (0 when burned out)
  burnout: boolean;
  superStocks: 0 | 1 | 2 | 3;
  isCA: boolean;
  playerHp: number;
  opponentHp: number;
  actualDamage?: number;
}

export interface AnalysisEvent {
  id: string;
  roundNumber: number;
  frame: number;
  timestampSec: number;
  timeLabel: string; // e.g. "R1 00:38"
  type: AnalysisEventType;
  severity: EventSeverity;
  title: string;
  summary: string;
  opponentMove: string;
  opponentSequence: string;
  playerAction: string;
  gapFrames?: number;
  frameAdvAtMoment?: number;
  distanceMeters: number;
  damageTaken: number;
  missedDamageEstimate?: number;
  deterministicAdvice: string;
  counterplayKey: string;
  punishContext?: PunishSituationContext;
  /** Optional local frame window embedded when loaded from a compact share link */
  localFrames?: FrameSnapshot[];
}

export interface MatchStats {
  frameTrapsCaught: number;
  fakeGapsMissed: number;
  missedPunishes: number;
  suboptimalPunishes: number;
  antiAirAttempts: number;
  antiAirSuccesses: number;
  diUnreacted: number;
  shimmyPunished: number;
}

export interface DamageByCategory {
  frameTrap: number;
  antiAir: number;
  di: number;
  shimmy: number;
  missedPunishOpportunity: number;
  other: number;
}

export interface RoundSummary {
  roundNumber: number;
  winnerSide: 1 | 2;
  durationSec: number;
  totalFrames: number;
  eventCount: number;
  damageTaken: number;
  avoidableDamageTaken: number;
}

export interface MatchAnalysis {
  matchId: string;
  perspectiveSide: 1 | 2;
  playerCharId: string;
  opponentCharId: string;
  events: AnalysisEvent[];
  totalDamageTaken: number;
  avoidableDamageTaken: number;
  stats: MatchStats;
  damageByCategory: DamageByCategory;
  roundSummaries: RoundSummary[];
}

export interface MasterCounterplayOption {
  label: string;
  percentage: number;
  successRate: number;
  avgImpact: string;
  riskLevel: 'safe' | 'balanced' | 'high_risk';
  note: string;
}

export interface MasterCounterplayEntry {
  key: string;
  matchupLabel: string;
  situationLabel: string;
  sampleSize: number;
  patchLabel: string;
  options: MasterCounterplayOption[];
}

export interface RecurringPattern {
  patternKey: string;
  opponentCharId: string;
  type: AnalysisEventType;
  signature: string; // e.g. "迅雷脚·中 → 轻派生"
  occurrences: number;
  matchesAffected: number;
  perMatchRate: number;
  totalDamage: number;
  totalMissedDamage: number;
  latestMatchId: string;
  latestEventId: string;
  latestRound: number;
  latestFrame: number;
  latestTimeLabel: string;
  takeaway: string;
}

export interface CharacterHabitSummary {
  opponentCharId: string;
  matches: number;
  wins: number;
  losses: number;
  winRate: number;
  totalEvents: number;
  totalDamageTaken: number;
  avoidableDamageTaken: number;
  avoidableRatio: number;
  frameTrapsCaught: number;
  fakeGapsMissed: number;
  missedPunishes: number;
  suboptimalPunishes: number;
  antiAirAttempts: number;
  antiAirSuccesses: number;
  diUnreacted: number;
  shimmyPunished: number;
  damageByCategory: DamageByCategory;
  topPatterns: RecurringPattern[];
  insights: string[];
}

export interface CompactSharedMatch {
  v: 1;
  matchId: string;
  playedAt: string;
  gameVersion: string;
  playerSide: 1 | 2;
  p1: PlayerMeta;
  p2: PlayerMeta;
  winnerSide: 1 | 2;
  roundSummaries: RoundSummary[];
  stats: MatchStats;
  totalDamageTaken: number;
  avoidableDamageTaken: number;
  damageByCategory: DamageByCategory;
  events: AnalysisEvent[];
}

export interface FrameNote {
  id: string;
  matchId: string;
  roundNumber: number;
  frame: number;
  text: string;
  createdAt: string;
}

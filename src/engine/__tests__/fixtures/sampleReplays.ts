import type { FighterFrameState, FrameSnapshot, ReplayRecord, RoundRecord } from '../../../types/replay';

function baseFighter(overrides: Partial<FighterFrameState>): FighterFrameState {
  return {
    x: 0,
    y: 0,
    hp: 10000,
    maxHp: 10000,
    drive: 60000,
    burnout: false,
    superMeter: 10000,
    actionId: 0,
    moveName: '站立待机',
    state: 'idle',
    moveFrame: 0,
    recoveryLeft: 0,
    stunLeft: 0,
    frameAdv: 0,
    hitResult: 'none',
    pressedButton: false,
    ...overrides,
  };
}

class RoundBuilder {
  frames: FrameSnapshot[] = [];
  p1Hp = 10000;
  p2Hp = 10000;
  p1Drive = 60000;
  p2Drive = 60000;
  p1X = -0.8;
  p2X = 0.8;
  frame = 1;

  push(p1: Partial<FighterFrameState>, p2: Partial<FighterFrameState>) {
    this.frames.push({
      frame: this.frame++,
      p1: baseFighter({
        x: this.p1X,
        hp: this.p1Hp,
        drive: this.p1Drive,
        burnout: this.p1Drive <= 0,
        ...p1,
      }),
      p2: baseFighter({
        x: this.p2X,
        hp: this.p2Hp,
        drive: this.p2Drive,
        burnout: this.p2Drive <= 0,
        ...p2,
      }),
    });
  }

  neutral(count: number, distance = 1.6) {
    this.p1X = Number((-distance / 2).toFixed(2));
    this.p2X = Number((distance / 2).toFixed(2));
    for (let i = 0; i < count; i++) {
      this.push(
        { state: i % 20 < 10 ? 'walk_fwd' : 'walk_back', moveName: '立回微移' },
        { state: i % 20 < 10 ? 'walk_back' : 'walk_fwd', moveName: '立回微移' }
      );
    }
  }

  /**
   * Simulates opponent (P2) doing moveA (guarded), leaving `gapFrames` empty frames,
   * then moveB hitting P1 as a Counter Hit (if P1 presses button) creating a true 1-3F Frame Trap.
   */
  p2FrameTrapCaught(opts: {
    moveA: string;
    moveAId: number;
    moveB: string;
    moveBId: number;
    gapFrames: number;
    playerButton: string;
    playerButtonId: number;
    distance: number;
    comboDamage: number;
    driveLoss?: number;
  }) {
    this.p1X = Number((-opts.distance / 2).toFixed(2));
    this.p2X = Number((opts.distance / 2).toFixed(2));

    // Move A startup + active (block)
    for (let i = 1; i <= 6; i++) {
      this.push(
        { state: 'crouch', moveName: '蹲防准备' },
        { state: 'startup', actionId: opts.moveAId, moveName: opts.moveA, moveFrame: i }
      );
    }
    this.p1Drive = Math.max(0, this.p1Drive - (opts.driveLoss ?? 3000));
    this.push(
      { state: 'blockstun', moveName: '防御硬直', stunLeft: 12, frameAdv: -2, hitResult: 'block' },
      { state: 'active', actionId: opts.moveAId, moveName: opts.moveA, moveFrame: 7, frameAdv: 2, hitResult: 'block' }
    );
    // Blockstun decays alongside P2 recovery
    const blockTail = 11;
    for (let i = 1; i <= blockTail; i++) {
      const remStun = Math.max(0, blockTail - i);
      const p2Rec = Math.max(0, blockTail - i - 1);
      this.push(
        { state: 'blockstun', moveName: '防御硬直', stunLeft: remStun, frameAdv: p2Rec - remStun },
        {
          state: p2Rec > 0 ? 'recovery' : 'startup',
          actionId: p2Rec > 0 ? opts.moveAId : opts.moveBId,
          moveName: p2Rec > 0 ? opts.moveA : opts.moveB,
          moveFrame: p2Rec > 0 ? 7 + i : 1,
          recoveryLeft: p2Rec,
          frameAdv: remStun - p2Rec,
        }
      );
    }

    // Gap frames: P1 leaves blockstun and presses 4F button!
    for (let g = 1; g <= opts.gapFrames; g++) {
      this.push(
        {
          state: 'startup',
          actionId: opts.playerButtonId,
          moveName: opts.playerButton,
          moveFrame: g,
          pressedButton: g === 1,
        },
        {
          state: 'startup',
          actionId: opts.moveBId,
          moveName: opts.moveB,
          moveFrame: 1 + g,
          pressedButton: g === 1,
        }
      );
    }

    // Counter hit lands on P1
    const starterDmg = Math.round(opts.comboDamage * 0.35);
    const followDmg = opts.comboDamage - starterDmg;
    this.p1Hp = Math.max(0, this.p1Hp - starterDmg);
    this.push(
      {
        state: 'hitstun',
        moveName: '受击(被康)',
        stunLeft: 18,
        frameAdv: -10,
        hitResult: 'counter',
      },
      {
        state: 'active',
        actionId: opts.moveBId,
        moveName: opts.moveB,
        moveFrame: 2 + opts.gapFrames,
        hitResult: 'counter',
        frameAdv: 10,
      }
    );
    // Hitstun + follow-up combo
    for (let i = 1; i <= 16; i++) {
      if (i === 9) {
        this.p1Hp = Math.max(0, this.p1Hp - followDmg);
      }
      this.push(
        {
          state: i < 13 ? 'hitstun' : 'knockdown',
          moveName: i < 13 ? '连段受击' : '倒地',
          stunLeft: Math.max(0, 16 - i),
          hitResult: i === 9 ? 'hit' : 'none',
        },
        {
          state: i < 8 ? 'recovery' : i === 9 ? 'active' : 'recovery',
          actionId: opts.moveBId + (i >= 8 ? 1 : 0),
          moveName: i >= 8 ? `${opts.moveB} → 追击连段` : opts.moveB,
          moveFrame: i,
          recoveryLeft: Math.max(0, 16 - i),
          hitResult: i === 9 ? 'hit' : 'none',
        }
      );
    }
    this.push(
      { state: 'wakeup', moveName: '起身' },
      { state: 'idle', moveName: '压制准备' }
    );
  }

  /**
   * Simulates a 4F+ fake blockstring gap where P1 keeps passively blocking.
   */
  p2FakeGapBlocked(opts: {
    moveA: string;
    moveAId: number;
    moveB: string;
    moveBId: number;
    gapFrames: number;
    distance: number;
  }) {
    this.p1X = Number((-opts.distance / 2).toFixed(2));
    this.p2X = Number((opts.distance / 2).toFixed(2));

    for (let i = 1; i <= 5; i++) {
      this.push(
        { state: 'crouch', moveName: '蹲防' },
        { state: 'startup', actionId: opts.moveAId, moveName: opts.moveA, moveFrame: i }
      );
    }
    this.p1Drive = Math.max(0, this.p1Drive - 2500);
    this.push(
      { state: 'blockstun', moveName: '防御硬直', stunLeft: 10, hitResult: 'block', frameAdv: -1 },
      { state: 'active', actionId: opts.moveAId, moveName: opts.moveA, moveFrame: 6, hitResult: 'block', frameAdv: 1 }
    );
    for (let i = 1; i <= 9; i++) {
      this.push(
        { state: 'blockstun', moveName: '防御硬直', stunLeft: Math.max(0, 9 - i) },
        { state: 'recovery', actionId: opts.moveAId, moveName: opts.moveA, moveFrame: 6 + i, recoveryLeft: Math.max(0, 9 - i) }
      );
    }
    // Gap where P1 passively blocks
    for (let g = 1; g <= opts.gapFrames; g++) {
      this.push(
        { state: 'crouch', moveName: '持续硬防', pressedButton: false },
        { state: 'startup', actionId: opts.moveBId, moveName: opts.moveB, moveFrame: g }
      );
    }
    this.p1Drive = Math.max(0, this.p1Drive - 3000);
    this.push(
      { state: 'blockstun', moveName: '防御硬直', stunLeft: 10, hitResult: 'block', frameAdv: 2 },
      { state: 'active', actionId: opts.moveBId, moveName: opts.moveB, moveFrame: opts.gapFrames + 1, hitResult: 'block', frameAdv: -2 }
    );
    for (let i = 1; i <= 10; i++) {
      this.push(
        { state: 'blockstun', moveName: '防御硬直', stunLeft: Math.max(0, 10 - i) },
        { state: 'recovery', actionId: opts.moveBId, moveName: opts.moveB, recoveryLeft: Math.max(0, 12 - i) }
      );
    }
  }

  /**
   * Simulates P2 throwing out an unsafe move on block where P1 misses the punish.
   */
  p2UnsafeMoveMissedPunish(opts: {
    move: string;
    moveId: number;
    frameAdvForP1: number; // positive = P2 is minus
    distance: number;
  }) {
    this.p1X = Number((-opts.distance / 2).toFixed(2));
    this.p2X = Number((opts.distance / 2).toFixed(2));

    for (let i = 1; i <= 6; i++) {
      this.push(
        { state: 'crouch', moveName: '蹲防' },
        { state: 'startup', actionId: opts.moveId, moveName: opts.move, moveFrame: i }
      );
    }
    this.p1Drive = Math.max(0, this.p1Drive - 3500);
    this.push(
      { state: 'blockstun', moveName: '防御硬直', stunLeft: 12, hitResult: 'block', frameAdv: opts.frameAdvForP1 },
      { state: 'active', actionId: opts.moveId, moveName: opts.move, moveFrame: 7, hitResult: 'block', frameAdv: -opts.frameAdvForP1 }
    );
    const totalRec = 12 + opts.frameAdvForP1;
    for (let i = 1; i <= totalRec; i++) {
      const p1Stun = Math.max(0, 12 - i);
      const p2Rec = Math.max(0, totalRec - i);
      this.push(
        {
          state: p1Stun > 0 ? 'blockstun' : 'idle',
          moveName: p1Stun > 0 ? '防御硬直' : '错失确反(未按)',
          stunLeft: p1Stun,
          frameAdv: p2Rec - p1Stun,
        },
        {
          state: p2Rec > 0 ? 'recovery' : 'idle',
          actionId: opts.moveId,
          moveName: opts.move,
          moveFrame: 7 + i,
          recoveryLeft: p2Rec,
          frameAdv: p1Stun - p2Rec,
        }
      );
    }
  }

  /**
   * Simulates P2 throwing out a massively unsafe move (-28F OD DP) and P1 only using a weak light punish.
   */
  p2SuboptimalPunish(opts: {
    move: string;
    moveId: number;
    frameAdvForP1: number;
    playerMove: string;
    playerMoveId: number;
    lightDamage: number;
    distance: number;
  }) {
    this.p1X = Number((-opts.distance / 2).toFixed(2));
    this.p2X = Number((opts.distance / 2).toFixed(2));

    for (let i = 1; i <= 5; i++) {
      this.push(
        { state: 'crouch', moveName: '蹲防' },
        { state: 'startup', actionId: opts.moveId, moveName: opts.move, moveFrame: i }
      );
    }
    this.push(
      { state: 'blockstun', moveName: '防御硬直', stunLeft: 10, hitResult: 'block', frameAdv: opts.frameAdvForP1 },
      { state: 'active', actionId: opts.moveId, moveName: opts.move, moveFrame: 6, hitResult: 'block', frameAdv: -opts.frameAdvForP1 }
    );
    const p2TotalRec = 10 + opts.frameAdvForP1;
    for (let i = 1; i <= 14; i++) {
      const p1Stun = Math.max(0, 10 - i);
      const p2Rec = Math.max(0, p2TotalRec - i);
      this.push(
        {
          state: p1Stun > 0 ? 'blockstun' : 'startup',
          actionId: p1Stun > 0 ? 0 : opts.playerMoveId,
          moveName: p1Stun > 0 ? '防御硬直' : opts.playerMove,
          stunLeft: p1Stun,
          moveFrame: p1Stun > 0 ? 0 : i - 10,
          frameAdv: p2Rec - p1Stun,
          pressedButton: i === 11,
        },
        {
          state: 'recovery',
          actionId: opts.moveId,
          moveName: opts.move,
          recoveryLeft: p2Rec,
          frameAdv: p1Stun - p2Rec,
        }
      );
    }
    // P1 lands weak light punish counter
    this.p2Hp = Math.max(0, this.p2Hp - opts.lightDamage);
    this.push(
      {
        state: 'active',
        actionId: opts.playerMoveId,
        moveName: opts.playerMove,
        moveFrame: 5,
        hitResult: 'punish_counter',
        frameAdv: 6,
      },
      {
        state: 'hitstun',
        moveName: '受击(确反)',
        stunLeft: 12,
        hitResult: 'punish_counter',
        frameAdv: -6,
      }
    );
    for (let i = 1; i <= 14; i++) {
      this.push(
        { state: i < 8 ? 'recovery' : 'idle', moveName: i < 8 ? opts.playerMove : '收招结束', recoveryLeft: Math.max(0, 8 - i) },
        { state: i < 12 ? 'hitstun' : 'idle', moveName: '受击恢复', stunLeft: Math.max(0, 12 - i) }
      );
    }
  }

  /**
   * Simulates a clean Punish Counter so punish ratios look realistic.
   */
  p2CleanPunishSuccess(opts: {
    move: string;
    moveId: number;
    frameAdvForP1: number;
    playerMove: string;
    playerMoveId: number;
    comboDamage: number;
    distance: number;
  }) {
    this.p1X = Number((-opts.distance / 2).toFixed(2));
    this.p2X = Number((opts.distance / 2).toFixed(2));
    this.push(
      { state: 'blockstun', moveName: '防御硬直', stunLeft: 6, hitResult: 'block', frameAdv: opts.frameAdvForP1 },
      { state: 'active', actionId: opts.moveId, moveName: opts.move, hitResult: 'block', frameAdv: -opts.frameAdvForP1 }
    );
    for (let i = 1; i <= 12; i++) {
      const p1Stun = Math.max(0, 6 - i);
      const p2Rec = Math.max(0, 6 + opts.frameAdvForP1 - i);
      this.push(
        {
          state: p1Stun > 0 ? 'blockstun' : 'startup',
          actionId: p1Stun > 0 ? 0 : opts.playerMoveId,
          moveName: p1Stun > 0 ? '防御硬直' : opts.playerMove,
          stunLeft: p1Stun,
          frameAdv: p2Rec - p1Stun,
          pressedButton: i === 7,
        },
        { state: 'recovery', actionId: opts.moveId, moveName: opts.move, recoveryLeft: p2Rec, frameAdv: p1Stun - p2Rec }
      );
    }
    this.p2Hp = Math.max(0, this.p2Hp - opts.comboDamage);
    this.push(
      { state: 'active', actionId: opts.playerMoveId, moveName: opts.playerMove, hitResult: 'punish_counter' },
      { state: 'hitstun', moveName: '受击(确反)', stunLeft: 20, hitResult: 'punish_counter' }
    );
    for (let i = 1; i <= 16; i++) {
      this.push(
        { state: i < 10 ? 'recovery' : 'idle', moveName: opts.playerMove },
        { state: i < 14 ? 'hitstun' : 'knockdown', moveName: '高伤连段受击' }
      );
    }
  }

  /**
   * Simulates P2 jumping in and landing hit because P1 didn't anti-air.
   */
  p2JumpInAntiAirMiss(opts: {
    jumpMove: string;
    jumpMoveId: number;
    comboDamage: number;
    distanceStart?: number;
  }) {
    const d0 = opts.distanceStart ?? 2.3;
    for (let i = 1; i <= 22; i++) {
      const t = i / 22;
      const dist = d0 - t * 1.1;
      const height = Math.max(0.42, Math.sin(t * 0.85 * Math.PI) * 1.8);
      this.p1X = Number((-dist / 2).toFixed(2));
      this.p2X = Number((dist / 2).toFixed(2));
      this.push(
        { state: i < 18 ? 'crouch' : 'idle', moveName: '未对空(地面发呆)' },
        {
          state: i < 18 ? 'jump' : 'startup',
          y: Number(height.toFixed(2)),
          actionId: opts.jumpMoveId,
          moveName: opts.jumpMove,
          moveFrame: i,
        }
      );
    }
    const starter = Math.round(opts.comboDamage * 0.3);
    this.p1Hp = Math.max(0, this.p1Hp - starter);
    this.push(
      { state: 'hitstun', moveName: '吃跳入', stunLeft: 18, hitResult: 'hit', frameAdv: -12 },
      { state: 'active', y: 0.45, actionId: opts.jumpMoveId, moveName: opts.jumpMove, hitResult: 'hit', frameAdv: 12 }
    );
    this.p1Hp = Math.max(0, this.p1Hp - (opts.comboDamage - starter));
    for (let i = 1; i <= 16; i++) {
      this.push(
        { state: i < 12 ? 'hitstun' : 'knockdown', moveName: i < 12 ? '跳入连段受击' : '倒地', stunLeft: Math.max(0, 16 - i) },
        { state: i < 10 ? 'active' : 'recovery', y: Math.max(0, 0.3 - i * 0.05), actionId: opts.jumpMoveId + 1, moveName: '跳入追击连段', recoveryLeft: Math.max(0, 12 - i) }
      );
    }
  }

  p1CleanAntiAir(opts: { jumpMove: string; jumpMoveId: number; antiAirMove: string; antiAirId: number; damage: number }) {
    for (let i = 1; i <= 16; i++) {
      const t = i / 20;
      const dist = 2.1 - t * 0.8;
      this.p1X = Number((-dist / 2).toFixed(2));
      this.p2X = Number((dist / 2).toFixed(2));
      this.push(
        { state: i >= 12 ? 'startup' : 'idle', actionId: i >= 12 ? opts.antiAirId : 0, moveName: i >= 12 ? opts.antiAirMove : '待机对空' },
        { state: 'jump', y: Number(Math.sin(t * Math.PI) * 1.7), actionId: opts.jumpMoveId, moveName: opts.jumpMove }
      );
    }
    this.p2Hp = Math.max(0, this.p2Hp - opts.damage);
    this.push(
      { state: 'active', actionId: opts.antiAirId, moveName: opts.antiAirMove, hitResult: 'hit' },
      { state: 'hitstun', y: 0.9, moveName: '被对空击落', stunLeft: 20, hitResult: 'hit' }
    );
    for (let i = 1; i <= 12; i++) {
      this.push(
        { state: 'recovery', actionId: opts.antiAirId, moveName: opts.antiAirMove, recoveryLeft: Math.max(0, 12 - i) },
        { state: 'knockdown', y: Math.max(0, 0.8 - i * 0.08), moveName: '击飞落地' }
      );
    }
  }

  p2DiUnreacted(comboDamage: number) {
    this.p1X = -0.8;
    this.p2X = 0.8;
    this.p2Drive = Math.max(0, this.p2Drive - 10000);
    for (let i = 1; i <= 26; i++) {
      this.push(
        { state: 'crouch', moveName: '版边僵住未返DI' },
        { state: 'di', actionId: 900, moveName: '斗气迸放 (DI)', moveFrame: i }
      );
    }
    this.p1Drive = Math.max(0, this.p1Drive - 15000);
    const starter = 800;
    this.p1Hp = Math.max(0, this.p1Hp - starter);
    this.push(
      { state: 'hitstun', moveName: '版边撞墙晕眩', stunLeft: 30, hitResult: 'hit', frameAdv: -25 },
      { state: 'active', actionId: 900, moveName: '斗气迸放 (DI)', hitResult: 'hit', frameAdv: 25 }
    );
    this.p1Hp = Math.max(0, this.p1Hp - (comboDamage - starter));
    for (let i = 1; i <= 20; i++) {
      this.push(
        { state: i < 16 ? 'hitstun' : 'knockdown', moveName: '版边DI高伤连段', stunLeft: Math.max(0, 20 - i) },
        { state: 'active', actionId: 901, moveName: 'DI撞墙追击连段', moveFrame: i }
      );
    }
  }

  p1ShimmyPunished(opts: { opponentMove: string; opponentMoveId: number; comboDamage: number }) {
    this.p1X = -0.7;
    this.p2X = 0.7;
    // P1 tries wakeup throw, P2 walks back slightly (shimmy)
    for (let i = 1; i <= 5; i++) {
      this.p2X = Number((0.7 + i * 0.09).toFixed(2));
      this.push(
        { state: 'throw', actionId: 800, moveName: '投技 (拆投失败)', moveFrame: i, pressedButton: i === 1 },
        { state: 'walk_back', moveName: '垫步后撤 (Shimmy)' }
      );
    }
    this.push(
      { state: 'throw', actionId: 800, moveName: '投技空挥', moveFrame: 6, hitResult: 'whiff', recoveryLeft: 23 },
      { state: 'startup', actionId: opts.opponentMoveId, moveName: opts.opponentMove, moveFrame: 1 }
    );
    for (let i = 1; i <= 8; i++) {
      this.push(
        { state: 'recovery', actionId: 800, moveName: '投技空挥硬直', recoveryLeft: 23 - i },
        { state: 'startup', actionId: opts.opponentMoveId, moveName: opts.opponentMove, moveFrame: 1 + i }
      );
    }
    const starter = Math.round(opts.comboDamage * 0.3);
    this.p1Hp = Math.max(0, this.p1Hp - starter);
    this.push(
      { state: 'hitstun', moveName: '被垫步确反(PC)', stunLeft: 24, hitResult: 'punish_counter', frameAdv: -18 },
      { state: 'active', actionId: opts.opponentMoveId, moveName: opts.opponentMove, hitResult: 'punish_counter', frameAdv: 18 }
    );
    this.p1Hp = Math.max(0, this.p1Hp - (opts.comboDamage - starter));
    for (let i = 1; i <= 18; i++) {
      this.push(
        { state: i < 14 ? 'hitstun' : 'knockdown', moveName: '垫步确反高伤连段', stunLeft: Math.max(0, 18 - i) },
        { state: i < 12 ? 'recovery' : 'idle', actionId: opts.opponentMoveId, moveName: `${opts.opponentMove} 确反连段` }
      );
    }
  }

  build(roundNumber: number, winnerSide: 1 | 2): RoundRecord {
    return { roundNumber, winnerSide, frames: this.frames };
  }
}

export function createDemoReplays(): ReplayRecord[] {
  // ── Demo 1: Ryu vs Ken (1-2 Loss) ──
  const r1k1 = new RoundBuilder();
  r1k1.neutral(140, 1.8);
  r1k1.p2FrameTrapCaught({
    moveA: '5MP',
    moveAId: 205,
    moveB: '2MP',
    moveBId: 215,
    gapFrames: 2,
    playerButton: '2LP',
    playerButtonId: 102,
    distance: 1.25,
    comboDamage: 2400,
  });
  r1k1.neutral(120, 1.5);
  r1k1.p2FakeGapBlocked({
    moveA: '5MP → 5HP TC',
    moveAId: 208,
    moveB: '轻迅雷',
    moveBId: 501,
    gapFrames: 5,
    distance: 1.45,
  });
  r1k1.neutral(110, 1.4);
  r1k1.p2FrameTrapCaught({
    moveA: '中迅雷',
    moveAId: 502,
    moveB: '轻派生',
    moveBId: 511,
    gapFrames: 2,
    playerButton: '2LP',
    playerButtonId: 102,
    distance: 1.32,
    comboDamage: 2100,
  });
  r1k1.neutral(100, 1.5);
  r1k1.p2UnsafeMoveMissedPunish({
    move: '重迅雷',
    moveId: 503,
    frameAdvForP1: 7,
    distance: 1.35,
  });
  r1k1.neutral(90, 1.6);

  const r2k1 = new RoundBuilder();
  r2k1.neutral(130, 1.7);
  r2k1.p2CleanPunishSuccess({
    move: '重龙尾',
    moveId: 520,
    frameAdvForP1: 9,
    playerMove: '5HP → 绿冲连段',
    playerMoveId: 209,
    comboDamage: 3200,
    distance: 1.4,
  });
  r2k1.neutral(150, 1.9);
  r2k1.p1CleanAntiAir({
    jumpMove: '前跳HK',
    jumpMoveId: 305,
    antiAirMove: '重升龙对空',
    antiAirId: 603,
    damage: 1400,
  });
  r2k1.neutral(100, 1.5);

  const r3k1 = new RoundBuilder();
  r3k1.neutral(160, 1.6);
  r3k1.p2FrameTrapCaught({
    moveA: '中迅雷',
    moveAId: 502,
    moveB: '轻派生',
    moveBId: 511,
    gapFrames: 2,
    playerButton: '2LP',
    playerButtonId: 102,
    distance: 1.28,
    comboDamage: 2600,
  });
  r3k1.neutral(110, 1.7);

  // ── Demo 2: Ryu vs Ken (1-2 Loss — repeats Ken habits!) ──
  const r1k2 = new RoundBuilder();
  r1k2.neutral(150, 1.5);
  r1k2.p2FrameTrapCaught({
    moveA: '中迅雷',
    moveAId: 502,
    moveB: '轻派生',
    moveBId: 511,
    gapFrames: 2,
    playerButton: '2LP',
    playerButtonId: 102,
    distance: 1.3,
    comboDamage: 2700,
  });
  r1k2.neutral(130, 1.4);
  r1k2.p1ShimmyPunished({
    opponentMove: '5HP',
    opponentMoveId: 209,
    comboDamage: 3100,
  });
  r1k2.neutral(90, 1.6);

  const r2k2 = new RoundBuilder();
  r2k2.neutral(140, 1.6);
  r2k2.p2SuboptimalPunish({
    move: 'OD升龙',
    moveId: 609,
    frameAdvForP1: 28,
    playerMove: '2LP',
    playerMoveId: 102,
    lightDamage: 650,
    distance: 1.15,
  });
  r2k2.neutral(160, 1.8);
  r2k2.p1CleanAntiAir({
    jumpMove: '前跳MK',
    jumpMoveId: 304,
    antiAirMove: '重升龙对空',
    antiAirId: 603,
    damage: 1400,
  });
  r2k2.neutral(100, 1.5);

  const r3k2 = new RoundBuilder();
  r3k2.neutral(120, 1.5);
  r3k2.p2FrameTrapCaught({
    moveA: '5MP',
    moveAId: 205,
    moveB: '2MP',
    moveBId: 215,
    gapFrames: 3,
    playerButton: '2LP',
    playerButtonId: 102,
    distance: 1.22,
    comboDamage: 2300,
  });
  r3k2.neutral(100, 1.5);
  r3k2.p2UnsafeMoveMissedPunish({
    move: '重迅雷',
    moveId: 503,
    frameAdvForP1: 7,
    distance: 1.4,
  });
  r3k2.neutral(80, 1.6);

  // ── Demo 3: Ryu vs Akuma (0-2 Loss) ──
  const r1a1 = new RoundBuilder();
  r1a1.neutral(140, 2.0);
  r1a1.p2JumpInAntiAirMiss({
    jumpMove: '前跳HK',
    jumpMoveId: 305,
    comboDamage: 2800,
  });
  r1a1.neutral(110, 1.5);
  r1a1.p2FakeGapBlocked({
    moveA: '5MP',
    moveAId: 205,
    moveB: '百鬼袭',
    moveBId: 550,
    gapFrames: 4,
    distance: 1.5,
  });
  r1a1.neutral(120, 1.6);
  r1a1.p2DiUnreacted(3100);
  r1a1.neutral(80, 1.7);

  const r2a1 = new RoundBuilder();
  r2a1.neutral(150, 2.1);
  r2a1.p2JumpInAntiAirMiss({
    jumpMove: '重百鬼',
    jumpMoveId: 552,
    comboDamage: 2500,
  });
  r2a1.neutral(120, 1.5);
  r2a1.p2FrameTrapCaught({
    moveA: '5HK',
    moveAId: 210,
    moveB: '2MP',
    moveBId: 215,
    gapFrames: 2,
    playerButton: '2LP',
    playerButtonId: 102,
    distance: 1.2,
    comboDamage: 2900,
  });
  r2a1.neutral(90, 1.6);

  // ── Demo 4: Ryu vs Cammy (2-1 Win) ──
  const r1c1 = new RoundBuilder();
  r1c1.neutral(140, 1.7);
  r1c1.p2FrameTrapCaught({
    moveA: '5HP',
    moveAId: 209,
    moveB: '2MP',
    moveBId: 215,
    gapFrames: 3,
    playerButton: '2LP',
    playerButtonId: 102,
    distance: 1.3,
    comboDamage: 2100,
  });
  r1c1.neutral(150, 1.6);
  r1c1.p2UnsafeMoveMissedPunish({
    move: '螺旋箭',
    moveId: 540,
    frameAdvForP1: 12,
    distance: 1.25,
  });
  r1c1.neutral(100, 1.6);

  const r2c1 = new RoundBuilder();
  r2c1.neutral(120, 1.8);
  r2c1.p1CleanAntiAir({
    jumpMove: '前跳HK',
    jumpMoveId: 305,
    antiAirMove: '重升龙对空',
    antiAirId: 603,
    damage: 1400,
  });
  r2c1.neutral(130, 1.5);
  r2c1.p2CleanPunishSuccess({
    move: '加农钉',
    moveId: 605,
    frameAdvForP1: 26,
    playerMove: '5HP (PC) → 绿冲连段',
    playerMoveId: 209,
    comboDamage: 3800,
    distance: 1.2,
  });
  r2c1.neutral(100, 1.5);

  const r3c1 = new RoundBuilder();
  r3c1.neutral(130, 1.7);
  r3c1.p2CleanPunishSuccess({
    move: '螺旋箭',
    moveId: 540,
    frameAdvForP1: 12,
    playerMove: '2MK → 重升龙',
    playerMoveId: 216,
    comboDamage: 2600,
    distance: 1.3,
  });
  r3c1.neutral(140, 1.8);
  r3c1.p1CleanAntiAir({
    jumpMove: '空中俯冲踢',
    jumpMoveId: 311,
    antiAirMove: '2HP',
    antiAirId: 219,
    damage: 900,
  });
  r3c1.neutral(90, 1.5);

  return [
    {
      schemaVersion: '1.0',
      matchId: 'demo-ryu-vs-ken-01',
      playedAt: '2026-12-30T19:42:00+08:00',
      gameVersion: 'SF6 2026.12 (示范数据)',
      playerSide: 1,
      p1: { name: 'You (示例玩家)', characterId: 'ryu', mr: 1712, rankLabel: 'Master' },
      p2: { name: 'ShoryuKing_JP', characterId: 'ken', mr: 1784, rankLabel: 'Master' },
      winnerSide: 2,
      rounds: [r1k1.build(1, 2), r2k1.build(2, 1), r3k1.build(3, 2)],
      source: 'demo',
    },
    {
      schemaVersion: '1.0',
      matchId: 'demo-ryu-vs-ken-02',
      playedAt: '2026-12-30T19:55:00+08:00',
      gameVersion: 'SF6 2026.12 (示范数据)',
      playerSide: 1,
      p1: { name: 'You (示例玩家)', characterId: 'ryu', mr: 1705, rankLabel: 'Master' },
      p2: { name: 'JinraiRush99', characterId: 'ken', mr: 1821, rankLabel: 'High Master' },
      winnerSide: 2,
      rounds: [r1k2.build(1, 2), r2k2.build(2, 1), r3k2.build(3, 2)],
      source: 'demo',
    },
    {
      schemaVersion: '1.0',
      matchId: 'demo-ryu-vs-akuma-01',
      playedAt: '2026-12-30T20:06:00+08:00',
      gameVersion: 'SF6 2026.12 (示范数据)',
      playerSide: 1,
      p1: { name: 'You (示例玩家)', characterId: 'ryu', mr: 1698, rankLabel: 'Master' },
      p2: { name: 'Satsui_No_Hado', characterId: 'akuma', mr: 1856, rankLabel: 'Grand Master' },
      winnerSide: 2,
      rounds: [r1a1.build(1, 2), r2a1.build(2, 2)],
      source: 'demo',
    },
    {
      schemaVersion: '1.0',
      matchId: 'demo-ryu-vs-cammy-01',
      playedAt: '2026-12-30T20:14:00+08:00',
      gameVersion: 'SF6 2026.12 (示范数据)',
      playerSide: 1,
      p1: { name: 'You (示例玩家)', characterId: 'ryu', mr: 1715, rankLabel: 'Master' },
      p2: { name: 'DeltaRed_ACE', characterId: 'cammy', mr: 1742, rankLabel: 'Master' },
      winnerSide: 1,
      rounds: [r1c1.build(1, 2), r2c1.build(2, 1), r3c1.build(3, 1)],
      source: 'demo',
    },
  ];
}

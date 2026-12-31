export type ComboStepTag = 'PC' | 'OD' | 'DRC' | '蓄力' | '版边' | 'SA' | 'CA';

export interface ComboStep {
  notation: string;
  labelZh: string;
  tag?: ComboStepTag;
}

export interface PunishComboRoute {
  id: string;
  tier: '4f' | '6f' | '8f' | 'heavy';
  title: string;
  minAdv: number;
  maxRange: number;
  cornerOnly?: boolean;
  driveCost: number;
  superCost: 0 | 1 | 2 | 3;
  damage: number;
  caBonus?: number;
  steps: ComboStep[];
  note?: string;
}

const s = (notation: string, labelZh: string, tag?: ComboStepTag): ComboStep =>
  tag ? { notation, labelZh, tag } : { notation, labelZh };

const SA1: ComboStep = s('SA1', 'SA1', 'SA');
const SA2: ComboStep = s('SA2', 'SA2', 'SA');
const SA3: ComboStep = s('SA3', 'SA3', 'SA');
const DRC: ComboStep = s('DRC', '绿冲', 'DRC');

function makeKit(
  prefix: string,
  spec: {
    // 4F
    f4Base: { dmg: number; steps: ComboStep[]; range?: number };
    f4Sa3: { dmg: number; steps: ComboStep[]; caBonus?: number };
    // 6F
    f6Base: { dmg: number; steps: ComboStep[]; range?: number; note?: string };
    f6Drc: { dmg: number; steps: ComboStep[]; driveCost?: number };
    f6Sa3: { dmg: number; steps: ComboStep[]; driveCost?: number; caBonus?: number };
    // 8F
    f8Base: { dmg: number; steps: ComboStep[]; range?: number };
    f8Drc: { dmg: number; steps: ComboStep[]; driveCost?: number };
    f8Sa3: { dmg: number; steps: ComboStep[]; driveCost?: number; caBonus?: number };
    // 12F+ Big Punish Counter
    pcBase: { dmg: number; steps: ComboStep[]; range?: number; note?: string };
    pcOd: { dmg: number; driveCost: number; steps: ComboStep[]; note?: string };
    pcSa1: { dmg: number; driveCost: number; steps: ComboStep[]; note?: string };
    pcSa2: { dmg: number; driveCost: number; steps: ComboStep[]; note?: string };
    pcMax: { dmg: number; driveCost: number; steps: ComboStep[]; caBonus?: number; note?: string };
    pcCorner?: {
      dmg: number;
      driveCost: number;
      superCost: 0 | 1 | 2 | 3;
      steps: ComboStep[];
      caBonus?: number;
      note?: string;
    };
  }
): PunishComboRoute[] {
  const routes: PunishComboRoute[] = [
    {
      id: `${prefix}-4f-0`,
      tier: '4f',
      title: '4F 轻击确反',
      minAdv: 4,
      maxRange: spec.f4Base.range ?? 1.55,
      driveCost: 0,
      superCost: 0,
      damage: spec.f4Base.dmg,
      steps: spec.f4Base.steps,
      note: '无资源保底，适用于轻击 -4F~-5F 破绽',
    },
    {
      id: `${prefix}-4f-sa3`,
      tier: '4f',
      title: '4F 起手 SA3 斩杀',
      minAdv: 4,
      maxRange: spec.f4Base.range ?? 1.55,
      driveCost: 0,
      superCost: 3,
      damage: spec.f4Sa3.dmg,
      caBonus: spec.f4Sa3.caBonus ?? 500,
      steps: spec.f4Sa3.steps,
      note: '轻击确反直接收尾 SA3/CA',
    },
    {
      id: `${prefix}-6f-0`,
      tier: '6f',
      title: '6F 中击确反',
      minAdv: 6,
      maxRange: spec.f6Base.range ?? 1.75,
      driveCost: 0,
      superCost: 0,
      damage: spec.f6Base.dmg,
      steps: spec.f6Base.steps,
      note: spec.f6Base.note ?? '不耗斗气保底连',
    },
    {
      id: `${prefix}-6f-drc`,
      tier: '6f',
      title: '6F 绿冲延长',
      minAdv: 6,
      maxRange: spec.f6Base.range ?? 1.75,
      driveCost: spec.f6Drc.driveCost ?? 3,
      superCost: 0,
      damage: spec.f6Drc.dmg,
      steps: spec.f6Drc.steps,
      note: '花 3 格斗气绿冲拿高伤与搬运',
    },
    {
      id: `${prefix}-6f-sa3`,
      tier: '6f',
      title: '6F 绿冲 SA3 爆发',
      minAdv: 6,
      maxRange: spec.f6Base.range ?? 1.75,
      driveCost: spec.f6Sa3.driveCost ?? 3,
      superCost: 3,
      damage: spec.f6Sa3.dmg,
      caBonus: spec.f6Sa3.caBonus ?? 500,
      steps: spec.f6Sa3.steps,
    },
    {
      id: `${prefix}-8f-0`,
      tier: '8f',
      title: '8F 主力确反',
      minAdv: 8,
      maxRange: spec.f8Base.range ?? 2.15,
      driveCost: 0,
      superCost: 0,
      damage: spec.f8Base.dmg,
      steps: spec.f8Base.steps,
      note: '中远距确反保底路线',
    },
    {
      id: `${prefix}-8f-drc`,
      tier: '8f',
      title: '8F 绿冲最优连',
      minAdv: 8,
      maxRange: spec.f8Base.range ?? 2.15,
      driveCost: spec.f8Drc.driveCost ?? 3,
      superCost: 0,
      damage: spec.f8Drc.dmg,
      steps: spec.f8Drc.steps,
    },
    {
      id: `${prefix}-8f-sa3`,
      tier: '8f',
      title: '8F 绿冲 SA3 收尾',
      minAdv: 8,
      maxRange: spec.f8Base.range ?? 2.15,
      driveCost: spec.f8Sa3.driveCost ?? 3,
      superCost: 3,
      damage: spec.f8Sa3.dmg,
      caBonus: spec.f8Sa3.caBonus ?? 500,
      steps: spec.f8Sa3.steps,
    },
    {
      id: `${prefix}-pc-0`,
      tier: 'heavy',
      title: '大破绽无资源 PC',
      minAdv: 12,
      maxRange: spec.pcBase.range ?? 1.95,
      driveCost: 0,
      superCost: 0,
      damage: spec.pcBase.dmg,
      steps: spec.pcBase.steps,
      note: spec.pcBase.note ?? '烧干或省资源时也能稳定打出的保底大确反',
    },
    {
      id: `${prefix}-pc-od`,
      tier: 'heavy',
      title: '大破绽 OD/DRC 最优',
      minAdv: 12,
      maxRange: spec.pcBase.range ?? 1.95,
      driveCost: spec.pcOd.driveCost,
      superCost: 0,
      damage: spec.pcOd.dmg,
      steps: spec.pcOd.steps,
      note: spec.pcOd.note ?? '不交 SA 时的实用高伤确反',
    },
    {
      id: `${prefix}-pc-sa1`,
      tier: 'heavy',
      title: '大破绽 SA1 补伤',
      minAdv: 12,
      maxRange: spec.pcBase.range ?? 1.95,
      driveCost: spec.pcSa1.driveCost,
      superCost: 1,
      damage: spec.pcSa1.dmg,
      steps: spec.pcSa1.steps,
      note: spec.pcSa1.note,
    },
    {
      id: `${prefix}-pc-sa2`,
      tier: 'heavy',
      title: '大破绽 SA2 爆发',
      minAdv: 12,
      maxRange: spec.pcBase.range ?? 1.95,
      driveCost: spec.pcSa2.driveCost,
      superCost: 2,
      damage: spec.pcSa2.dmg,
      steps: spec.pcSa2.steps,
      note: spec.pcSa2.note,
    },
    {
      id: `${prefix}-pc-max`,
      tier: 'heavy',
      title: '满资源最大伤 Cashout',
      minAdv: 12,
      maxRange: spec.pcBase.range ?? 1.95,
      driveCost: spec.pcMax.driveCost,
      superCost: 3,
      damage: spec.pcMax.dmg,
      caBonus: spec.pcMax.caBonus ?? 500,
      steps: spec.pcMax.steps,
      note: spec.pcMax.note ?? '双绿冲/OD 接 SA3 最大化伤害',
    },
  ];

  if (spec.pcCorner) {
    routes.push({
      id: `${prefix}-pc-corner`,
      tier: 'heavy',
      title: '版边限定最大伤 PC',
      minAdv: 12,
      maxRange: spec.pcBase.range ?? 1.95,
      cornerOnly: true,
      driveCost: spec.pcCorner.driveCost,
      superCost: spec.pcCorner.superCost,
      damage: spec.pcCorner.dmg,
      caBonus: spec.pcCorner.caBonus ?? 500,
      steps: spec.pcCorner.steps,
      note: spec.pcCorner.note ?? '版边墙体反弹/追加限定高伤路线',
    });
  }

  return routes;
}

export const CHARACTER_PUNISH_COMBOS: Record<string, PunishComboRoute[]> = {
  // 1. Ryu
  ryu: makeKit('ryu', {
    f4Base: {
      dmg: 1450,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重升龙')],
    },
    f4Sa3: {
      dmg: 3250,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重升龙'), SA3],
    },
    f6Base: {
      dmg: 1980,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2MP', '蹲中拳'), s('214HP', '重旋风')],
    },
    f6Drc: {
      dmg: 2850,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('214HK', '重波掌'), s('623HP', '重升龙')],
    },
    f6Sa3: {
      dmg: 4780,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('214HK', '重波掌'), s('623HP', '重升龙'), SA3],
    },
    f8Base: {
      dmg: 2450,
      range: 2.25,
      steps: [s('2MK', '蹲中脚', 'PC'), s('214HP', '重波掌')],
    },
    f8Drc: {
      dmg: 3180,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('214HK', '重驴踢')],
    },
    f8Sa3: {
      dmg: 5050,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('623HP', '重升龙'), SA3],
    },
    pcBase: {
      dmg: 2980,
      steps: [s('5HP', '站重拳', 'PC'), s('6HP', '大足刀'), s('214HP', '重波掌')],
    },
    pcOd: {
      dmg: 3820,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('6HP', '大足刀'), s('214PP', 'OD波掌', 'OD'), s('623HP', '重升龙')],
    },
    pcSa1: {
      dmg: 4350,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('6HP', '大足刀'), s('214PP', 'OD波掌', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4920,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('6HP', '大足刀'), SA2],
    },
    pcMax: {
      dmg: 6180,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        s('6HP', '大足刀'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('214PP', 'OD波掌', 'OD'),
        s('623HP', '重升龙'),
        SA3,
      ],
    },
    pcCorner: {
      dmg: 6580,
      driveCost: 6,
      superCost: 3,
      steps: [
        s('5HP', '站重拳', 'PC'),
        s('214PP', 'OD波掌', 'OD'),
        s('6HP', '大足刀', '版边'),
        DRC,
        s('4HP', '后重拳'),
        s('214HP', '重驴踢'),
        s('623HP', '重升龙'),
        SA3,
      ],
    },
  }),

  // 2. Ken
  ken: makeKit('ken', {
    f4Base: {
      dmg: 1480,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重升龙')],
    },
    f4Sa3: {
      dmg: 3280,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重升龙'), SA3],
    },
    f6Base: {
      dmg: 2150,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5MP', '站中拳'), s('5HP', 'TC重拳'), s('236MK', '中迅雷')],
    },
    f6Drc: {
      dmg: 2950,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('6HK', '奋迅踢'), s('623HP', '重升龙')],
    },
    f6Sa3: {
      dmg: 4860,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('6HK', '奋迅踢'), s('623HP', '重升龙'), SA3],
    },
    f8Base: {
      dmg: 2680,
      range: 2.3,
      steps: [s('5HK', '站重脚', 'PC'), s('6KK', '奋迅龙尾', 'DRC'), s('623LP', '轻升龙')],
    },
    f8Drc: {
      dmg: 3280,
      steps: [s('5MK', '站中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('623HP', '重升龙')],
    },
    f8Sa3: {
      dmg: 5180,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '重升龙'), SA3],
    },
    pcBase: {
      dmg: 3060,
      steps: [s('5HK', '站重脚', 'PC'), s('6KK', '奋迅', 'DRC'), s('5HP', '站重拳'), s('214HK', '重旋风')],
    },
    pcOd: {
      dmg: 3740,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214PP', 'OD旋风', 'OD'), s('6KK', '奋迅', 'DRC'), s('623HP', '重升龙')],
    },
    pcSa1: {
      dmg: 4320,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214PP', 'OD旋风', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4780,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重迅雷'), SA2],
    },
    pcMax: {
      dmg: 6050,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        s('2MP', '蹲中拳'),
        DRC,
        s('5HP', '站重拳'),
        s('6KK', '奋迅龙尾', 'DRC'),
        s('623HP', '重升龙'),
        SA3,
      ],
    },
    pcCorner: {
      dmg: 6380,
      driveCost: 5,
      superCost: 3,
      steps: [
        s('5HK', '站重脚', 'PC'),
        s('5HP', '站重拳', '版边'),
        s('236KK', 'OD龙尾', 'OD'),
        s('2MP', '蹲中拳'),
        DRC,
        s('5HP', '站重拳'),
        s('623HP', '重升龙'),
        SA3,
      ],
    },
  }),

  // 3. Akuma
  akuma: makeKit('akuma', {
    f4Base: {
      dmg: 1580,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '豪升龙')],
    },
    f4Sa3: {
      dmg: 3380,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '豪升龙'), SA3],
    },
    f6Base: {
      dmg: 2250,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5MP', '站中拳'), s('214HP', '重金刚灼')],
    },
    f6Drc: {
      dmg: 3120,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('623HP', '豪升龙')],
    },
    f6Sa3: {
      dmg: 5050,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('623HP', '豪升龙'), SA3],
    },
    f8Base: {
      dmg: 2780,
      range: 2.25,
      steps: [s('4HK', '后重脚', 'PC'), s('214HP', '重金刚灼')],
    },
    f8Drc: {
      dmg: 3450,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('214HP', '重金刚灼')],
    },
    f8Sa3: {
      dmg: 5380,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('623HP', '豪升龙'), SA3],
    },
    pcBase: {
      dmg: 3250,
      steps: [s('5HP', '站重拳', 'PC'), s('4HK', '后重脚'), s('214HP', '重金刚灼')],
    },
    pcOd: {
      dmg: 4050,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD金刚灼', 'OD'), s('4HK', '后重脚'), s('623HP', '豪升龙')],
    },
    pcSa1: {
      dmg: 4620,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD金刚灼', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5180,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HK', '后重脚'), SA2],
    },
    pcMax: {
      dmg: 6420,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('4HK', '后重脚'),
        s('214PP', 'OD金刚灼', 'OD'),
        s('623HP', '豪升龙'),
        SA3,
      ],
    },
    pcCorner: {
      dmg: 6780,
      driveCost: 6,
      superCost: 3,
      steps: [
        s('5HP', '站重拳', 'PC'),
        s('214PP', 'OD金刚灼', 'OD'),
        s('4HK', '后重脚', '版边'),
        DRC,
        s('5HP', '站重拳'),
        s('214KK', 'OD百鬼', 'OD'),
        s('623HP', '豪升龙'),
        SA3,
      ],
    },
  }),

  // 4. Cammy
  cammy: makeKit('cammy', {
    f4Base: {
      dmg: 1420,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('236HK', '重螺旋箭')],
    },
    f4Sa3: {
      dmg: 3220,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('236HK', '重螺旋箭'), SA3],
    },
    f6Base: {
      dmg: 2040,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5HP', '站重拳'), s('236HK', '重螺旋箭')],
    },
    f6Drc: {
      dmg: 2880,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('236HK', '重螺旋箭')],
    },
    f6Sa3: {
      dmg: 4720,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('623HK', '重加农钉'), SA3],
    },
    f8Base: {
      dmg: 2480,
      range: 2.2,
      steps: [s('5HP', '站重拳', 'PC'), s('236HK', '重螺旋箭')],
    },
    f8Drc: {
      dmg: 3120,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HK', '后重脚'), s('236HK', '重螺旋箭')],
    },
    f8Sa3: {
      dmg: 5020,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HK', '后重脚'), s('623HK', '重加农钉'), SA3],
    },
    pcBase: {
      dmg: 2920,
      steps: [s('5HK', '站重脚', 'PC'), s('4HK', '后重脚'), s('236HK', '重螺旋箭')],
    },
    pcOd: {
      dmg: 3680,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236KK', 'OD螺旋箭', 'OD'), s('623HK', '重加农钉')],
    },
    pcSa1: {
      dmg: 4220,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236KK', 'OD螺旋箭', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4680,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HK', '后重脚'), s('214KK', 'OD空袭', 'OD'), SA2],
    },
    pcMax: {
      dmg: 5980,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('4HK', '后重脚'),
        s('236KK', 'OD螺旋箭', 'OD'),
        s('623HK', '重加农钉'),
        SA3,
      ],
    },
    pcCorner: {
      dmg: 6260,
      driveCost: 5,
      superCost: 3,
      steps: [
        s('5HK', '站重脚', 'PC'),
        s('4HK', '后重脚', '版边'),
        s('236KK', 'OD螺旋箭', 'OD'),
        DRC,
        s('5HP', '站重拳'),
        s('623HK', '重加农钉'),
        SA3,
      ],
    },
  }),

  // 5. Luke
  luke: makeKit('luke', {
    f4Base: {
      dmg: 1520,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('214LP', '轻闪光')],
    },
    f4Sa3: {
      dmg: 3320,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('214LP', '轻闪光'), SA3],
    },
    f6Base: {
      dmg: 2240,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2HP', '蹲重拳'), s('214MP', 'J中闪光', '蓄力')],
    },
    f6Drc: {
      dmg: 3150,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HK', '后重脚'), s('2HP', '蹲重拳'), s('214MP', 'J中闪光', '蓄力')],
    },
    f6Sa3: {
      dmg: 5080,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HK', '后重脚'), s('2HP', '蹲重拳'), s('214MP', 'J中闪光', '蓄力'), SA3],
    },
    f8Base: {
      dmg: 2780,
      range: 2.25,
      steps: [s('2MK', '蹲中脚', 'PC'), s('214MP', 'J中闪光', '蓄力')],
    },
    f8Drc: {
      dmg: 3420,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('214MP', 'J中闪光', '蓄力')],
    },
    f8Sa3: {
      dmg: 5280,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('214HP', 'J重闪光', '蓄力'), SA3],
    },
    pcBase: {
      dmg: 3280,
      steps: [s('5HP', '站重拳', 'PC'), s('2HP', '蹲重拳'), s('214MP', 'J中闪光', '蓄力'), s('623HP', '重升龙')],
    },
    pcOd: {
      dmg: 3980,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD闪光', 'OD'), s('214HP', 'J重闪光', '蓄力'), s('623HP', '重升龙')],
    },
    pcSa1: {
      dmg: 4520,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD闪光', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5040,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('2HP', '蹲重拳'), s('214MP', 'J中闪光', '蓄力'), SA2],
    },
    pcMax: {
      dmg: 6320,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('4HK', '后重脚'),
        DRC,
        s('2HP', '蹲重拳'),
        s('214PP', 'OD闪光', 'OD'),
        s('214HP', 'J重闪光', '蓄力'),
        SA3,
      ],
    },
  }),

  // 6. Chun-Li
  chunli: makeKit('chunli', {
    f4Base: {
      dmg: 1460,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236MK', '中百裂脚')],
    },
    f4Sa3: {
      dmg: 3260,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236MK', '中百裂脚'), SA3],
    },
    f6Base: {
      dmg: 2080,
      steps: [s('2MP', '蹲中拳', 'PC'), s('214P', '行云构'), s('LK', '轻踢'), s('236HK', '重百裂脚')],
    },
    f6Drc: {
      dmg: 2980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('214P', '行云构'), s('MK', '中踢'), s('22HK', '重天升脚')],
    },
    f6Sa3: {
      dmg: 4880,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('214P', '行云构'), s('MK', '中踢'), s('22HK', '重天升脚'), SA3],
    },
    f8Base: {
      dmg: 2560,
      range: 2.3,
      steps: [s('2MK', '蹲中脚', 'PC'), s('236HK', '重百裂脚')],
    },
    f8Drc: {
      dmg: 3240,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('214P', '行云构'), s('MK', '中踢'), s('22HK', '重天升脚')],
    },
    f8Sa3: {
      dmg: 5120,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('214P', '行云构'), s('MK', '中踢'), s('22HK', '重天升脚'), SA3],
    },
    pcBase: {
      dmg: 3080,
      steps: [s('5HP', '站重拳', 'PC'), s('214P', '行云构'), s('MK', '中踢'), s('22HK', '重天升脚')],
    },
    pcOd: {
      dmg: 3820,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236KK', 'OD百裂', 'OD'), s('214P', '行云构'), s('HK', '重踢'), s('22HK', '重天升脚')],
    },
    pcSa1: {
      dmg: 4380,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214KK', 'OD霸山', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4980,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('214P', '行云构'), s('MK', '中踢'), SA2],
    },
    pcMax: {
      dmg: 6180,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('4HP', '后重拳'),
        s('214P', '行云构'),
        s('MK', '中踢'),
        s('22HK', '重天升脚'),
        SA3,
      ],
    },
  }),

  // 7. Guile
  guile: makeKit('guile', {
    f4Base: {
      dmg: 1440,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('[2]8HK', '重脚刀', '蓄力')],
    },
    f4Sa3: {
      dmg: 3240,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('[2]8HK', '重脚刀', '蓄力'), SA3],
    },
    f6Base: {
      dmg: 2120,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2MP', '蹲中拳'), s('[2]8HK', '重脚刀', '蓄力')],
    },
    f6Drc: {
      dmg: 2960,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('[2]8HK', '重脚刀', '蓄力')],
    },
    f6Sa3: {
      dmg: 4860,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('[2]8HK', '重脚刀', '蓄力'), SA3],
    },
    f8Base: {
      dmg: 2580,
      range: 2.25,
      steps: [s('5HP', '站重拳', 'PC'), s('[4]6HP', '重手刀', '蓄力')],
    },
    f8Drc: {
      dmg: 3240,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('[2]8HK', '重脚刀', '蓄力')],
    },
    f8Sa3: {
      dmg: 5140,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('[2]8HK', '重脚刀', '蓄力'), SA3],
    },
    pcBase: {
      dmg: 3040,
      steps: [s('5HK', '站重脚', 'PC'), s('2MP', '蹲中拳'), s('[2]8HK', '重脚刀', '蓄力')],
    },
    pcOd: {
      dmg: 3780,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('[4]6PP', 'OD手刀', 'OD'), s('[2]8HK', '重脚刀', '蓄力')],
    },
    pcSa1: {
      dmg: 4320,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('[4]6PP', 'OD手刀', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4880,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('2HP', '蹲重拳'), SA2],
    },
    pcMax: {
      dmg: 6080,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('[2]8KK', 'OD脚刀', 'OD'),
        SA3,
      ],
    },
  }),

  // 8. Juri
  juri: makeKit('juri', {
    f4Base: {
      dmg: 1450,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重天穿轮')],
    },
    f4Sa3: {
      dmg: 3250,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重天穿轮'), SA3],
    },
    f6Base: {
      dmg: 2020,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5MP', '站中拳'), s('214MK', '中风破')],
    },
    f6Drc: {
      dmg: 2920,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('214HK', '重风破'), s('623HP', '重天穿轮')],
    },
    f6Sa3: {
      dmg: 4820,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '重天穿轮'), SA3],
    },
    f8Base: {
      dmg: 2540,
      range: 2.3,
      steps: [s('2MK', '蹲中脚', 'PC'), s('214HK', '重风破')],
    },
    f8Drc: {
      dmg: 3180,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('5MP', '站中拳'), s('214HK', '重风破')],
    },
    f8Sa3: {
      dmg: 5060,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '重天穿轮'), SA3],
    },
    pcBase: {
      dmg: 3020,
      steps: [s('5HP', '站重拳', 'PC'), s('2MP', '蹲中拳'), s('214HK', '重风破')],
    },
    pcOd: {
      dmg: 3780,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214KK', 'OD风破', 'OD'), s('623HP', '重天穿轮')],
    },
    pcSa1: {
      dmg: 4320,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214KK', 'OD风破', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4920,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
      note: '风水上开压制与高伤连段',
    },
    pcMax: {
      dmg: 6120,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('214KK', 'OD风破', 'OD'),
        s('623HP', '重天穿轮'),
        SA3,
      ],
    },
  }),

  // 9. M. Bison
  bison: makeKit('bison', {
    f4Base: {
      dmg: 1580,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('236LK', '轻剪刀脚')],
    },
    f4Sa3: {
      dmg: 3380,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('236LK', '轻剪刀脚'), SA3],
    },
    f6Base: {
      dmg: 2360,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2MP', '蹲中拳'), s('236HK', '重剪刀脚')],
    },
    f6Drc: {
      dmg: 3250,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('214HP', '重炸弹')],
    },
    f6Sa3: {
      dmg: 5180,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('214HP', '重炸弹'), SA3],
    },
    f8Base: {
      dmg: 2880,
      range: 2.25,
      steps: [s('5HP', '站重拳', 'PC'), s('214HP', '重炸弹')],
    },
    f8Drc: {
      dmg: 3560,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('214HP', '重炸弹')],
    },
    f8Sa3: {
      dmg: 5450,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('214HP', '重炸弹'), SA3],
    },
    pcBase: {
      dmg: 3420,
      steps: [s('5HP', '站重拳', 'PC'), s('4HK', '后重脚'), s('214HP', '重炸弹')],
    },
    pcOd: {
      dmg: 4220,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD炸弹', 'OD'), s('4HK', '后重脚'), s('236HK', '重剪刀脚')],
    },
    pcSa1: {
      dmg: 4720,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD炸弹', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5180,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HK', '后重脚'), SA2],
    },
    pcMax: {
      dmg: 6580,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('4HK', '后重脚'),
        s('214PP', 'OD炸弹', 'OD'),
        s('236HK', '重剪刀脚'),
        SA3,
      ],
    },
  }),

  // 10. JP
  jp: makeKit('jp', {
    f4Base: {
      dmg: 1460,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236LP', '轻虚空斩')],
    },
    f4Sa3: {
      dmg: 3260,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236LP', '轻虚空斩'), SA3],
    },
    f6Base: {
      dmg: 2140,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2MP', '蹲中拳'), s('236HP', '重虚空斩')],
    },
    f6Drc: {
      dmg: 3040,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('22HK', '重地刺'), s('236HP', '重虚空斩')],
    },
    f6Sa3: {
      dmg: 4920,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('22HK', '重地刺'), SA3],
    },
    f8Base: {
      dmg: 2620,
      range: 2.35,
      steps: [s('2MK', '蹲中脚', 'PC'), s('22MP', '中地刺')],
    },
    f8Drc: {
      dmg: 3280,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('22HK', '重地刺')],
    },
    f8Sa3: {
      dmg: 5160,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('22HK', '重地刺'), SA3],
    },
    pcBase: {
      dmg: 3120,
      steps: [s('5HP', '站重拳', 'PC'), s('22HK', '重地刺'), s('236HP', '重虚空斩')],
    },
    pcOd: {
      dmg: 3860,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('22KK', 'OD地刺', 'OD'), s('214HP', '重传送门'), s('236HP', '重虚空斩')],
    },
    pcSa1: {
      dmg: 4420,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('22KK', 'OD地刺', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5120,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6220,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('22KK', 'OD地刺', 'OD'),
        s('236HP', '重虚空斩'),
        SA3,
      ],
    },
  }),

  // 11. Ed
  ed: makeKit('ed', {
    f4Base: {
      dmg: 1420,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236LP', '轻闪拳')],
    },
    f4Sa3: {
      dmg: 3220,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236LP', '轻闪拳'), SA3],
    },
    f6Base: {
      dmg: 2060,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2HP', '蹲重拳'), s('236HP', '重闪拳')],
    },
    f6Drc: {
      dmg: 2980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236MP', '蓄力勾拳', '蓄力'), s('623HP', '精神升龙')],
    },
    f6Sa3: {
      dmg: 4880,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236MP', '蓄力勾拳', '蓄力'), s('623HP', '精神升龙'), SA3],
    },
    f8Base: {
      dmg: 2560,
      range: 2.35,
      steps: [s('2MK', '蹲中脚', 'PC'), s('236HP', '重闪拳')],
    },
    f8Drc: {
      dmg: 3240,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('623HP', '精神升龙')],
    },
    f8Sa3: {
      dmg: 5120,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('623HP', '精神升龙'), SA3],
    },
    pcBase: {
      dmg: 3080,
      steps: [s('5HK', '站重脚', 'PC'), s('236HP', '蓄力勾拳', '蓄力'), s('623HP', '精神升龙')],
    },
    pcOd: {
      dmg: 3820,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236PP', 'OD勾拳', 'OD'), s('623HP', '精神升龙')],
    },
    pcSa1: {
      dmg: 4380,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236PP', 'OD勾拳', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5140,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), SA2],
      note: 'SA2 梦幻球可继续拉回打高伤连段',
    },
    pcMax: {
      dmg: 6180,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('2HP', '蹲重拳'),
        s('236PP', 'OD闪拳', 'OD'),
        s('623HP', '精神升龙'),
        SA3,
      ],
    },
  }),

  // 12. Zangief
  zangief: makeKit('zangief', {
    f4Base: {
      dmg: 1620,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236PP', '双旋套索')],
    },
    f4Sa3: {
      dmg: 4800,
      steps: [s('720PPP', 'SA3 终极打桩', 'SA')],
    },
    f6Base: {
      dmg: 2950,
      steps: [s('360LP', '轻螺旋打桩', 'PC')],
    },
    f6Drc: {
      dmg: 3650,
      driveCost: 2,
      steps: [s('360PP', 'OD螺旋打桩', 'OD')],
    },
    f6Sa3: {
      dmg: 4800,
      driveCost: 0,
      steps: [s('720PPP', 'SA3 终极打桩', 'SA')],
    },
    f8Base: {
      dmg: 3500,
      range: 2.05,
      steps: [s('360HP', '重螺旋打桩', 'PC')],
    },
    f8Drc: {
      dmg: 3750,
      driveCost: 2,
      steps: [s('360PP', 'OD螺旋打桩', 'OD')],
    },
    f8Sa3: {
      dmg: 4800,
      driveCost: 0,
      steps: [s('720PPP', 'SA3 终极打桩', 'SA')],
    },
    pcBase: {
      dmg: 3680,
      steps: [s('360HP', '重螺旋打桩', 'PC')],
      note: '破绽内直接重打桩稳定高伤',
    },
    pcOd: {
      dmg: 4120,
      driveCost: 2,
      steps: [s('360PP', 'OD螺旋打桩', 'OD')],
    },
    pcSa1: {
      dmg: 4480,
      driveCost: 3,
      steps: [s('6HP', '碎头击', 'PC'), DRC, s('2MP', '蹲中拳'), SA1],
    },
    pcSa2: {
      dmg: 5180,
      driveCost: 2,
      steps: [s('6HP', '碎头击', 'PC'), s('236PP', '双旋套索', 'OD'), SA2],
    },
    pcMax: {
      dmg: 6020,
      driveCost: 3,
      steps: [s('6HP', '碎头击', 'PC'), DRC, s('6HP', '碎头击'), SA3],
      caBonus: 500,
      note: 'CA 残血直接 720 终极打桩同样高伤且免烧干',
    },
  }),

  // 13. Rashid
  rashid: makeKit('rashid', {
    f4Base: {
      dmg: 1420,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HK', '重旋转踢')],
    },
    f4Sa3: {
      dmg: 3220,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HK', '重旋转踢'), SA3],
    },
    f6Base: {
      dmg: 2050,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2MP', '蹲中拳'), s('236HP', '重旋风')],
    },
    f6Drc: {
      dmg: 2940,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重突进'), s('623HK', '重旋转踢')],
    },
    f6Sa3: {
      dmg: 4840,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '重旋转踢'), SA3],
    },
    f8Base: {
      dmg: 2520,
      range: 2.25,
      steps: [s('2MK', '蹲中脚', 'PC'), s('236HK', '重突进')],
    },
    f8Drc: {
      dmg: 3180,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '重旋转踢')],
    },
    f8Sa3: {
      dmg: 5060,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '重旋转踢'), SA3],
    },
    pcBase: {
      dmg: 2980,
      steps: [s('5HP', '站重拳', 'PC'), s('236HK', '重突进'), s('623HK', '重旋转踢')],
    },
    pcOd: {
      dmg: 3740,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236KK', 'OD旋风', 'OD'), s('623HK', '重旋转踢')],
    },
    pcSa1: {
      dmg: 4280,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236KK', 'OD旋风', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5020,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
      note: '开风墙后接多段压制/搬运',
    },
    pcMax: {
      dmg: 6080,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('236KK', 'OD旋风', 'OD'),
        s('623HK', '重旋转踢'),
        SA3,
      ],
    },
  }),

  // 14. Marisa
  marisa: makeKit('marisa', {
    f4Base: {
      dmg: 1750,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('4HP', '后重拳'), s('214HP', '重四方拳')],
    },
    f4Sa3: {
      dmg: 3650,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('4HP', '后重拳'), s('214HP', '重四方拳'), SA3],
    },
    f6Base: {
      dmg: 2580,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5MP', 'TC中拳'), s('236HP', '重罗马拳')],
    },
    f6Drc: {
      dmg: 3580,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '重罗马拳')],
    },
    f6Sa3: {
      dmg: 5580,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '重罗马拳'), SA3],
    },
    f8Base: {
      dmg: 3320,
      range: 2.15,
      steps: [s('4HP', '后重拳', 'PC'), s('236HP', '重罗马拳')],
    },
    f8Drc: {
      dmg: 4080,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '重罗马拳')],
    },
    f8Sa3: {
      dmg: 6020,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '重罗马拳'), SA3],
    },
    pcBase: {
      dmg: 4120,
      steps: [s('5HP', '蓄力重拳', 'PC'), s('4HP', '后重拳'), s('236HP', '重罗马拳')],
    },
    pcOd: {
      dmg: 4780,
      driveCost: 2,
      steps: [s('5HP', '蓄力重拳', 'PC'), s('236PP', 'OD罗马拳', 'OD'), s('4HP', '后重拳'), s('214HP', '重四方拳')],
    },
    pcSa1: {
      dmg: 5180,
      driveCost: 2,
      steps: [s('5HP', '蓄力重拳', 'PC'), s('236PP', 'OD罗马拳', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5680,
      driveCost: 3,
      steps: [s('5HP', '蓄力重拳', 'PC'), DRC, s('4HP', '后重拳'), SA2],
    },
    pcMax: {
      dmg: 6980,
      driveCost: 6,
      steps: [
        s('5HP', '蓄力重拳', 'PC'),
        DRC,
        s('4HP', '后重拳'),
        DRC,
        s('4HP', '后重拳'),
        s('236PP', 'OD罗马拳', 'OD'),
        s('236HP', '重罗马拳'),
        SA3,
      ],
      note: '玛丽莎大破绽满资源核爆斩杀',
    },
  }),

  // 15. Dee Jay
  deejay: makeKit('deejay', {
    f4Base: {
      dmg: 1480,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HP', '重机关拳')],
    },
    f4Sa3: {
      dmg: 3280,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HP', '重机关拳'), SA3],
    },
    f6Base: {
      dmg: 2180,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5LK', '站轻脚'), s('[2]8HK', '重上踢', '蓄力')],
    },
    f6Drc: {
      dmg: 3080,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('236HK', '重腿技')],
    },
    f6Sa3: {
      dmg: 4980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('[2]8HK', '重上踢', '蓄力'), SA3],
    },
    f8Base: {
      dmg: 2660,
      range: 2.25,
      steps: [s('2MK', '蹲中脚', 'PC'), s('236HK', '重旋风踢')],
    },
    f8Drc: {
      dmg: 3320,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重旋风踢')],
    },
    f8Sa3: {
      dmg: 5220,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('4HK', '后重脚'), s('[2]8HK', '重上踢', '蓄力'), SA3],
    },
    pcBase: {
      dmg: 3180,
      steps: [s('5HK', '站重脚', 'PC'), s('4HK', '后重脚'), s('[2]8HK', '重上踢', '蓄力')],
    },
    pcOd: {
      dmg: 3920,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214KK', 'OD酷步', 'OD'), s('[2]8HK', '重上踢', '蓄力')],
    },
    pcSa1: {
      dmg: 4460,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214KK', 'OD酷步', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5060,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6280,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('4HK', '后重脚'),
        s('[2]8KK', 'OD上踢', 'OD'),
        SA3,
      ],
    },
  }),

  // 16. Terry
  terry: makeKit('terry', {
    f4Base: {
      dmg: 1480,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重升龙')],
    },
    f4Sa3: {
      dmg: 3280,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '重升龙'), SA3],
    },
    f6Base: {
      dmg: 2140,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2HP', '蹲重拳'), s('214HK', '碎裂踢')],
    },
    f6Drc: {
      dmg: 3040,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('236HP', '火焰冲')],
    },
    f6Sa3: {
      dmg: 4920,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('623HP', '重升龙'), SA3],
    },
    f8Base: {
      dmg: 2640,
      range: 2.25,
      steps: [s('5HP', '站重拳', 'PC'), s('214HK', '碎裂踢')],
    },
    f8Drc: {
      dmg: 3280,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('214HK', '碎裂踢')],
    },
    f8Sa3: {
      dmg: 5180,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('2HP', '蹲重拳'), s('623HP', '重升龙'), SA3],
    },
    pcBase: {
      dmg: 3140,
      steps: [s('5HP', '站重拳', 'PC'), s('2HP', '蹲重拳'), s('214HK', '碎裂踢')],
    },
    pcOd: {
      dmg: 3880,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236PP', 'OD能量波', 'OD'), s('623HP', '重升龙')],
    },
    pcSa1: {
      dmg: 4420,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236PP', 'OD能量波', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5040,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('2HP', '蹲重拳'), SA2],
    },
    pcMax: {
      dmg: 6260,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('2HP', '蹲重拳'),
        s('214KK', 'OD碎裂踢', 'OD'),
        s('623HP', '重升龙'),
        SA3,
      ],
    },
  }),

  // 17. Mai
  mai: makeKit('mai', {
    f4Base: {
      dmg: 1450,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('214HP', '重龙炎舞')],
    },
    f4Sa3: {
      dmg: 3250,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('214HP', '重龙炎舞'), SA3],
    },
    f6Base: {
      dmg: 2100,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2HP', '蹲重拳'), s('236HK', '必杀忍蜂')],
    },
    f6Drc: {
      dmg: 2980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('214HP', '重龙炎舞'), s('623HK', '飞翔龙炎阵')],
    },
    f6Sa3: {
      dmg: 4860,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '飞翔龙炎阵'), SA3],
    },
    f8Base: {
      dmg: 2580,
      range: 2.25,
      steps: [s('5HP', '站重拳', 'PC'), s('214HP', '重龙炎舞')],
    },
    f8Drc: {
      dmg: 3220,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '必杀忍蜂')],
    },
    f8Sa3: {
      dmg: 5100,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '飞翔龙炎阵'), SA3],
    },
    pcBase: {
      dmg: 3060,
      steps: [s('5HP', '站重拳', 'PC'), s('214HP', '重龙炎舞'), s('623HK', '飞翔龙炎阵')],
    },
    pcOd: {
      dmg: 3820,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD龙炎舞', 'OD'), s('623HK', '飞翔龙炎阵')],
    },
    pcSa1: {
      dmg: 4380,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD龙炎舞', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4920,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6160,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('214PP', 'OD龙炎舞', 'OD'),
        s('623HK', '飞翔龙炎阵'),
        SA3,
      ],
    },
  }),

  // 18. Jamie
  jamie: makeKit('jamie', {
    f4Base: {
      dmg: 1400,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HP', '流醉拳')],
    },
    f4Sa3: {
      dmg: 3200,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HP', '流醉拳'), SA3],
    },
    f6Base: {
      dmg: 2020,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5HP', '站重拳'), s('214HK', '重醉步脚')],
    },
    f6Drc: {
      dmg: 2900,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HP', '流醉拳'), s('623HK', '天晴脚')],
    },
    f6Sa3: {
      dmg: 4780,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '天晴脚'), SA3],
    },
    f8Base: {
      dmg: 2480,
      range: 2.2,
      steps: [s('5HP', '站重拳', 'PC'), s('236HP', '流醉拳')],
    },
    f8Drc: {
      dmg: 3120,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('236HP', '流醉拳')],
    },
    f8Sa3: {
      dmg: 5020,
      steps: [s('2MK', '蹲中脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '天晴脚'), SA3],
    },
    pcBase: {
      dmg: 2960,
      steps: [s('5HP', '站重拳', 'PC'), s('236HP', '流醉拳'), s('623HK', '天晴脚')],
      note: '按 0 层酒保底计算；高层酒伤害更高',
    },
    pcOd: {
      dmg: 3720,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236PP', 'OD流醉拳', 'OD'), s('623HK', '天晴脚')],
    },
    pcSa1: {
      dmg: 4280,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236PP', 'OD流醉拳', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4860,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
      note: 'SA2 临时满酒压制爆发',
    },
    pcMax: {
      dmg: 6040,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('236PP', 'OD流醉拳', 'OD'),
        s('623HK', '天晴脚'),
        SA3,
      ],
    },
  }),

  // 19. Manon
  manon: makeKit('manon', {
    f4Base: {
      dmg: 1420,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LK', '站轻脚'), s('214LK', '轻旋踢')],
    },
    f4Sa3: {
      dmg: 3220,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LK', '站轻脚'), s('214LK', '轻旋踢'), SA3],
    },
    f6Base: {
      dmg: 2150,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5HP', '站重拳'), s('236MP', '打击投')],
      note: '按 1 枚奖牌保底估算，高层奖牌伤害显著上升',
    },
    f6Drc: {
      dmg: 2980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '重打击投')],
    },
    f6Sa3: {
      dmg: 4880,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HP', '后重拳'), SA3],
    },
    f8Base: {
      dmg: 2560,
      range: 2.25,
      steps: [s('4HP', '后重拳', 'PC'), s('236HP', '重打击投')],
    },
    f8Drc: {
      dmg: 3240,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '重打击投')],
    },
    f8Sa3: {
      dmg: 5120,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), SA3],
    },
    pcBase: {
      dmg: 3120,
      steps: [s('5HK', '站重脚', 'PC'), s('4HP', '后重拳'), s('236HP', '重打击投')],
    },
    pcOd: {
      dmg: 3820,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236PP', 'OD打击投', 'OD')],
    },
    pcSa1: {
      dmg: 4260,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214KK', 'OD旋踢', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4840,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('4HP', '后重拳'), SA2],
    },
    pcMax: {
      dmg: 5980,
      driveCost: 6,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('4HP', '后重拳'), DRC, s('4HP', '后重拳'), SA3],
    },
  }),

  // 20. A.K.I.
  aki: makeKit('aki', {
    f4Base: {
      dmg: 1420,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236LP', '轻蛇鞭')],
    },
    f4Sa3: {
      dmg: 3220,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236LP', '轻蛇鞭'), SA3],
    },
    f6Base: {
      dmg: 2080,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5MP', '站中拳'), s('236HP', '重蛇鞭')],
    },
    f6Drc: {
      dmg: 3020,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HK', '站重脚'), s('214HP', '重蛇咬'), s('236HP', '重蛇鞭')],
    },
    f6Sa3: {
      dmg: 4920,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HK', '站重脚'), s('214HP', '重蛇咬'), SA3],
    },
    f8Base: {
      dmg: 2560,
      range: 2.3,
      steps: [s('5HK', '站重脚', 'PC'), s('236HP', '重蛇鞭')],
    },
    f8Drc: {
      dmg: 3260,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HK', '站重脚'), s('214HP', '重蛇咬')],
    },
    f8Sa3: {
      dmg: 5140,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HK', '站重脚'), s('214HP', '重蛇咬'), SA3],
    },
    pcBase: {
      dmg: 3120,
      steps: [s('5HK', '站重脚', 'PC'), s('214HP', '重蛇咬'), s('236HP', '重蛇鞭')],
      note: '按未中毒状态保底计算，中毒可引发毒爆更高伤',
    },
    pcOd: {
      dmg: 3860,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236PP', 'OD蛇鞭', 'OD'), s('214HP', '重蛇咬')],
    },
    pcSa1: {
      dmg: 4420,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236PP', 'OD蛇鞭', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4980,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HK', '站重脚'), SA2],
    },
    pcMax: {
      dmg: 6220,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HK', '站重脚'),
        DRC,
        s('5HP', '站重拳'),
        s('236PP', 'OD蛇鞭', 'OD'),
        SA3,
      ],
    },
  }),

  // 21. Kimberly
  kimberly: makeKit('kimberly', {
    f4Base: {
      dmg: 1380,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HK', '重疾跑')],
    },
    f4Sa3: {
      dmg: 3160,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HK', '重疾跑'), SA3],
    },
    f6Base: {
      dmg: 1980,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5MP', 'TC中拳'), s('236HK', '滑铲')],
    },
    f6Drc: {
      dmg: 2860,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重疾跑'), s('214HP', '肘落')],
    },
    f6Sa3: {
      dmg: 4720,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重疾跑'), SA3],
    },
    f8Base: {
      dmg: 2440,
      range: 2.2,
      steps: [s('5HP', '站重拳', 'PC'), s('236HK', '重疾跑')],
    },
    f8Drc: {
      dmg: 3080,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重疾跑')],
    },
    f8Sa3: {
      dmg: 4960,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重疾跑'), SA3],
    },
    pcBase: {
      dmg: 2920,
      steps: [s('5HK', '站重脚', 'PC'), s('5HP', '站重拳'), s('236HK', '重疾跑')],
      note: '按未开 SA3 增伤状态保底计算',
    },
    pcOd: {
      dmg: 3660,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236KK', 'OD疾跑', 'OD'), s('214HP', '重肘落')],
    },
    pcSa1: {
      dmg: 4220,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236KK', 'OD疾跑', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4760,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 5940,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('236KK', 'OD疾跑', 'OD'),
        SA3,
      ],
    },
  }),

  // 22. Lily
  lily: makeKit('lily', {
    f4Base: {
      dmg: 1420,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('623HP', '升空旋棍')],
    },
    f4Sa3: {
      dmg: 3220,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('2LP', '蹲轻拳'), s('623HP', '升空旋棍'), SA3],
    },
    f6Base: {
      dmg: 2120,
      steps: [s('2MP', '蹲中拳', 'PC'), s('236HP', '秃鹰风车')],
    },
    f6Drc: {
      dmg: 2980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '秃鹰风车')],
    },
    f6Sa3: {
      dmg: 4860,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('4HP', '后重拳'), SA3],
    },
    f8Base: {
      dmg: 2560,
      range: 2.3,
      steps: [s('2MP', '蹲中拳', 'PC'), s('236HP', '秃鹰风车')],
    },
    f8Drc: {
      dmg: 3220,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), s('236HP', '秃鹰风车')],
    },
    f8Sa3: {
      dmg: 5100,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), SA3],
    },
    pcBase: {
      dmg: 3040,
      steps: [s('4HP', '后重拳', 'PC'), s('236HP', '秃鹰风车')],
      note: '按 0 风蓄力保底计算；有风可改强化旋风接投择',
    },
    pcOd: {
      dmg: 3780,
      driveCost: 2,
      steps: [s('4HP', '后重拳', 'PC'), s('236PP', 'OD旋风', 'OD'), s('623HP', '升空旋棍')],
    },
    pcSa1: {
      dmg: 4320,
      driveCost: 2,
      steps: [s('4HP', '后重拳', 'PC'), s('236PP', 'OD旋风', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4880,
      driveCost: 3,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), SA2],
    },
    pcMax: {
      dmg: 6060,
      driveCost: 6,
      steps: [s('4HP', '后重拳', 'PC'), DRC, s('4HP', '后重拳'), DRC, s('4HP', '后重拳'), SA3],
    },
  }),

  // 23. Blanka
  blanka: makeKit('blanka', {
    f4Base: {
      dmg: 1460,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('[4]6HP', '重滚球', '蓄力')],
    },
    f4Sa3: {
      dmg: 3260,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('[4]6HP', '重滚球', '蓄力'), SA3],
    },
    f6Base: {
      dmg: 2140,
      steps: [s('2MP', '蹲中拳', 'PC'), s('[4]6HP', '重滚球', '蓄力')],
    },
    f6Drc: {
      dmg: 3040,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('2MP', '蹲中拳'), s('[2]8HK', '上滚球', '蓄力')],
    },
    f6Sa3: {
      dmg: 4920,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('[2]8HK', '上滚球', '蓄力'), SA3],
    },
    f8Base: {
      dmg: 2640,
      range: 2.25,
      steps: [s('5HP', '站重拳', 'PC'), s('[4]6HP', '重滚球', '蓄力')],
    },
    f8Drc: {
      dmg: 3280,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('[2]8HK', '上滚球', '蓄力')],
    },
    f8Sa3: {
      dmg: 5160,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('[2]8HK', '上滚球', '蓄力'), SA3],
    },
    pcBase: {
      dmg: 3120,
      steps: [s('5HK', '站重脚', 'PC'), s('2MP', '蹲中拳'), s('[2]8HK', '上滚球', '蓄力')],
    },
    pcOd: {
      dmg: 3860,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214PP', 'OD放电', 'OD'), s('[2]8HK', '上滚球', '蓄力')],
    },
    pcSa1: {
      dmg: 4420,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214PP', 'OD放电', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5080,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), SA2],
      note: '开雷兽后可用斜滚球持续压制',
    },
    pcMax: {
      dmg: 6220,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('[2]8KK', 'OD上滚球', 'OD'),
        SA3,
      ],
    },
  }),

  // 24. E. Honda
  ehonda: makeKit('ehonda', {
    f4Base: {
      dmg: 1520,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('214HP', '重百裂手')],
    },
    f4Sa3: {
      dmg: 3320,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('214HP', '重百裂手'), SA3],
    },
    f6Base: {
      dmg: 2220,
      steps: [s('2MP', '蹲中拳', 'PC'), s('[4]6HP', '重头槌', '蓄力')],
    },
    f6Drc: {
      dmg: 3120,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('[4]6HP', '重头槌', '蓄力')],
    },
    f6Sa3: {
      dmg: 5020,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('[4]6HP', '重头槌', '蓄力'), SA3],
    },
    f8Base: {
      dmg: 2740,
      range: 2.2,
      steps: [s('5HP', '站重拳', 'PC'), s('214HP', '重百裂手')],
    },
    f8Drc: {
      dmg: 3380,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('[4]6HP', '重头槌', '蓄力')],
    },
    f8Sa3: {
      dmg: 5260,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('[4]6HP', '重头槌', '蓄力'), SA3],
    },
    pcBase: {
      dmg: 3220,
      steps: [s('5HK', '站重脚', 'PC'), s('5HP', '站重拳'), s('[4]6HP', '重头槌', '蓄力')],
    },
    pcOd: {
      dmg: 3960,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214PP', 'OD百裂手', 'OD'), s('[4]6HP', '重头槌', '蓄力')],
    },
    pcSa1: {
      dmg: 4520,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('214PP', 'OD百裂手', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5080,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6320,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('[4]6PP', 'OD头槌', 'OD'),
        SA3,
      ],
    },
  }),

  // 25. Dhalsim
  dhalsim: makeKit('dhalsim', {
    f4Base: {
      dmg: 1420,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('4MP', '近中拳'), s('236MP', '瑜伽火')],
    },
    f4Sa3: {
      dmg: 3220,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('4MP', '近中拳'), s('236MP', '瑜伽火'), SA3],
    },
    f6Base: {
      dmg: 2040,
      steps: [s('4MP', '近中拳', 'PC'), s('236HP', '重瑜伽火')],
    },
    f6Drc: {
      dmg: 2920,
      steps: [s('4MP', '近中拳', 'PC'), DRC, s('4HP', '近重拳'), s('236HP', '重瑜伽火')],
    },
    f6Sa3: {
      dmg: 4820,
      steps: [s('4MP', '近中拳', 'PC'), DRC, s('4HP', '近重拳'), SA3],
    },
    f8Base: {
      dmg: 2480,
      range: 2.35,
      steps: [s('4HK', '近重脚', 'PC'), s('236HP', '重瑜伽火')],
    },
    f8Drc: {
      dmg: 3140,
      steps: [s('4HK', '近重脚', 'PC'), DRC, s('4HP', '近重拳'), s('236HP', '重瑜伽火')],
    },
    f8Sa3: {
      dmg: 5040,
      steps: [s('4HK', '近重脚', 'PC'), DRC, s('4HP', '近重拳'), SA3],
    },
    pcBase: {
      dmg: 2980,
      steps: [s('4HP', '近重拳', 'PC'), s('236HP', '重瑜伽火')],
    },
    pcOd: {
      dmg: 3720,
      driveCost: 2,
      steps: [s('4HP', '近重拳', 'PC'), s('236PP', 'OD瑜伽火', 'OD'), s('4HP', '近重拳')],
    },
    pcSa1: {
      dmg: 4280,
      driveCost: 2,
      steps: [s('4HP', '近重拳', 'PC'), s('236PP', 'OD瑜伽火', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4880,
      driveCost: 3,
      steps: [s('4HP', '近重拳', 'PC'), DRC, s('4HP', '近重拳'), SA2],
    },
    pcMax: {
      dmg: 6020,
      driveCost: 6,
      steps: [s('4HP', '近重拳', 'PC'), DRC, s('4HP', '近重拳'), DRC, s('4HP', '近重拳'), SA3],
    },
  }),

  // 26. Elena
  elena: makeKit('elena', {
    f4Base: {
      dmg: 1440,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HK', '重旋踢')],
    },
    f4Sa3: {
      dmg: 3240,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HK', '重旋踢'), SA3],
    },
    f6Base: {
      dmg: 2080,
      steps: [s('2MP', '蹲中拳', 'PC'), s('2MK', '蹲中脚'), s('236HK', '重旋踢')],
    },
    f6Drc: {
      dmg: 2980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HK', '重旋踢')],
    },
    f6Sa3: {
      dmg: 4880,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '对空旋踢'), SA3],
    },
    f8Base: {
      dmg: 2560,
      range: 2.3,
      steps: [s('5HK', '站重脚', 'PC'), s('236HK', '重旋踢')],
    },
    f8Drc: {
      dmg: 3220,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '对空旋踢')],
    },
    f8Sa3: {
      dmg: 5120,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), s('623HK', '对空旋踢'), SA3],
    },
    pcBase: {
      dmg: 3040,
      steps: [s('5HK', '站重脚', 'PC'), s('236HK', '重旋踢'), s('623HK', '对空旋踢')],
    },
    pcOd: {
      dmg: 3780,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236KK', 'OD旋踢', 'OD'), s('623HK', '对空旋踢')],
    },
    pcSa1: {
      dmg: 4320,
      driveCost: 2,
      steps: [s('5HK', '站重脚', 'PC'), s('236KK', 'OD旋踢', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4880,
      driveCost: 3,
      steps: [s('5HK', '站重脚', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6120,
      driveCost: 6,
      steps: [
        s('5HK', '站重脚', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('236KK', 'OD旋踢', 'OD'),
        SA3,
      ],
    },
  }),

  // 27. Sagat
  sagat: makeKit('sagat', {
    f4Base: {
      dmg: 1520,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '猛虎升龙')],
    },
    f4Sa3: {
      dmg: 3320,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '猛虎升龙'), SA3],
    },
    f6Base: {
      dmg: 2220,
      steps: [s('2MP', '蹲中拳', 'PC'), s('236HK', '重猛虎膝')],
    },
    f6Drc: {
      dmg: 3120,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '猛虎升龙')],
    },
    f6Sa3: {
      dmg: 5040,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '猛虎升龙'), SA3],
    },
    f8Base: {
      dmg: 2740,
      range: 2.3,
      steps: [s('5HP', '站重拳', 'PC'), s('236HK', '重猛虎膝')],
    },
    f8Drc: {
      dmg: 3380,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HP', '后重拳'), s('623HP', '猛虎升龙')],
    },
    f8Sa3: {
      dmg: 5280,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HP', '后重拳'), s('623HP', '猛虎升龙'), SA3],
    },
    pcBase: {
      dmg: 3240,
      steps: [s('5HP', '站重拳', 'PC'), s('4HP', '后重拳'), s('623HP', '猛虎升龙')],
    },
    pcOd: {
      dmg: 3980,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236KK', 'OD猛虎膝', 'OD'), s('623HP', '猛虎升龙')],
    },
    pcSa1: {
      dmg: 4520,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236KK', 'OD猛虎膝', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5120,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('4HP', '后重拳'), SA2],
    },
    pcMax: {
      dmg: 6360,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('4HP', '后重拳'),
        s('236KK', 'OD猛虎膝', 'OD'),
        s('623HP', '猛虎升龙'),
        SA3,
      ],
    },
  }),

  // 28. C. Viper
  cviper: makeKit('cviper', {
    f4Base: {
      dmg: 1480,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '雷击拳')],
    },
    f4Sa3: {
      dmg: 3280,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('623HP', '雷击拳'), SA3],
    },
    f6Base: {
      dmg: 2160,
      steps: [s('2MP', '蹲中拳', 'PC'), s('214HK', '重燃足')],
    },
    f6Drc: {
      dmg: 3080,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('214HK', '重燃足'), s('623HP', '雷击拳')],
    },
    f6Sa3: {
      dmg: 4980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '雷击拳'), SA3],
    },
    f8Base: {
      dmg: 2660,
      range: 2.2,
      steps: [s('5HP', '站重拳', 'PC'), s('214HK', '重燃足')],
    },
    f8Drc: {
      dmg: 3320,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '雷击拳')],
    },
    f8Sa3: {
      dmg: 5220,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('623HP', '雷击拳'), SA3],
    },
    pcBase: {
      dmg: 3180,
      steps: [s('5HP', '站重拳', 'PC'), s('214HK', '重燃足'), s('623HP', '雷击拳')],
    },
    pcOd: {
      dmg: 3920,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214KK', 'OD燃足', 'OD'), s('623HP', '雷击拳')],
    },
    pcSa1: {
      dmg: 4460,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214KK', 'OD燃足', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5060,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6280,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('214KK', 'OD燃足', 'OD'),
        s('623HP', '雷击拳'),
        SA3,
      ],
    },
  }),

  // 29. Alex
  alex: makeKit('alex', {
    f4Base: {
      dmg: 1580,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('[4]6HP', '重肘击', '蓄力')],
    },
    f4Sa3: {
      dmg: 3380,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('[4]6HP', '重肘击', '蓄力'), SA3],
    },
    f6Base: {
      dmg: 2340,
      steps: [s('2MP', '蹲中拳', 'PC'), s('214HP', '重劈斩')],
    },
    f6Drc: {
      dmg: 3240,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('[4]6HP', '重肘击', '蓄力')],
    },
    f6Sa3: {
      dmg: 5180,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('[4]6HP', '重肘击', '蓄力'), SA3],
    },
    f8Base: {
      dmg: 2860,
      range: 2.2,
      steps: [s('5HP', '站重拳', 'PC'), s('[4]6HP', '重肘击', '蓄力')],
    },
    f8Drc: {
      dmg: 3480,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('63214P', '力量炸弹')],
    },
    f8Sa3: {
      dmg: 5380,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('[4]6HP', '重肘击', '蓄力'), SA3],
    },
    pcBase: {
      dmg: 3380,
      steps: [s('5HP', '站重拳', 'PC'), s('214HP', '重劈斩'), s('63214P', '力量炸弹')],
    },
    pcOd: {
      dmg: 4080,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('63214PP', 'OD力量炸弹', 'OD')],
    },
    pcSa1: {
      dmg: 4580,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('214PP', 'OD劈斩', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 5180,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6460,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('[4]6PP', 'OD肘击', 'OD'),
        SA3,
      ],
    },
  }),

  // 30. Ingrid
  ingrid: makeKit('ingrid', {
    f4Base: {
      dmg: 1440,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HP', '阳光突进')],
    },
    f4Sa3: {
      dmg: 3240,
      steps: [s('2LP', '蹲轻拳', 'PC'), s('5LP', '站轻拳'), s('236HP', '阳光突进'), SA3],
    },
    f6Base: {
      dmg: 2080,
      steps: [s('2MP', '蹲中拳', 'PC'), s('5MP', '站中拳'), s('236HP', '阳光突进')],
    },
    f6Drc: {
      dmg: 2980,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HP', '阳光突进')],
    },
    f6Sa3: {
      dmg: 4880,
      steps: [s('2MP', '蹲中拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HP', '阳光突进'), SA3],
    },
    f8Base: {
      dmg: 2560,
      range: 2.2,
      steps: [s('5HP', '站重拳', 'PC'), s('236HP', '阳光突进')],
    },
    f8Drc: {
      dmg: 3220,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HP', '阳光突进')],
    },
    f8Sa3: {
      dmg: 5120,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), s('236HP', '阳光突进'), SA3],
    },
    pcBase: {
      dmg: 3060,
      steps: [s('5HP', '站重拳', 'PC'), s('2MP', '蹲中拳'), s('236HP', '阳光突进')],
    },
    pcOd: {
      dmg: 3800,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236PP', 'OD阳光突进', 'OD'), s('623HP', '对空派生')],
    },
    pcSa1: {
      dmg: 4360,
      driveCost: 2,
      steps: [s('5HP', '站重拳', 'PC'), s('236PP', 'OD阳光突进', 'OD'), SA1],
    },
    pcSa2: {
      dmg: 4920,
      driveCost: 3,
      steps: [s('5HP', '站重拳', 'PC'), DRC, s('5HP', '站重拳'), SA2],
    },
    pcMax: {
      dmg: 6140,
      driveCost: 6,
      steps: [
        s('5HP', '站重拳', 'PC'),
        DRC,
        s('5HP', '站重拳'),
        DRC,
        s('5HP', '站重拳'),
        s('236PP', 'OD阳光突进', 'OD'),
        SA3,
      ],
    },
  }),
};

const ALIAS_MAP: Record<string, string> = {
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

export function normalizePunishCharId(charId: string): string {
  const key = (charId || '').trim().toLowerCase();
  return ALIAS_MAP[key] ?? key;
}

export function getPunishRoutesForCharacter(charId: string): PunishComboRoute[] {
  const normalized = normalizePunishCharId(charId);
  return CHARACTER_PUNISH_COMBOS[normalized] ?? CHARACTER_PUNISH_COMBOS.ryu;
}

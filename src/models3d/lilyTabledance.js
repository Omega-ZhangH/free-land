// 真 3D 百合「粉百合（Tabledance）」（建模参照 OT 百合 'Tabledance'）：一枝 3 朵开放花 + 2 个花苞。
// 建模代码在 lily-common.js；这里只放品种参数。
import { buildLily, buildLilyPlant } from './lily-common.js';

// 花位（无穿插、紧凑），格式见 lily-common.js OPEN3
const OPEN_TD = [
  { drop: 9.6, az: -6.2, elev: 44.3, ped: 7.9, roll: 0 },
  { drop: 19.9, az: -32.7, elev: 36, ped: 8.3, roll: Math.PI / 6 },
  { drop: 24.1, az: 50.2, elev: 32.6, ped: 14.2, roll: Math.PI / 6 },
];

export const VARIANT = {
  tepal: { roughness: 0.45, sheen: 0.35, sheenRoughness: 0.5, sheenLerp: 0.4, emissiveIntensity: 0.1 },
  recurve: 1.1, ruffle: 0.2, segFactor: 0.94,
  colors: { fm: 0xb9cf7a, am: 0x5a2a12, amRough: 0.85, bm: 0xc8cf66 },
  leaf: [18, 4.2, 42],
  pattern: 'pinkOT', // 瓣缘发白 + 中脉深粉 + 浅色花喉
  filamentLen: 0.85,
  buds: [[0.2, 5, 8.5], [0.8, 4.5, 7]],
  open: OPEN_TD,
};

export const TABLEDANCE_LEN = 125;
export const buildTabledance = (L, r, color, detail) => buildLily(L, r, color, VARIANT, detail);

export const TABLEDANCE = {
  tabledance: {
    name: '粉百合（Tabledance）', tag: '精细建模', en: "OT lily 'Tabledance' · true 3D", cat: 'main', defLen: 110, colors: ['#e98bb5'], colorNames: ['粉'],
    multiHead: true,
    headCount: VARIANT.open.length + VARIANT.buds.length, // 开放花 + 花苞（采购清单按头数取价，P2-4）
    fixedColor: true,
    note: "粉百合「Tabledance」：一枝 3 朵开放花 + 2 个花苞。建模参照 OT 百合 'Tabledance'（花朝侧面、无斑点、花药深褐）；花市品种是否就是 Tabledance：待确认。",
  },
};
export const buildTabledancePlant = (type, length, seed, color, detail) => buildLilyPlant(TABLEDANCE, () => VARIANT, type, length, seed, color, detail);

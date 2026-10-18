// 真 3D 百合「粉百合（Tabledance）」（建模参照 OT 百合 'Tabledance'）：一枝 3 朵开放花 + 2 个花苞。
// 建模代码在 lily-common.js；这里只放品种参数。
import { buildLily, buildLilyPlant, OPEN_FLOWERS } from './lily-common.js';

const VARIANT = {
  tepal: { roughness: 0.45, sheen: 0.35, sheenRoughness: 0.5, sheenLerp: 0.4, emissiveIntensity: 0.045 },
  colors: { fm: 0xb9cf7a, am: 0x5a2a12, amRough: 0.85, bm: 0xc8cf66 },
  leaf: [13, 2.9, 24],
  pattern: 'pinkOT', // 瓣缘发白 + 中脉深粉 + 浅色花喉
  filamentLen: 0.85,
  buds: [[1.4, 5, 8.5], [3.6, 3.5, 7]],
};

export const TABLEDANCE_LEN = 125;
export const buildTabledance = (L, r, color, detail) => buildLily(L, r, color, VARIANT, detail);

export const TABLEDANCE = {
  tabledance: {
    name: '粉百合（Tabledance）', tag: '精细建模', en: "OT lily 'Tabledance' · true 3D", cat: 'main', defLen: 110, colors: ['#e98bb5'], colorNames: ['粉'],
    multiHead: true,
    headCount: OPEN_FLOWERS + VARIANT.buds.length, // 开放花 + 花苞（采购清单按头数取价，P2-4）
    fixedColor: true,
    note: "粉百合「Tabledance」：一枝 3 朵开放花 + 2 个花苞。建模参照 OT 百合 'Tabledance'（花朝侧面、无斑点、花药深褐）；花市品种是否就是 Tabledance：待确认。",
  },
};
export const buildTabledancePlant = (type, length, seed, color, detail) => buildLilyPlant(TABLEDANCE, () => VARIANT, type, length, seed, color, detail);

// 真 3D 黄百合「黄天霸」（建模参照 OT 百合 'Manissa'）：一枝 3 朵开放花 + 2 个花苞。
// 建模代码在 lily-common.js；这里只放品种参数。
import { buildLily, buildLilyPlant, OPEN_FLOWERS } from './lily-common.js';

const VARIANT = {
  tepal: { roughness: 0.8, specularIntensity: 0.15, sheen: 0.06, sheenRoughness: 0.7, sheenLerp: 0.2, emissiveIntensity: 0.05 }, // 偏哑光：减少白色高光把金黄冲灰
  colors: { fm: 0xb9cf7a, am: 0x6a2414, amRough: 0.85, bm: 0xc8cf66 },
  leaf: [13, 2.6, 26],
  filamentLen: 0.7, // 花丝较短，深褐红花药（参考照）
  buds: [[1.4, 5, 8.5], [3.6, 3.5, 7]],
  lemon: true,
};

export const MANISSA_LEN = 125;
export const buildManissa = (L, r, color, detail) => buildLily(L, r, color, VARIANT, detail);

export const MANISSA = {
  manissa: {
    name: '黄天霸', tag: '精细建模', en: "OT lily 'Manissa' · true 3D", cat: 'main', defLen: 110, colors: ['#d9b40a'], colorNames: ['金黄'],
    multiHead: true,
    headCount: OPEN_FLOWERS + VARIANT.buds.length, // 开放花 + 花苞（采购清单按头数取价，P2-4）
    fixedColor: true,
    note: "黄百合「黄天霸」：一枝 3 朵开放花 + 2 个花苞。建模参照 OT 百合 'Manissa'（花朝侧面、无斑点、花药深褐）；花市「黄天霸」是否就是 Manissa：待确认。实物茎长约 120–130 cm，app 枝长上限 110 cm。",
  },
};
export const buildManissaPlant = (type, length, seed, color, detail) => buildLilyPlant(MANISSA, () => VARIANT, type, length, seed, color, detail);

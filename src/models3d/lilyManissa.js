// 真 3D 黄百合「黄天霸」（建模参照 OT 百合 'Manissa'）：一枝 3 朵开放花 + 3 个花苞。
// 建模代码在 lily-common.js；这里只放品种参数。
import { buildLily, buildLilyPlant, OPEN3 } from './lily-common.js';

export const VARIANT = {
  tepal: { roughness: 0.7, specularIntensity: 0, sheen: 0, sheenRoughness: 0.7, sheenLerp: 0.2, emissiveIntensity: 0.2 }, // 无镜面高光、适度自发光：ACES 下保持柠檬金的饱和度（v2 的深芥末黄来自顶点色压暗 G 通道 + 哑光材质能量不足）
  recurve: 0.92, ruffle: 0.07, segFactor: 0.98,
  colors: { fm: 0xb9cf7a, am: 0x6a2414, amRough: 0.85, bm: 0xc8cf66 },
  leaf: [18, 4.2, 42],
  filamentLen: 0.7, // 花丝较短，深褐红花药（参考照）
  buds: [[0.2, 5, 8.5], [0.8, 4.5, 7], [-0.8, 4, 7.5]],
  open: OPEN3,
  lemon: true,
};

export const MANISSA_LEN = 125;
export const buildManissa = (L, r, color, detail) => buildLily(L, r, color, VARIANT, detail);

export const MANISSA = {
  manissa: {
    name: '黄天霸', tag: '精细建模', en: "OT lily 'Manissa' · true 3D", cat: 'main', defLen: 110, colors: ['#d9b40a'], colorNames: ['金黄'],
    multiHead: true,
    headCount: VARIANT.open.length + VARIANT.buds.length, // 开放花 + 花苞（采购清单按头数取价，P2-4）
    fixedColor: true,
    note: "黄百合「黄天霸」：一枝 3 朵开放花 + 3 个花苞。建模参照 OT 百合 'Manissa'（花朝侧面、无斑点、花药深褐）；花市「黄天霸」是否就是 Manissa：待确认。实物茎长约 120–130 cm，app 枝长上限 110 cm。",
  },
};
export const buildManissaPlant = (type, length, seed, color, detail) => buildLilyPlant(MANISSA, () => VARIANT, type, length, seed, color, detail);

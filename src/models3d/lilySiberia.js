// 真 3D 白百合「西伯利亚」（建模参照 Oriental 百合 'Siberia'）：单瓣 3 朵开放花 + 3 个花苞；重瓣型 3 朵重瓣花 + 2 个花苞。
// 花被片边缘带波浪。建模代码在 lily-common.js；这里只放品种参数。
import { buildLily, buildLilyPlant, OPEN_FLOWERS } from './lily-common.js';

const BASE = {
  // 纯白：自发光 0.045 → 0.12、粗糙度 0.55，默认光线下读作白而不是灰
  tepal: { roughness: 0.55, sheen: 0.35, sheenRoughness: 0.5, sheenLerp: 0.4, emissiveIntensity: 0.12 },
  colors: { fm: 0x9fbd62, am: 0xd8401a, amRough: 0.7, bm: 0xdfe8c4 },
  antherRadius: 0.26, // 橙红花药更粗更长（参考照）
  antherLength: 1.7,
  leaf: [13, 2.6, 26],
  ruffle: 0.12,
  budRuffle: 0.04,
  flowerSeed: true,
};
const SINGLE = { ...BASE, buds: [[1.2, 5, 9], [2.5, 4, 8.5], [4, 3.5, 8]] };
const DOUBLE = { ...BASE, double: true, buds: [[1.4, 5, 9], [3.6, 3.5, 8]] };
const variantOf = type => (type === 'siberia_double' ? DOUBLE : SINGLE);

export const SIBERIA_LEN = 125;
export const buildSiberia = (L, r, color, double = false, detail) => buildLily(L, r, color, double ? DOUBLE : SINGLE, detail);

export const SIBERIA = {
  siberia: {
    name: '白百合（西伯利亚）', tag: '精细建模', en: "Oriental lily 'Siberia' · true 3D", cat: 'main', defLen: 110, colors: ['#fbfaf4'], colorNames: ['白'],
    multiHead: true,
    headCount: OPEN_FLOWERS + SINGLE.buds.length, // 开放花 + 花苞（采购清单按头数取价，P2-4）
    fixedColor: true,
    note: "白百合「西伯利亚」：一枝 3 朵开放花 + 3 个花苞。建模参照 Oriental 百合 'Siberia'（花朝侧面、无斑点、花被片边缘波浪、花药橙红）；花市「西伯利亚」是否就是 Siberia：待确认。实物茎长约 120–130 cm，app 枝长上限 110 cm。",
  },
  siberia_double: {
    name: '重瓣白百合（西伯利亚重瓣型）', tag: '精细建模', en: 'double Oriental lily (roselily style) · true 3D', cat: 'main', defLen: 110, colors: ['#fbfaf4'], colorNames: ['白'],
    multiHead: true,
    headCount: OPEN_FLOWERS + DOUBLE.buds.length,
    fixedColor: true,
    note: '重瓣白百合：一枝 3 朵开放花（重瓣）+ 2 个花苞。重瓣 / roselily 风格参考，具体品种待确认；app 枝长上限 110 cm。',
  },
};
export const buildSiberiaPlant = (type, length, seed, color, detail) => buildLilyPlant(SIBERIA, variantOf, type, length, seed, color, detail);

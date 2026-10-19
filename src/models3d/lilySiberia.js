// 真 3D 白百合「西伯利亚」（建模参照 Oriental 百合 'Siberia'）：单瓣 5 朵开放花 + 3 个花苞；重瓣型 3 朵重瓣花 + 2 个花苞。
// 花被片边缘带波浪。建模代码在 lily-common.js；这里只放品种参数。
import { buildLily, buildLilyPlant } from './lily-common.js';

const BASE = {
  // 纯白：自发光 0.045 → 0.12、粗糙度 0.55，默认光线下读作白而不是灰
  tepal: { roughness: 0.55, sheen: 0.35, sheenRoughness: 0.5, sheenLerp: 0.4, emissiveIntensity: 0.1 },
  colors: { fm: 0x9fbd62, am: 0xd8401a, amRough: 0.7, bm: 0xdfe8c4 },
  antherRadius: 0.26, // 橙红花药更粗更长（参考照）
  antherLength: 1.7,
  leaf: [18, 4.2, 42],
  ruffle: 0.12,
  budRuffle: 0.04,
  flowerSeed: true,
};
// 5 朵开放花：上中、左右、左下右下，花心都朝前上方
const OPEN5 = [
  { drop: 10.5, az: 7.5, elev: 46.2, ped: 5.3, roll: Math.PI / 6 },
  { drop: 15.1, az: -48.6, elev: 38.2, ped: 17.9, roll: Math.PI / 6 },
  { drop: 14.7, az: 46.4, elev: 40.2, ped: 19.4, roll: Math.PI / 6 },
  { drop: 31.5, az: -39.7, elev: 36.6, ped: 19.3, roll: 0 },
  { drop: 32.3, az: 40.4, elev: 37, ped: 19.3, roll: 0 },
];
// 重瓣 3 朵：花瓣更多，花位单独搜索
const OPEN_DBL = [
  { drop: 11.3, az: 7.7, elev: 45.8, ped: 7.5, roll: 0 },
  { drop: 23.5, az: -50.8, elev: 36.7, ped: 9.6, roll: Math.PI / 6 },
  { drop: 25.6, az: 54.7, elev: 39.5, ped: 9.9, roll: Math.PI / 6 },
];
const SINGLE = { ...BASE, open: OPEN5, buds: [[1.2, 5, 9], [2.5, 4, 8.5], [4, 3.5, 8]] };
const DOUBLE = { ...BASE, double: true, open: OPEN_DBL, buds: [[1.4, 5, 9], [3.6, 3.5, 8]] };
const variantOf = type => (type === 'siberia_double' ? DOUBLE : SINGLE);

export const SIBERIA_LEN = 125;
export const buildSiberia = (L, r, color, double = false, detail) => buildLily(L, r, color, double ? DOUBLE : SINGLE, detail);

export const SIBERIA = {
  siberia: {
    name: '白百合（西伯利亚）', tag: '精细建模', en: "Oriental lily 'Siberia' · true 3D", cat: 'main', defLen: 110, colors: ['#fbfaf4'], colorNames: ['白'],
    multiHead: true,
    headCount: SINGLE.open.length + SINGLE.buds.length, // 开放花 + 花苞（采购清单按头数取价，P2-4）
    fixedColor: true,
    note: "白百合「西伯利亚」：一枝 5 朵开放花 + 3 个花苞。建模参照 Oriental 百合 'Siberia'（花朝侧面、无斑点、花被片边缘波浪、花药橙红）；花市「西伯利亚」是否就是 Siberia：待确认。实物茎长约 120–130 cm，app 枝长上限 110 cm。",
  },
  siberia_double: {
    name: '重瓣白百合（西伯利亚重瓣型）', tag: '精细建模', en: 'double Oriental lily (roselily style) · true 3D', cat: 'main', defLen: 110, colors: ['#fbfaf4'], colorNames: ['白'],
    multiHead: true,
    headCount: DOUBLE.open.length + DOUBLE.buds.length,
    fixedColor: true,
    note: '重瓣白百合：一枝 3 朵开放花（重瓣）+ 2 个花苞。重瓣 / roselily 风格参考，具体品种待确认；app 枝长上限 110 cm。',
  },
};
export const buildSiberiaPlant = (type, length, seed, color, detail) => buildLilyPlant(SIBERIA, variantOf, type, length, seed, color, detail);

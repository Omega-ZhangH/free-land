// 真 3D 多色玫瑰（花市常见单头切花玫瑰，杯状、比斗南开得更大）：颜色走 ROSE_PALETTE（7 单色 + 双色预设）。
// 建模函数与斗南玫瑰共用（roseDounan.js）；这里只放品种参数和配色解析。
import * as THREE from 'three';
import { rng } from '../geom.js';
import { ROSE_PALETTE } from '../flowers-next.js';
import { buildFineRose, packRose, rosePetalMaterial, solidShade, bicolourShade } from './roseDounan.js';

// 多色玫瑰：约 32 瓣，外层开得更平、瓣尖外翻更多，花径约 8 cm
export const MARKET = { petals: 32, open: 0.85, lenScale: 1.06 };

const hex = c => '#' + new THREE.Color(c).getHexString();

/** color：预设 id（'red'、'bicolour'…）、预设色 hex、或任意自定义色 → { id, color, color2? } */
export function resolveRoseColor(color) {
  if (color && typeof color === 'object' && color.color) return color;
  if (typeof color === 'string' && color) {
    const lc = color.toLowerCase();
    const hit = ROSE_PALETTE.find(p => p.id === color || p.color.toLowerCase() === lc);
    if (hit) return hit;
    try { return { id: 'custom', color: hex(color) }; } catch { /* 非法颜色 → 默认 */ }
  }
  return ROSE_PALETTE[0];
}

export function buildRoseMarketPlant(type, length, seed, color, detail) {
  const preset = resolveRoseColor(color);
  const bicolour = !!preset.color2;
  let colorFn = solidShade, accent;
  if (bicolour) {
    // 双色：材质白色，瓣缘色（color）与底色（color2）按位置混合写进顶点色（线性 RGB）
    const c1 = new THREE.Color(preset.color), c2 = new THREE.Color(preset.color2);
    colorFn = k => bicolourShade(k, [c1.r, c1.g, c1.b], [c2.r, c2.g, c2.b]);
    accent = rosePetalMaterial(preset.color, { bicolour: true, emissiveColor: preset.color2 });
  } else {
    accent = rosePetalMaterial(preset.color);
  }
  const r = buildFineRose(length || 32, rng((seed || 1) >>> 0), { ...MARKET, accent, colorFn }, detail);
  return packRose(r, type, detail, {
    headColor: hex(preset.color),
    preset: bicolour ? preset.id : null,
  });
}

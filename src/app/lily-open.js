// 参数化百合的开放度。纯计算，不碰 DOM / WebGL。
// 只服务目录里的「百合」（type === 'lily'）。黄天霸 / Tabledance / 西伯利亚 / 扫描百合不走这里。

export const LILY_OPEN_DEFAULT = 0.62;
export const LILY_OPEN_MIN = 0;
export const LILY_OPEN_MAX = 1;
/** 与 PLANTS.lily.defLen 一致：这一长度上样板按原比例落入厘米。 */
export const LILY_REF_LEN = 48;
/** 样板茎轴：y 从 0.1 到 6.8，跨度 6.7。 */
export const LILY_STEM_SPAN = 6.7;

export const LILY_FLOWERS = Object.freeze([
  Object.freeze({ base: [-0.05, 4.6, 0], tip: [-0.95, 5.3, 0.35], dir: [-0.65, 0.22, 0.9], size: 1, delay: 0, twist: 0.1 }),
  Object.freeze({ base: [0, 5.1, 0], tip: [1.05, 5.8, -0.1], dir: [0.9, 0.32, 0.12], size: 0.88, delay: 0.13, twist: 0.55 }),
  Object.freeze({ base: [-0.1, 5.65, 0], tip: [-0.6, 6.4, -0.55], dir: [-0.5, 0.6, -0.7], size: 0.77, delay: 0.29, twist: 0.25 }),
  Object.freeze({ base: [0.02, 6.2, 0], tip: [0.4, 7.05, 0.08], dir: [0.2, 0.96, 0.2], size: 0.65, delay: 0.44, twist: 0.4 }),
]);

export function supportsLilyOpen(type) {
  return type === 'lily';
}

/** 任意输入收成 0–1，步进 0.01。空值 / 非法值回到默认（盛开，与确认截图 62% 一致）。 */
export function clampLilyOpen(value) {
  if (value == null || value === '') return LILY_OPEN_DEFAULT;
  const n = Number(value);
  if (!Number.isFinite(n)) return LILY_OPEN_DEFAULT;
  const q = Math.round(Math.min(LILY_OPEN_MAX, Math.max(LILY_OPEN_MIN, n)) * 100) / 100;
  return q;
}

/** 选中枝上的开放度。缺字段的旧作品用默认，不改别的花材。 */
export function lilyOpenOf(stem) {
  if (!supportsLilyOpen(stem?.type)) return null;
  if (stem.opening == null || stem.opening === '') return LILY_OPEN_DEFAULT;
  return clampLilyOpen(stem.opening);
}

/** 含苞 / 初开 / 盛开 / 外卷。边界与样板滑块一致。 */
export function lilyPhaseLabel(open) {
  const o = clampLilyOpen(open);
  if (o < 0.2) return '含苞';
  if (o < 0.48) return '初开';
  if (o < 0.78) return '盛开';
  return '外卷';
}

/**
 * 同枝错开：上面的花更晚开。
 * o = clamp((stage - delay) / (1 - delay * 0.55), 0, 1)
 */
export function flowerOpen(stage, delay) {
  const s = clampLilyOpen(stage);
  const d = Number(delay) || 0;
  const denom = 1 - d * 0.55;
  if (!(denom > 1e-6)) return s;
  const o = (s - d) / denom;
  return Math.min(1, Math.max(0, o));
}

function hexByte(h, i) {
  return parseInt(h.slice(i, i + 2), 16);
}

/** #rgb / #rrggbb → 0–1 sRGB。对不上返回 null。 */
export function parseHexRgb(value) {
  if (typeof value !== 'string') return null;
  let s = value.trim().toLowerCase();
  if (s.startsWith('#')) s = s.slice(1);
  if (/^[0-9a-f]{3}$/.test(s)) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  if (!/^[0-9a-f]{6}$/.test(s)) return null;
  return [hexByte(s, 0) / 255, hexByte(s, 2) / 255, hexByte(s, 4) / 255];
}

function dist2(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rgbToHex(rgb) {
  const h = (c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0');
  return `#${h(rgb[0])}${h(rgb[1])}${h(rgb[2])}`;
}

/** 样板确认过的白 / 粉 / 黄。ref 是目录色点，petal / throat 是花瓣实际用色。 */
export const LILY_PALETTE = Object.freeze([
  Object.freeze({ kind: 'white', petal: '#fffcf1', throat: '#d5e2a6', ref: '#f7f5f2' }),
  Object.freeze({ kind: 'pink', petal: '#f4b5cb', throat: '#dce4a5', ref: '#f4b6c8' }),
  Object.freeze({ kind: 'yellow', petal: '#ffdb6c', throat: '#d5da82', ref: '#f2c84a' }),
]);

/**
 * 目录三色（以及靠得很近的旧作品颜色）用样板调色。
 * 自定义色用所选颜色做花瓣，花喉向最近一档的花喉混一点，避免换色失效。
 */
export function resolveLilyPalette(hex) {
  const fallback = LILY_PALETTE[2];
  const rgb = parseHexRgb(hex);
  if (!rgb) {
    return { kind: fallback.kind, petal: fallback.petal, throat: fallback.throat, custom: false };
  }
  let best = fallback;
  let dist = Infinity;
  for (const p of LILY_PALETTE) {
    const d = dist2(rgb, parseHexRgb(p.ref));
    if (d < dist) { dist = d; best = p; }
  }
  if (dist <= 0.02) return { kind: best.kind, petal: best.petal, throat: best.throat, custom: false };
  const throat = mixRgb(rgb, parseHexRgb(best.throat), 0.45);
  return { kind: 'custom', petal: rgbToHex(rgb), throat: rgbToHex(throat), custom: true, nearest: best.kind };
}

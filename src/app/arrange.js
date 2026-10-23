// 模板插花参数（可选，逐枝）：插点深度 depth、花头朝向 faceYaw / facePitch、垂枝 drape + drapeDepth、花头尺寸 headScale。
// 纯函数，不依赖 DOM / three，node 单测直接引用。四个字段都没设时，任何函数都不往花枝上加键，求解结果与原来完全相同。
export const ARRANGE_KEYS = ['depth', 'faceYaw', 'facePitch', 'drape', 'drapeDepth', 'headScale'];
export const DEPTH_MAX = 60, HEAD_SCALE_MIN = 0.5, HEAD_SCALE_MAX = 2, DRAPE_MIN = 0.05, DRAPE_MAX = 1;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const num = v => (v === null || v === '' || typeof v === 'boolean') ? NaN : +v;

/**
 * 规范化：只保留合法、已设置的字段（未设置 / 非法的字段不出现在结果里）。
 * depth：入口沉到瓶口以下的深度（cm，0–60，0.5 cm 一档）
 * faceYaw：花脸水平方位（°，0 = 正对观众 +Z，90 = 观众左侧 −X，-90 = 右侧）；facePitch：仰角（°，-90–90，90 = 朝天）
 * drape：true 时从瓶口外侧翻出下垂；drapeDepth：枝梢垂到的高度 = drapeDepth × 瓶高（0.05–1，默认 0.6）
 * headScale：花头缩放 0.5–2（0.05 一档；1 视为未设置）
 */
export function normalizeArrange(t) {
  const o = {};
  if (!t || typeof t !== 'object') return o;
  const d = num(t.depth); if (Number.isFinite(d)) o.depth = Math.round(clamp(d, 0, DEPTH_MAX) * 2) / 2;
  const y = num(t.faceYaw); if (Number.isFinite(y)) o.faceYaw = Math.round((((y + 180) % 360 + 360) % 360 - 180) * 10) / 10;
  const p = num(t.facePitch); if (Number.isFinite(p)) o.facePitch = Math.round(clamp(p, -90, 90) * 10) / 10;
  if (t.drape === true) {
    o.drape = true;
    const dd = num(t.drapeDepth); o.drapeDepth = Number.isFinite(dd) ? Math.round(clamp(dd, DRAPE_MIN, DRAPE_MAX) * 100) / 100 : 0.6;
  }
  const h = num(t.headScale); if (Number.isFinite(h) && h > 0) { const v = Math.round(clamp(h, HEAD_SCALE_MIN, HEAD_SCALE_MAX) * 20) / 20; if (v !== 1) o.headScale = v; }
  return o;
}
/** 模板枝 → addStem 选项里要透传的字段（只含已设置的） */
export const pickArrange = t => normalizeArrange(t);
/** 实际插深（cm）：夹到器皿内深 − 1 cm；未设置 = 0 */
export const depthFor = (s, interior) => (s && Number.isFinite(+s.depth) && +s.depth > 0 ? clamp(+s.depth, 0, Math.max(0, interior - 1)) : 0);
export const hasFace = s => !!s && (Number.isFinite(+s.faceYaw) && s.faceYaw !== null && s.faceYaw !== '' || Number.isFinite(+s.facePitch) && s.facePitch !== null && s.facePitch !== '');
/** 花脸方向（世界坐标单位向量）。只给一个角时，另一个取 fallback（当前花头方向的方位 / 仰角，度） */
export function faceDir(yawDeg, pitchDeg) {
  const a = yawDeg * Math.PI / 180, e = pitchDeg * Math.PI / 180;
  return [-Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}
export function yawPitchOf(d) {
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return { yaw: Math.atan2(-d[0], d[2]) * 180 / Math.PI, pitch: Math.asin(clamp(d[1] / l, -1, 1)) * 180 / Math.PI };
}
/** 垂枝目标：枝梢世界高度（cm） */
export const drapeTargetY = (s, H) => clamp(+s.drapeDepth || 0.6, DRAPE_MIN, DRAPE_MAX) * H;
/** 二分：f 单调递减时求 f(x) = target 的 x（[lo, hi]） */
export function solveDecreasing(f, target, lo = 0, hi = 180, it = 30) {
  if (f(lo) <= target) return lo;
  if (f(hi) >= target) return hi;
  for (let i = 0; i < it; i++) { const m = (lo + hi) / 2; if (f(m) > target) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

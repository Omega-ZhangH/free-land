// 加枝时的默认露出长度（P1-7）。按器皿的 1.5–2× 参考带估算花尖高度，再夹进枝长范围。
// 不改各模型的 defLen：那是未修剪的真实茎长，由面板另作说明 /「不修剪」。
const D2R = Math.PI / 180;
export const PROP_LO = 1.5;
export const PROP_HI = 2;
/** 带内偏下，给花头高出枝端的一截留出余量，避免花尖顶出 2×。 */
export const PROP_TARGET = 1.7;

/**
 * @param {object} o
 * @param {number} o.ratioBase 比例基准（cm），与 HUD / 参考带同一套
 * @param {number} o.entryY 入口（瓶口）高度
 * @param {number} [o.tiltDeg] 预计倾斜
 * @param {number} [o.headCm] 花头高出枝端的余量
 * @param {number} [o.min] 枝长下限
 * @param {number} [o.max] 枝长上限
 * @param {number} [o.target] 目标比例
 */
export function lengthForProportion({
  ratioBase, entryY, tiltDeg = 18, headCm = 4, min = 4, max = 110, target = PROP_TARGET,
} = {}) {
  const H = Math.max(1, +ratioBase || 1);
  const entry = Number.isFinite(+entryY) ? +entryY : H;
  const rise = Math.max(0, target * H - entry);
  const cos = Math.max(0.25, Math.cos((+tiltDeg || 0) * D2R));
  const raw = Math.round(rise / cos - (+headCm || 0));
  const lo = Math.min(+min, +max), hi = Math.max(+min, +max);
  if (!Number.isFinite(raw)) return lo;
  return Math.min(hi, Math.max(lo, raw));
}

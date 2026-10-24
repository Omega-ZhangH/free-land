// 直接手势 → 花枝参数的映射（纯函数，无 DOM / three 依赖，便于 node --test）
// 约定：rot 为朝向（0–359°），tilt 为倾斜（0–maxTilt），bend 为弯度（BEND_MIN–BEND_MAX），高度以 cm 计。
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
const R2D = 180 / Math.PI;
export const wrapDeg = d => ((Math.round(d) % 360) + 360) % 360;

/** 按下点在「入口 → 花头」连线上的位置比例 t（0 = 入口，1 = 花头），点与端点为 [x,y,z] */
export function stemT(hit, base, head) {
  const ax = head[0] - base[0], ay = head[1] - base[1], az = head[2] - base[2];
  const L2 = ax * ax + ay * ay + az * az;
  if (L2 < 1e-6) return 1;
  return ((hit[0] - base[0]) * ax + (hit[1] - base[1]) * ay + (hit[2] - base[2]) * az) / L2;
}
export const ZONE_HEAD = 0.72, ZONE_BASE = 0.3;
/** 选中花枝上按下的位置 → 手势：花头附近 = 倾斜，底部 = 换插点，中段 = 竖拖调高度；Shift = 绕轴转朝向 */
export function classifyZone(t, { shift = false } = {}) {
  if (shift) return 'twist';
  if (t >= ZONE_HEAD) return 'tip';
  if (t <= ZONE_BASE) return 'move';
  return 'height';
}
/** 花头拖到的方向（单位向量，从入口指出）→ 倾斜 + 朝向；倾斜为 0 时保持原朝向 */
export function tiltRotFromDir(dir, maxTilt, rot0 = 0) {
  const tilt = clampN(Math.round(Math.acos(clampN(dir[1], -1, 1)) * R2D), 0, maxTilt);
  const rot = tilt > 0 ? wrapDeg(Math.atan2(dir[0], dir[2]) * R2D) : rot0;
  return { tilt, rot };
}
/** 双指捏合：两指间距比例 → 弯度（张开 = 更弯，每倍距离约 60°） */
export const PINCH_GAIN = 60;
export function pinchToBend(bend0, d0, d, min, max) {
  if (!(d0 > 0) || !(d > 0)) return bend0;
  return clampN(Math.round(bend0 + Math.log2(d / d0) * PINCH_GAIN), min, max);
}
/** 双指旋转：两指连线转过的角度（弧度，屏幕坐标、顺时针为正）→ 朝向 */
export function twistToRot(rot0, a0, a) {
  let da = (a - a0) * R2D;
  da = ((da + 540) % 360) - 180;
  return wrapDeg(rot0 + da);
}
/** Shift + 拖：水平像素位移 → 朝向（每像素 0.5°） */
export const SHIFT_DEG_PER_PX = 0.5;
export const shiftDragToRot = (rot0, dx) => wrapDeg(rot0 + dx * SHIFT_DEG_PER_PX);
/** 滚轮：向上滚（deltaY < 0）= 升高 1 cm / 弯度 +2° */
export const wheelHeightStep = deltaY => (deltaY === 0 ? 0 : deltaY < 0 ? 1 : -1);
export function wheelToBend(bend0, deltaY, min, max) {
  if (deltaY === 0) return bend0;
  return clampN(bend0 + (deltaY < 0 ? 2 : -2), min, max);
}

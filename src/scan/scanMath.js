// v3.2 扫描花的纯计算（无 DOM / three，Node 单元测试直接用）
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** 入口到瓶底（剑山 / 花泥：可插深度）的竖直距离估计；倾斜时实际可插得更深，所以这是保守值 */
export function linEstimate(v, entryY = v.height) { return v.kenzan || v.pinned ? v.insertLen : Math.max(0.5, entryY - v.bottomY); }
/**
 * 扫描花枝长范围：枝长 = 入口到 head_0 花颈（neckY = 花颈离剪口的高度）。扫描是一段真实长度的剪枝，所以：
 * 最短：剪口不能低于瓶底（剑山 / 花泥：插深），且至少 1 cm；
 * 最长：剪口至少在入口以下 min(2 cm, 80 % 可插深度)，并且（能做到时）在水面以下 min(1.5 cm, 水柱一半) —— 不然花枝喝不到水。
 * 扫描茎够不到水时，最长 = 最短（剪口到瓶底），waterShort = true。
 */
export function scanLenRangeFor(neckY, v, entryY = v.height, tiltDeg = 0) {
  const lin = linEstimate(v, entryY);
  const min = Math.max(1, Math.ceil(neckY - lin + 0.05));
  const cos = Math.cos(clamp(+tiltDeg || 0, 0, 80) * D2R);
  const waterY = v.foam ? v.height : (v.waterY ?? v.bottomY);
  const toWater = Math.max(0, entryY - waterY) / cos;
  // 剪口要在水面以下：1.5 cm，或水柱（瓶底 / 剑山针座到水面）的一半，取小的（浅水盘里水本来就浅）
  const sub = Math.min(1.5, Math.max(0, waterY - (entryY - lin)) * 0.5);
  const maxRim = Math.floor(neckY - Math.min(2, 0.8 * lin));
  const maxWater = Math.floor(neckY - toWater - sub);
  return { min, max: Math.max(min, Math.min(maxRim, maxWater)), waterShort: maxWater < min };
}
/**
 * 剪口 cutY（植株局部，入口 = 0，沿插入轴）与水线 stripCm（模型 cm，从剪口量起，0.5 cm 一档；null = 剪口不在水里，不剥）。
 * 水面在局部坐标里的位置 yw = (waterY − 入口高) / cos(倾斜)；剑山浅盘里水面可能高于入口（yw > 0）。
 */
export function scanCutAndStrip(neckY, length, v, entryY = v.height, tiltDeg = 0) {
  const cutY = +(length - neckY).toFixed(2);
  const waterY = v.foam ? Math.min(v.waterY ?? v.height, v.height) : (v.waterY ?? v.bottomY);
  const yw = (waterY - entryY) / Math.cos(clamp(+tiltDeg || 0, 0, 80) * D2R);
  const strip = yw - cutY;
  return { cutY, stripCm: strip > 0.2 ? Math.round(strip * 2) / 2 : null };
}

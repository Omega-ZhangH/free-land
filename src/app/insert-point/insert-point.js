/** 插点几何与吸附工具；长度单位为厘米。 */
const DIRECTIONS = ['前', '右前', '右', '右后', '后', '左后', '左', '左前'];
const normalizeAngle = angle => ((angle % 360) + 360) % 360;
/** 将世界坐标转换为极坐标，0 度指向前方（+Z）。 */
export function polarOf(x, z) {
  const r = Math.hypot(x, z);
  return { r, angleDeg: normalizeAngle((Math.atan2(x, z) * 180) / Math.PI) };
}
/** 根据顺时针角度返回八方向中文标签。 */
export function dirLabel(angleDeg) {
  return DIRECTIONS[Math.round(normalizeAngle(angleDeg) / 45) % 8];
}
/** 将偏移格式化为中文方向与距离。 */
export function offsetLabel(x, z, { centerEps = 0.5, decimals = 1 } = {}) {
  const p = polarOf(x, z);
  if (p.r < centerEps) return '居中';
  return `${dirLabel(p.angleDeg)} ${p.r.toFixed(decimals)}cm`;
}
/** 将点限制在圆形合法区域内。 */
export function clampToRim(x, z, rimR, margin = 0) {
  const limit = Math.max(0, rimR - margin);
  const r = Math.hypot(x, z);
  if (!r || r <= limit) return { x, z, clamped: false };
  return { x: (x * limit) / r, z: (z * limit) / r, clamped: true };
}
/** 生成与应用 solver.js 一致的剑山六角针阵列。 */
export function kenzanPins({ r, pitch = 0.5 }) {
  const pins = [];
  const rowStep = pitch * 0.866;
  for (let zi = Math.ceil(-r / rowStep) - 1; zi <= Math.ceil(r / rowStep) + 1; zi += 1) {
    const z = zi * rowStep;
    const offset = zi % 2 ? pitch / 2 : 0;
    for (let xi = Math.ceil((-r - offset) / pitch) - 1; xi <= Math.ceil((r - offset) / pitch) + 1; xi += 1) {
      const x = xi * pitch + offset;
      if (Math.hypot(x, z) < r - 0.25 + 1e-9) pins.push({ x, z });
    }
  }
  return pins;
}
/** 将输入吸附到最近的剑山针。 */
export function snapKenzan(x, z, cfg) {
  return kenzanPins(cfg).reduce(
    (best, pin) =>
      !best || Math.hypot(pin.x - x, pin.z - z) < best.distance
        ? { ...pin, distance: Math.hypot(pin.x - x, pin.z - z) }
        : best,
    null,
  );
}
function inArc(angle, centre, width) {
  return Math.abs(((normalizeAngle(angle) - normalizeAngle(centre) + 540) % 360) - 180) <= width / 2 + 1e-9;
}
/** 生成竹筒开窗的展示点。 */
export function windowSpots(cfg) {
  const radial = cfg.radialSteps ?? 2;
  const angular = cfg.arcSteps ?? 7;
  const inner = Math.max(0, cfg.rimR - (cfg.depthIn ?? 0.35 * cfg.rimR));
  const spots = [];
  for (let j = 0; j <= radial; j += 1) {
    const radius = cfg.rimR - ((cfg.rimR - inner) * j) / radial;
    for (let i = 0; i < angular; i += 1) {
      const angle = cfg.angleDeg - cfg.widthDeg / 2 + (cfg.widthDeg * i) / Math.max(1, angular - 1);
      const rad = (angle * Math.PI) / 180;
      spots.push({ x: radius * Math.sin(rad), z: radius * Math.cos(rad) });
    }
  }
  return spots;
}
/** 将点限制在竹筒开窗的环形扇区内。 */
export function snapWindow(x, z, cfg) {
  const p = polarOf(x, z);
  const depth = cfg.depthIn ?? 0.35 * cfg.rimR;
  const inner = Math.max(0, cfg.rimR - depth);
  let delta = ((p.angleDeg - cfg.angleDeg + 540) % 360) - 180;
  delta = Math.max(-cfg.widthDeg / 2, Math.min(cfg.widthDeg / 2, delta));
  const angle = ((cfg.angleDeg + delta) * Math.PI) / 180;
  const radius = Math.max(inner, Math.min(cfg.rimR, p.r || inner));
  return { x: radius * Math.sin(angle), z: radius * Math.cos(angle) };
}
/** 生成藤圈的同心环与分区格中心。 */
export function ringCells(cfg) {
  const cells = [];
  if (cfg.centre !== false) cells.push({ x: 0, z: 0, ring: 0, sector: 0 });
  for (let ring = 1; ring <= cfg.rings; ring += 1)
    for (let sector = 0; sector < cfg.sectors; sector += 1) {
      const angle = ((((sector + 0.5) * 360) / cfg.sectors) * Math.PI) / 180;
      const radius = (cfg.rimR * ring) / cfg.rings;
      cells.push({
        x: radius * Math.sin(angle),
        z: radius * Math.cos(angle),
        ring,
        sector,
      });
    }
  return cells;
}
/** 返回指定机制的合法绘制点；cfg.spots 给出时直接用它。 */
export function legalSpots(cfg) {
  if (Array.isArray(cfg.spots)) return cfg.spots;
  if (cfg.mode === 'kenzan') return kenzanPins(cfg);
  if (cfg.mode === 'window') return windowSpots(cfg);
  if (cfg.mode === 'ring') return ringCells(cfg);
  return [];
}
/** 对输入点执行机制对应的吸附；cfg.snap(x, z) 给出时优先用它。 */
export function snapPoint(x, z, cfg) {
  let point;
  let spot = null;
  if (typeof cfg.snap === 'function') {
    // 外部吸附（例如物理模块的 snapKenzan / snapRing），控件只负责显示
    point = cfg.snap(x, z);
    spot = point;
  } else if (cfg.mode === 'kenzan') {
    point = snapKenzan(x, z, cfg);
    spot = point;
  } else if (cfg.mode === 'window') point = snapWindow(x, z, cfg);
  else if (cfg.mode === 'ring') {
    spot = ringCells(cfg).reduce(
      (best, cell) =>
        !best || Math.hypot(cell.x - x, cell.z - z) < best.distance
          ? { ...cell, distance: Math.hypot(cell.x - x, cell.z - z) }
          : best,
      null,
    );
    point = spot;
  } else point = clampToRim(x, z, cfg.rimR, cfg.margin || 0);
  return {
    x: point.x,
    z: point.z,
    label: offsetLabel(point.x, point.z),
    spot,
    mode: cfg.mode,
  };
}
/** 计算插入深度并限制在容器和花材长度范围。 */
export function depthFor(stemLen, wantedDepth, vesselDepth) {
  return Math.max(0, Math.min(Number(stemLen) || 0, Number(vesselDepth) || 0, Number(wantedDepth) || 0));
}
/** 根据深度计算露出高度。 */
export function visibleHeight(stemLen, depth) {
  return Math.max(0, (Number(stemLen) || 0) - (Number(depth) || 0));
}
/** 同时返回限制后的入深与露出高度。 */
export function linkDepth({ stemLen, depth, vesselDepth }) {
  const safeDepth = depthFor(stemLen, depth, vesselDepth);
  return { depth: safeDepth, visible: visibleHeight(stemLen, safeDepth) };
}
/** 将应用容器描述转换为插点机制配置。 */
export function mechanicFromVessel(vessel, key) {
  if (key === 'window') return { mode: 'window', rimR: vessel.openR, angleDeg: 0, widthDeg: 70 };
  if (vessel.kenzan) return { mode: 'kenzan', r: vessel.kenzan.r, pitch: vessel.kenzan.pitch };
  if (key === 'basket' || vessel.foam)
    return {
      mode: 'ring',
      rimR: vessel.openR,
      rings: 3,
      sectors: 8,
      centre: true,
    };
  return { mode: 'free', rimR: vessel.openR, margin: 0 };
}

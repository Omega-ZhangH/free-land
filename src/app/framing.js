// 取景：用整束花的包围球同时满足横向、纵向视角（P1-8）。纯函数，Node 可测。
const D2R = Math.PI / 180;

/** 轴对齐盒子的外接球。pad > 1 时把半径再放大一点，避免花尖贴在球面上被裁。 */
export function sphereFromAabb(min, max, pad = 1) {
  const center = [0, 1, 2].map(i => ((+min[i] || 0) + (+max[i] || 0)) * 0.5);
  const r = 0.5 * Math.hypot((+max[0] || 0) - (+min[0] || 0), (+max[1] || 0) - (+min[1] || 0), (+max[2] || 0) - (+min[2] || 0));
  return { center, radius: Math.max(4, r * (pad > 0 ? pad : 1)) };
}

/**
 * 让包围球同时落进横向和纵向视角。
 * margin：半视角里留给画面边缘（按钮、统计条）的比例。0.24 → 球的角半径不超过较紧那一轴的 76%。
 * 返回 { pos:[x,y,z], target:[x,y,z], fov, dist }。
 */
export function frameSpherePose(view, { center = [0, 20, 0], radius = 20, aspect = 1, margin = 0.24, fov, az: azDeg, elev: elevDeg } = {}) {
  const portrait = aspect < 0.9;
  const useFov = fov ?? (portrait ? 26 : 22);
  const cx = +center[0] || 0, cy = +center[1] || 0, cz = +center[2] || 0;
  const r = Math.max(+radius || 1, 1);
  const halfY = useFov * 0.5 * D2R;
  const halfX = Math.atan(Math.tan(halfY) * Math.max(aspect, 0.15));
  const fill = Math.min(0.92, Math.max(0.45, 1 - margin));
  const limit = Math.min(halfY, halfX) * fill;
  const dist = r / Math.sin(Math.min(limit, 1.2));
  const target = [cx, cy, cz];
  if (view === 'top') return { pos: [cx, cy + dist, cz + 0.02], target, fov: useFov, dist };
  const elev = (elevDeg ?? (portrait ? 16 : 14)) * D2R;
  const az = (azDeg ?? (view === 'side' ? 90 : 26)) * D2R;
  const horiz = Math.cos(elev) * dist;
  return {
    pos: [cx + Math.sin(az) * horiz, cy + Math.sin(elev) * dist, cz + Math.cos(az) * horiz],
    target, fov: useFov, dist,
  };
}

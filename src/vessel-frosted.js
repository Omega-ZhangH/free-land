// 磨砂玻璃锥形瓶（2026-10-20 作品模板 yoongcu T3）：倒锥形，口大底小，厚底；磨砂（高粗糙度的半透明玻璃）。
// 单位厘米；模型尺寸按常见锥形花瓶比例设计（高 28 cm、口外径约 7 cm、底外径约 3.2 cm），非实物实测。
// 返回字段与 vessels.js 的 buildGlass 一致（求解 / 物理 / 水位共用同一接口）。三角形约 2.9k。
import * as THREE from 'three';

const V2 = (x, y) => new THREE.Vector2(x, y);
const H = 28, WALL = 0.35, FLOOR = 2.2;
// 外壁母线（底 → 口），微凹的锥线 + 圆口沿
const OUTER = [[0, 0], [3.0, 0], [3.2, 0.25], [3.35, 1.2], [3.9, 6], [4.6, 12], [5.4, 18], [6.3, 24], [6.9, 27.4], [7.0, 28]];
const r0 = 3.35, r1 = 6.95; // 外壁半径：y = 1.2 处 → 口沿
/** 内壁半径（y：cm） */
export const frostedInnerR = y => {
  const t = Math.max(0, Math.min(1, (y - 1.2) / (H - 1.2)));
  return Math.max(0.6, r0 + (r1 - r0) * (t * 0.82 + t * t * 0.18) - WALL);
};

export function buildFrostedCone() {
  const inner = [];
  for (let y = H; y >= FLOOR; y -= 1.4) inner.push([frostedInnerR(y), y]);
  inner.push([frostedInnerR(FLOOR), FLOOR], [0, FLOOR]);
  const pts = [...OUTER, ...inner].map(([r, y]) => V2(r, y));
  const geo = new THREE.LatheGeometry(pts, 48);
  // 磨砂：粗糙度高、低透射，带一点冷白；不用 transmission 的高档折射（磨砂下看不出，反而贵）
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xe9efec, roughness: 0.6, metalness: 0, transparent: true, opacity: 0.72, sheen: 0.4, sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide, depthWrite: false,
  });
  const body = new THREE.Mesh(geo, mat);
  body.name = 'frosted-cone';
  body.castShadow = true; body.receiveShadow = true; body.renderOrder = 3;
  // 水体：透过磨砂只看到一层略深的雾色
  const waterMax = 22;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true), new THREE.MeshStandardMaterial({
    color: 0xc9d8d2, transparent: true, opacity: 0.25, roughness: 0.3, depthWrite: false, side: THREE.DoubleSide,
  }));
  water.renderOrder = 2;
  const g = new THREE.Group(); g.add(water, body);
  const setWater = f => {
    const y = FLOOR + Math.max(0.02, f) * (waterMax - FLOOR);
    const r = frostedInnerR(y) - 0.05, rb = frostedInnerR(FLOOR) - 0.05;
    // 圆台：用上下半径的平均近似（只是视觉提示）
    water.scale.set((r + rb) / 2, y - FLOOR, (r + rb) / 2); water.position.y = (y + FLOOR) / 2;
    water.visible = f > 0.01;
    return y;
  };
  return {
    group: g, height: H, openR: +(frostedInnerR(H) - 0.3).toFixed(2), innerR: frostedInnerR, bottomY: FLOOR, insertLen: H - FLOOR,
    kenzan: null, size: Math.round(H + 2 * r1), glass: true, name: '磨砂玻璃锥形瓶', mass: 620, baseR: 3.2, waterMax, setWater,
  };
}

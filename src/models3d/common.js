// 真 3D 花材样品（玫瑰 / 百合）共用部件：有厚度的曲面（正反两面 + 侧边）、茎、花颈、叶、材质。
// 单位：厘米；入口在原点，+Y 朝上；花头局部坐标里花轴为 +Y。
import * as THREE from 'three';
import { paramSurface, taperTube, V3 } from '../geom.js';

export const STATES = ['bud', 'half', 'full'];
export const ORIENTS = ['front', 'side', 'nod'];
export const STATE_NAMES = { bud: '花苞', half: '半开', full: '盛开' };
export const ORIENT_NAMES = { front: '正面', side: '侧面', nod: '垂头' };

/** 有厚度的参数曲面：fn(u,v,out)，thickness 厘米。 */
export const thick = (fn, nu, nv, thickness, color) => paramSurface(fn, nu, nv, { thickness, color });

const mats = new Map();
const cached = (k, f) => mats.get(k) || (mats.set(k, f()), mats.get(k));
/** 可换色的花瓣材质（每枝一份，放进 accent，setPlantColor 直接改 color）。顶点色只做明暗 / 花心渐变。 */
export function petalMaterial(color) {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: c, vertexColors: true, roughness: 0.5, metalness: 0,
    sheen: 0.25, sheenRoughness: 0.5, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.4),
    emissive: c.clone(), emissiveIntensity: 0.02,
  });
}
export const greenMat = (hex, rough = 0.6) => cached('g' + hex + rough, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, vertexColors: true }));
export const plain = (hex, rough = 0.7) => cached('p' + hex + rough, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough }));

/** 花轴方向：正面（朝镜头 +Z 抬起）、侧面（水平朝 +X）、垂头（朝下偏前）。 */
export function headDir(orient) {
  if (orient === 'front') return V3(0, 0.5, 1).normalize();
  if (orient === 'side') return V3(1, 0.12, 0).normalize();
  return V3(0.35, -0.85, 0.4).normalize();
}

/** 茎 + 花颈：下段近直，最后 neck 厘米按圆弧转向 dir。返回曲线。 */
export function stemCurve(L, dir, r, neck = 5) {
  const pts = [];
  const h0 = Math.max(2, L - neck);
  const sway = (r() - 0.5) * 0.6;
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V3(sway * t * t, -0.4 + t * (h0 + 0.4), 0)); }
  const start = pts[pts.length - 1].clone();
  const up = V3(0, 1, 0);
  let p = start.clone();
  const n = 6;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const d = up.clone().lerp(dir, t).normalize();
    p = p.clone().addScaledVector(d, neck / n);
    pts.push(p);
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
export const stemTube = (curve, r0, r1, seg = 40, rad = 8) =>
  taperTube(curve, t => r0 + (r1 - r0) * t, seg, rad, { color: t => { const k = 0.85 + 0.15 * t; return [k, k, k * 0.95]; } });

/** 叶片（有厚度）：+Y 叶尖，+Z 正面；serr 锯齿深度，teeth 齿数；fold 中脉对折；droop 叶尖下垂。 */
export function leafGeo({ len, wid, shape = 'oval', serr = 0, teeth = 10, fold = 0.2, droop = 0.15, nu = 6, nv = 12, thickness = 0.04 }) {
  const W = v => {
    if (shape === 'lance') return Math.pow(Math.sin(Math.PI * Math.pow(v, 0.55)), 0.9);
    return Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8);
  };
  return thick((u, v, o) => {
    const s = 2 * u - 1;
    const tooth = serr ? 1 - serr * Math.abs(Math.sin(v * teeth * Math.PI)) * Math.min(1, v * 4) : 1;
    const x = s * wid * 0.5 * W(v) * tooth;
    const y = v * len;
    const z = fold * wid * 0.5 * Math.abs(s) - droop * len * v * v;
    o.set(x, y * (1 - 0.15 * droop * v), z);
  }, nu, nv, thickness, (u, v, back) => back ? [0.78, 0.85, 0.72] : [0.85 + 0.15 * v, 0.95, 0.85]);
}

export function triCount(group) {
  let t = 0;
  group.traverse(o => { if (o.isMesh) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return Math.round(t);
}

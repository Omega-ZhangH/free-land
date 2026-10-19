import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3 } from '../geom.js';
import { modelDetail } from '../model-detail.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';
/**
 * 真 3D 多头玫瑰（sprayrose）。替换 flowers-next.js 的程序模型 buildSprayRose（原函数保留不动）。
 * 返回值与 flowers-next 的花材 build 约定一致（{ group, heads, accent, stemMat, headR, stemR, preset }），
 * 仍走 buildFlower → setHeadColor / setHeadScale / 双色预设 / 序列化，行为与原来相同。
 * 花瓣、小叶、萼片的造型抄自 roseCut.js（只读，复制而非 import）。
 * 单位 cm：主茎 ≈ 0.7·L，顶端分出 5 个花梗：2 朵开放（≈4.5–5 cm）、1 朵半开（≈3.5 cm）、2 个花苞（≈2 cm），绕主轴均匀分方位，高低错落、朝外朝上。
 */
const green = new THREE.MeshStandardMaterial({ color: 0x55723b, roughness: 0.52, vertexColors: true });
const leafMat = new THREE.MeshPhysicalMaterial({ color: 0x5b8a45, roughness: 0.55, sheen: 0.3, sheenRoughness: 0.65, vertexColors: true });
applyOrganMaps(leafMat, 'leaf', 0.6);
const sepalMat = new THREE.MeshStandardMaterial({ color: 0x52763d, roughness: 0.55, vertexColors: true });
const thornMat = new THREE.MeshStandardMaterial({ color: 0x735b3c, roughness: 0.7, vertexColors: true });
const edgeWarp = (u) => 0.6 * (0.5 - 0.5 * Math.cos(Math.PI * u)) + 0.4 * u;

/** 复制自 roseCut.js rosePetal；加 tint：双色外瓣的瓣缘/瓣尖染色（顶点色，乘材质色） */
function rosePetal(phi, k, baseR, baseY, segScale, tint) {
  const S = 24;
  const len = (4.6 + 0.9 * k) * (k < 0.4 ? 1.1 : 1);
  const a0 = 0.03 + 0.55 * Math.pow(k, 1.6);
  const a1 = 0.08 + 0.95 * Math.pow(k, 3);
  const alpha = (v) => a0 + a1 * Math.pow(v, 1.4);
  const rho = new Float32Array(S + 1), ys = new Float32Array(S + 1);
  rho[0] = baseR; ys[0] = baseY;
  for (let i = 1; i <= S; i++) {
    const a = alpha((i - 0.5) / S);
    rho[i] = rho[i - 1] + (Math.sin(a) * len) / S;
    ys[i] = ys[i - 1] + (Math.cos(a) * len) / S;
  }
  const at = (arr, v) => { const f = v * S, i = Math.min(S - 1, Math.floor(f)), t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
  // Broad overlapping petals give the open head a rounded, cupped silhouette.
  const halfAng = 1.5 - 0.75 * Math.pow(k, 0.8);
  const roll = k > 0.62 ? (k - 0.62) / 0.38 : 0;
  return paramSurface(
    (u, v, o) => {
      const s = 2 * edgeWarp(u) - 1, e = Math.abs(s);
      const q = Math.max(0, (v - 0.72) / 0.28);
      const round = 0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - q * q));
      const tipMix = Math.min(1, Math.max(0, (k - 0.45) / 0.2));
      const shape = Math.pow(Math.sin(Math.PI * (0.12 + 0.68 * Math.pow(v, 0.8))), 0.55) * (1 - tipMix + tipMix * round);
      let r = at(rho, v), y = at(ys, v);
      y -= 0.18 * e * e * len * Math.pow(v, 2);
      const tip = Math.max(0, (v - 0.55) / 0.45);
      r += roll * (0.55 * e * e * tip + 0.25 * tip * tip + 0.6 * Math.pow(e, 3) * tip * tip);
      y -= roll * (0.35 * e * e * tip + 0.3 * Math.pow(e, 3) * tip);
      r -= (1 - k) * 0.12 * e * e * v;
      const th = phi + s * halfAng * shape;
      o.set(r * Math.cos(th), y, r * Math.sin(th));
    },
    Math.max(4, Math.round((k > 0.5 ? 11 : 9) * segScale)),
    Math.max(5, Math.round((k > 0.5 ? 16 : 13) * segScale)),
    {
      thickness: 0.045,
      color: (u, v, back) => {
        const g = 1 - Math.min(1, v / 0.3);
        // 中性明暗（只调亮度不带色相），换色时颜色完全由材质决定；内层略暗但不发灰
        const depth = 0.72 + 0.28 * k;
        let c = [0.86 + 0.14 * g, 0.84 + 0.12 * g, 0.82 + 0.08 * g].map((x) => x * depth);
        if (tint) {
          const e = Math.abs(2 * u - 1);
          const m = Math.min(1, Math.max(0, (v - 0.5) / 0.4) * 0.8 + Math.max(0, e - 0.7) * 1.5 * v);
          c = c.map((x, i) => x * (1 - m) + tint[i] * m);
        }
        return back ? c.map((x) => x * 0.85) : c;
      },
    },
  );
}
/** 复制自 roseCut.js leaflet：小叶边缘细锯齿 */
function leaflet() {
  return paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2;
    const w = Math.pow(Math.sin(Math.PI * Math.pow(v, 1.2)), 0.72) * (0.82 + 0.18 * (1 - v));
    const saw = 1 + 0.09 * Math.abs(Math.sin(v * 34)) * Math.pow(Math.abs(s), 3);
    const x = s * w * saw;
    // Fold the ovate blade along its midrib for a visible V cross-section.
    o.set(x, v * 3.5, Math.abs(x) * 0.34 - 0.12 * v * v);
  }, 8, 12, { thickness: 0.03, color: (u, v, b) => (b ? [0.95, 1, 0.9] : [0.88, 0.96, 0.84]) });
}
/** 复制自 roseCut.js compoundLeaf：叶轴 + 5 片小叶（顶生 1 + 两对侧生） */
function compoundLeaf(B, stem, t, side, yaw, blade, scale = 1) {
  const curve = new THREE.CatmullRomCurve3([V3(), V3(0, 2.2 * scale, 0.25), V3(0, 5.5 * scale, 0.7)]);
  const M = matYawPitch(stem.getPointAt(t), yaw, 0.72);
  B.add(taperTube(curve, (x) => 0.09 - x * 0.035, 10, 5), green, M);
  const add = (at, spread, sc = 1) => {
    const q = curve.getPointAt(at), d = V3(Math.sin(side * spread) * 2.5, 3, Math.cos(side * spread) * 0.7);
    const roll = side * (0.12 + 0.08 * Math.sin(yaw + at * 5.1));
    // Short petiolule makes each leaflet visibly separate from the rachis.
    const tip = q.clone().add(d.clone().normalize().multiplyScalar(0.42 * sc * scale));
    B.add(taperTube(new THREE.LineCurve3(q, tip), (x) => 0.045 - x * 0.018, 4, 3), green, M);
    B.add(blade, leafMat, M.clone().multiply(matAlong(q, d, roll, sc * scale)));
  };
  add(1, 0);
  for (const at of [0.34, 0.65]) { add(at, 0.95, 0.9); add(at, -0.95, 0.9); }
  return 5;
}
function sepal() {
  return paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2, w = 0.12 + 0.88 * Math.sin(Math.PI * v) ** 0.65;
    // Long, narrow sepals converge over the bud and finish in a point.
    o.set(s * 0.22 * w * (1 - 0.35 * v), v * 3.15, -0.58 * v * v);
  }, 5, 8, { thickness: 0.03, color: () => [0.48, 0.66, 0.36] });
}
function petalMaterial(hex, emissiveIntensity = 0.04) {
  const c = new THREE.Color(hex);
  const m = new THREE.MeshPhysicalMaterial({
    color: c, vertexColors: true, roughness: 0.52, sheen: 0.2, sheenRoughness: 0.5,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45), emissive: c.clone(), emissiveIntensity,
  });
  applyOrganMaps(m, 'petal', 0.3);
  addBacklight(m, 0.3);
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}
const BI_TIP = [0.85, 0.22, 0.27];
/**
 * 花头（局部 +Y 朝外）。造型按 roseCut 的 10 cm 大花做，再用 baseScale 缩到 3–4 cm。
 * kind：open 全开（k 0→1）；half 半开（k 0→0.6，外瓣还没翻卷）；bud 花苞（k 0→0.22，萼片包着）。
 */
function buildHead(group, pos, dir, kind, baseScale, mats, segScale, random, sepalGeo) {
  const h = new THREE.Group();
  h.name = 'flowerHead';
  h.position.copy(pos);
  h.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize());
  h.scale.setScalar(baseScale);
  const B = new Builder();
  B.add(new THREE.CylinderGeometry(0.42, 0.72, 1.2, 12), sepalMat, new THREE.Matrix4().makeTranslation(0, 0.6, 0));
  const sepPitch = kind === 'bud' ? 0.22 : kind === 'half' ? -0.5 : -1.15;
  for (let i = 0; i < 5; i++) B.add(sepalGeo, sepalMat, matYawPitch(V3(0, 1.05, 0), (i * Math.PI * 2) / 5 + 0.3, sepPitch));
  const kMax = kind === 'bud' ? 0.34 : kind === 'half' ? 0.6 : 1;
  // 低档少几片内瓣控制三角形（外形不变）
  const N = Math.round((kind === 'bud' ? 10 : kind === 'half' ? 18 : 26) * (segScale < 0.35 ? 0.85 : 1));
  const bi = mats.length > 1;
  let petals = 0;
  for (let i = 0; i < N; i++) {
    const k = (i / (N - 1)) * kMax;
    const phi = (i * 137.508 * Math.PI) / 180 + (random() - 0.5) * 0.06;
    const outer = bi && i / (N - 1) > 0.45;
    const g = rosePetal(phi, k, 0.15 + 0.75 * k, 0.35 - 0.45 * k, segScale, outer ? BI_TIP : null);
    B.add(g, outer ? mats[1] : mats[0], new THREE.Matrix4().makeTranslation(0, 1.1, 0));
    petals++;
  }
  const tmp = B.build();
  while (tmp.children.length) h.add(tmp.children[0]);
  const box = new THREE.Box3();
  for (const o of h.children) { o.geometry.computeBoundingBox(); o.updateMatrix(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrix)); }
  const sz = box.getSize(new THREE.Vector3());
  h.userData = { role: 'head', baseScale, attachment: [pos.x, pos.y, pos.z], kind, localCenter: box.getCenter(new THREE.Vector3()), localRadius: 0.5 * Math.max(sz.x, sz.y, sz.z), petals };
  group.add(h);
  return h;
}
// [kind, 方位角, 分枝点（主茎参数 t）, 花梗高出主茎顶 cm, 离轴 cm, baseScale]：分枝点上下错开，大小不一、高低错落
const SPECS = [
  ['open', 0, 0.86, 2.6, 4.4, 0.42],
  ['bud', 0, 1.0, 7.2, 3.2, 0.3],
  ['half', 0, 0.95, 5.4, 4.2, 0.52],
  ['open', 0, 0.91, 4.0, 4.8, 0.4],
  ['bud', 0, 0.93, 5.0, 4.6, 0.28],
];
export function buildRoseSpray(L, r, accent, q = 1) {
  const preset = accent && typeof accent === 'object' && accent.color ? accent : { id: 'solid', color: typeof accent === 'string' ? accent : '#e8879a' };
  const d = modelDetail(q);
  const segScale = 0.42 * d.petalScale;
  const B = new Builder();
  const stemLen = Math.max(16, (L || 38) * 0.7);
  const stem = new THREE.CatmullRomCurve3([V3(0, -0.4, 0), V3(0.12, stemLen * 0.4, 0.05), V3(-0.05, stemLen * 0.75, 0.1), V3(0, stemLen, 0.12)]);
  B.add(taperTube(stem, (t) => 0.3 - 0.1 * t, 32, 8), green);
  const blade = leaflet();
  const nLeaves = Math.max(2, Math.round(4 * d.leafScale));
  let leaflets = 0;
  for (let i = 0; i < nLeaves; i++) leaflets += compoundLeaf(B, stem, [0.36, 0.52, 0.66, 0.8][i], i % 2 ? -1 : 1, i * 2.3 + r() * 0.2, blade, 0.92 - 0.06 * i);
  for (const t of [0.15, 0.3, 0.46, 0.6]) B.add(new THREE.ConeGeometry(0.1, 0.5, 6), thornMat, matAlong(stem.getPointAt(t), V3(r() - 0.5, -0.35, r() - 0.5)));
  const mats = [petalMaterial(preset.color)];
  if (preset.color2) mats.push(petalMaterial(preset.color2, 0.02));
  const top = stem.getPointAt(1);
  const placed = SPECS.map(([kind, a0, t0, up, out, sc], i) => {
    const a = a0 + i * (Math.PI * 2 / SPECS.length) + (r() - 0.5) * 0.12;
    const start = stem.getPointAt(t0);
    const end = top.clone().add(V3(Math.cos(a) * out, up + (r() - 0.5) * 0.6, Math.sin(a) * out));
    const mid = start.clone().lerp(end, 0.45).add(V3(Math.cos(a) * out * 0.12, 0, Math.sin(a) * out * 0.12));
    B.add(taperTube(new THREE.CatmullRomCurve3([start, mid, end]), (t) => 0.12 - 0.04 * t, 12, 5), green);
    // 朝外朝上：外偏量随离轴距离增加
    const lean = kind === 'bud' ? 0.3 : 0.58; // 开放花约 30° 朝外，正面能看到花心螺旋
    const dir = V3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    return { kind, end, dir, s: sc };
  });
  // 分枝节上一片小复叶（多头玫瑰花序下常见）
  if (d.leafScale > 0.6) leaflets += compoundLeaf(B, stem, 0.88, 1, 4.6, blade, 0.55);
  const group = B.build();
  const sepalGeo = sepal();
  const heads = placed.map((p) => buildHead(group, p.end, p.dir, p.kind, p.s, mats, segScale, r, sepalGeo));
  sepalGeo.dispose();
  return { group, heads, accent: mats, stemMat: green, headR: 2.3, stemR: 0.3, preset };
}

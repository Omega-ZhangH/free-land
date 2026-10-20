// 真 3D 绒球大丽花（Dahlia pompon group，切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（Wikimedia Commons 实拍，参考图只留本地，不进仓库）：
// - 花头近乎完整的球，直径约 6.5 cm，下半球花瓣一直包到花颈，看不到总苞。
// - 每枚舌状花卷成短管 / 小勺：瓣缘向内卷，开口朝外，口沿圆钝；不是平瓣。
// - 小管按黄金角 137.5° 的斐波那契螺旋排在球面上，从花心向外逐渐变大，赤道附近最大，到花颈又变小。
// - 花心一小簇闭合的小管，颜色略深、偏黄绿。
// - 茎粗、中空（剪口能看到空心），花下一段长花梗；中下部两节对生一回羽状复叶，3–5 片卵形小叶，钝锯齿，深绿。
// - 高 / 中档在上节叶腋带一个绿色球形花苞。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.508°
const tri = (x) => 1 - Math.abs((((x % 1) + 1) % 1) * 2 - 1);

// 茎 / 叶 / 苞片材质按模块共享；花瓣每枝一份以便换色
const stemMat = new THREE.MeshStandardMaterial({ color: 0x5f8a4c, roughness: 0.6, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x31592d, roughness: 0.62, vertexColors: true, side: THREE.DoubleSide });
applyOrganMaps(leafMat, 'leaf', 0.45);
const bractMat = new THREE.MeshStandardMaterial({ color: 0x4f7a3c, roughness: 0.65, vertexColors: true });
const pithMat = new THREE.MeshStandardMaterial({ color: 0xd8dcc0, roughness: 0.9 });

/** 由局部 +Y（dir）和大致的 +Z（正面朝向 zHint）构造姿态矩阵 */
function basis(pos, dir, zHint, scale = 1) {
  const y = dir.clone().normalize();
  const z = zHint.clone().addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.scale(V3(scale, scale, scale));
  m.setPosition(pos);
  return m;
}

/* ---------------- 花瓣（卷管小花） ---------------- */

/**
 * 一枚卷成小勺 / 短管的舌状花，局部 +Y 为小管轴（朝外），开口在 +Y 端。
 * open：卷曲留下的缝宽（0 = 闭合管，0.35 ≈ 开口 1/3 圈），缝朝 +Z（朝花心方向）。
 * 口沿：缝两侧更短，侧看是圆钝的 U 形口。
 */
function quillGeo(nu, nv, open, closed) {
  return paramSurface(
    (u, v, out) => {
      const half = Math.PI * (1 - open);
      const th = -half + 2 * half * u; // 0 方向在 -Z（背离缝）
      const e = Math.abs(2 * u - 1); // 0 管背 → 1 缝边
      // 口沿：基本齐平，缝边略短，正面看是圆形杯口
      const lip = 1 - (closed ? 0.1 : 0.08) * Math.pow(e, 2);
      const t = v * lip;
      // 管径：基部细，很快鼓成杯，口部略收（卷边）；闭合小管是尖卵形
      const r = closed
        ? 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.08))
        : 0.06 + 0.5 * Math.pow(smooth(0, 0.75, t), 0.7) - 0.04 * smooth(0.85, 1, t);
      out.set(Math.sin(th) * r, t, -Math.cos(th) * r);
    },
    nu,
    nv,
    {
      thickness: 0,
      color: (u, v) => {
        const e = Math.abs(2 * u - 1);
        const k = 0.42 + 0.58 * Math.pow(smooth(0, 1, v), 0.75) - 0.04 * e;
        return closed ? [k * 0.86, k * 0.8, k * 0.62] : [k, k * 0.96, k * 0.94];
      },
    },
  );
}

function addHead(B, mat, H, random, tier) {
  const R = 3.05; // 球半径（到小管口）
  const N = tier === 'high' ? 190 : tier === 'medium' ? 160 : 120;
  const nu = tier === 'high' ? 12 : tier === 'medium' ? 10 : 8;
  const nv = tier === 'high' ? 5 : tier === 'medium' ? 4 : 3;
  const center = V3(0, R * 0.92, 0);
  const coverage = 0.96; // z 从 1 到 1 - 2*coverage：一直包到花颈
  const nClosed = tier === 'low' ? 10 : 14;
  const geoOpen = [0.06, 0.1, 0.14].map((o) => quillGeo(nu, nv, o, false));
  const geoClosed = quillGeo(Math.max(6, nu - 2), nv, 0.02, true);
  let petals = 0;
  for (let i = 0; i < N; i++) {
    const f = (i + 0.5) / N;
    const z = 1 - 2 * coverage * f;
    const theta = Math.acos(z);
    const phi = i * GOLDEN;
    const nrm = V3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
    const closed = i < nClosed;
    // 大小：花心小 → 赤道最大 → 花颈变小
    const size =
      (0.55 + 0.55 * smooth(0.0, 1.35, theta)) * (1 - 0.38 * smooth(2.0, 2.75, theta)) * (0.93 + random() * 0.14);
    const len = closed ? 0.6 * size + 0.15 : 0.62 * size + 0.12;
    // 小管轴：沿球面法线，略向花顶倾（真花的小管都微微朝上开口）
    const tilt = closed ? 0.05 : 0.12 * Math.sin(theta);
    const dir = nrm.clone().addScaledVector(V3(0, 1, 0), tilt).normalize();
    const base = center.clone().addScaledVector(nrm, R - len * (closed ? 1.0 : 0.95));
    // 缝朝花心（朝球顶方向），这样从外面看到的是圆鼓鼓的小管背与开口
    const toTop = V3(0, 1, 0).addScaledVector(nrm, -nrm.y);
    if (toTop.lengthSq() < 1e-4) toTop.set(Math.cos(phi + 1), 0, Math.sin(phi + 1));
    const g = closed ? geoClosed : geoOpen[Math.floor(random() * 3)];
    const M = basis(base, dir, toTop, 1);
    M.multiply(new THREE.Matrix4().makeScale(size * 1.12, len, size * 1.12));
    B.add(g, mat, H.clone().multiply(M));
    petals++;
  }
  // 球心实心垫（挡住小管之间的缝，颜色深一点）
  const core = new THREE.SphereGeometry(R - 0.75, tier === 'low' ? 12 : 18, tier === 'low' ? 8 : 12);
  const cc = new Float32Array(core.attributes.position.count * 3).fill(0.3);
  core.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  B.add(core, mat, H.clone().multiply(new THREE.Matrix4().makeTranslation(center.x, center.y, center.z)));
  return { petals, center, R };
}

/* ---------------- 叶 ---------------- */

/** 卵形小叶：钝锯齿，V 形对折，叶尖下弯；局部 +Y 叶尖，+Z 正面 */
function leafletGeo(len, wid, nv) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const teeth = 7;
      const serr = 1 - 0.07 * Math.pow(tri(v * teeth), 1.5) * smooth(0.12, 0.3, v) * (1 - smooth(0.9, 1, v));
      const w = 0.5 * wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + v)), 0.75) * Math.pow(1 - v, 0.25) * serr;
      const x = s * w;
      const fold = Math.abs(s) * w * 0.35;
      const arch = -0.22 * len * v * v;
      out.set(x, v * len, fold + arch);
    },
    6,
    nv,
    {
      thickness: 0.03,
      color: (u, v, back) => {
        const mid = 1 - Math.abs(2 * u - 1);
        const vein = mid > 0.9 ? 1.18 : 1;
        const k = (0.85 + 0.1 * v) * vein * (back ? 1.25 : 1);
        return [k, k, k * 0.95];
      },
    },
  );
}

/** 一回羽状复叶：叶轴 + 侧生小叶 nPairs 对 + 顶小叶 */
function addCompoundLeaf(B, p, yaw, scale, nPairs, nv, random) {
  const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const up = V3(0, 1, 0);
  const rachis = new THREE.CatmullRomCurve3([
    p.clone(),
    p.clone().addScaledVector(out, 2.2 * scale).addScaledVector(up, 2.2 * scale),
    p.clone().addScaledVector(out, 5.5 * scale).addScaledVector(up, 2.6 * scale),
    p.clone().addScaledVector(out, 8.5 * scale).addScaledVector(up, 1.2 * scale),
  ]);
  B.add(taperTube(rachis, (t) => (0.16 - 0.1 * t) * scale, 12, 5), stemMat);
  const big = leafletGeo(4.6 * scale, 2.9 * scale, nv);
  const small = leafletGeo(3.6 * scale, 2.2 * scale, nv);
  let n = 0;
  // 顶小叶
  B.add(big, leafMat, basis(rachis.getPointAt(1), rachis.getTangentAt(1).add(V3(0, -0.15, 0)), up));
  n++;
  const ts = nPairs === 2 ? [0.42, 0.74] : [0.6];
  for (const t of ts) {
    const q = rachis.getPointAt(t);
    const tan = rachis.getTangentAt(t);
    const side = new THREE.Vector3().crossVectors(tan, up).normalize();
    for (const sgn of [1, -1]) {
      const dir = tan.clone().multiplyScalar(0.55).addScaledVector(side, sgn).add(V3(0, -0.12 - random() * 0.1, 0));
      B.add(t < 0.5 ? small : big, leafMat, basis(q, dir, up.clone().addScaledVector(side, sgn * 0.15)));
      n++;
    }
  }
  return n;
}

/* ---------------- 花苞 ---------------- */

function addBud(B, stem, t, yaw) {
  const p = stem.getPointAt(t);
  const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const up = V3(0, 1, 0);
  const ped = new THREE.CatmullRomCurve3([
    p.clone(),
    p.clone().addScaledVector(out, 2.4).addScaledVector(up, 3.5),
    p.clone().addScaledVector(out, 4.6).addScaledVector(up, 11),
  ]);
  B.add(taperTube(ped, (k) => 0.2 - 0.05 * k, 14, 6), stemMat);
  const end = ped.getPointAt(1);
  const dir = ped.getTangentAt(1);
  // 球形花苞 + 5 枚外总苞片（反卷）
  const bud = new THREE.SphereGeometry(1.1, 12, 9);
  bud.scale(1, 0.9, 1);
  const c = new Float32Array(bud.attributes.position.count * 3).fill(0.95);
  bud.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const M = matAlong(end, dir, yaw);
  B.add(bud, bractMat, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.75, 0)));
  const bract = paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1;
      const w = 0.32 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.95));
      const a = 0.5 + 1.4 * v; // 向外反卷
      o.set(s * w, 0.55 * Math.sin(a) * v + 0.1, 0.55 * (1 - Math.cos(a)) * v + 0.55);
    },
    3,
    4,
    { thickness: 0.02 },
  );
  for (let k = 0; k < 5; k++) {
    B.add(bract, bractMat, M.clone().multiply(new THREE.Matrix4().makeRotationY((k / 5) * TAU)));
  }
}

/* ---------------- 整枝 ---------------- */

function buildDahlia(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const B = new Builder();
  // 茎长：球（约 6 cm 高，球顶 ≈ 茎顶 + 5.8）顶端约等于 length + 1
  const stemLen = Math.max(16, length - 4.8);
  const j = () => (random() - 0.5) * 0.6;
  const lean = random() * TAU;
  const stem = new THREE.CatmullRomCurve3(
    [
      V3(0, -0.4, 0),
      V3(j(), stemLen * 0.35, j()),
      V3(j(), stemLen * 0.7, j()),
      V3(Math.cos(lean) * 1.0, stemLen * 0.93, Math.sin(lean) * 1.0),
      V3(Math.cos(lean) * 1.9, stemLen, Math.sin(lean) * 1.9),
    ],
    false,
    'centripetal',
  );
  B.add(
    taperTube(stem, (t) => 0.46 - 0.08 * t - 0.06 * smooth(0.9, 1, t), Math.max(20, Math.round(36 * ps)), 10, {
      // 绿色，上段带紫晕
      color: (t) => [0.95 + 0.08 * smooth(0.6, 1, t), 0.95 - 0.12 * smooth(0.6, 1, t), 0.95],
    }),
    stemMat,
  );
  // 剪口空心：底端盖上贴一圈浅色髓腔
  const pith = new THREE.CircleGeometry(0.3, 10);
  pith.rotateX(Math.PI / 2);
  B.add(pith, pithMat, new THREE.Matrix4().makeTranslation(0, -0.42, 0));

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.55,
    side: THREE.DoubleSide,
    sheen: 0.25,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.3);
  addPaleMix(petalMat);

  // 节：茎中下部两节（约 1/3 与 1/2 处，花下留 15 cm 以上无叶花梗），节略膨大
  const tOfY = (y) => Math.min(0.999, Math.max(0, (y + 0.4) / (stemLen + 0.4)));
  const nodeYs = [stemLen * 0.3, stemLen * 0.52].filter((y) => y < stemLen - 14);
  if (nodeYs.length === 0) nodeYs.push(stemLen * 0.35);
  const knot = new THREE.SphereGeometry(0.58, 10, 6);
  knot.scale(1, 0.7, 1);
  const kc = new Float32Array(knot.attributes.position.count * 3).fill(0.9);
  knot.setAttribute('color', new THREE.BufferAttribute(kc, 3));
  const yaw0 = random() * TAU;
  const nPairs = tier === 'low' ? 1 : 2;
  const nv = tier === 'high' ? 10 : tier === 'medium' ? 8 : 6;
  let leaves = 0;
  let leaflets = 0;
  nodeYs.forEach((y, i) => {
    const p = stem.getPointAt(tOfY(y));
    B.add(knot, stemMat, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
    const sides = ls >= 0.75 ? [0, Math.PI] : [0];
    for (const side of sides) {
      const yaw = yaw0 + (i % 2) * (Math.PI / 2) + side + (random() - 0.5) * 0.25;
      leaflets += addCompoundLeaf(B, p, yaw, 1 - 0.18 * i, nPairs, nv, random);
      leaves++;
    }
  });

  let buds = 0;
  if (tier !== 'low') {
    const iNode = nodeYs.length - 1;
    addBud(B, stem, tOfY(nodeYs[iNode]) + 0.005, yaw0 + ((iNode % 2) * Math.PI) / 2 + Math.PI / 2);
    buds = 1;
  }

  // 花头：沿茎顶切线
  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  // 花颈：一小段收细的花托
  const neck = new THREE.CylinderGeometry(0.42, 0.36, 0.6, 10, 1);
  neck.translate(0, 0.1, 0);
  B.add(neck, stemMat, H);
  const head = addHead(B, petalMat, H, random, tier);

  return {
    B,
    head: head.center.clone().applyMatrix4(H),
    headR: head.R + 0.3,
    stemR: 0.46,
    accent: [petalMat],
    smallMats: [leafMat, bractMat],
    stats: { heads: 1, petals: head.petals, leaves, leaflets, buds, nodes: nodeYs.length },
  };
}

export const DAHLIA = {
  dahlia: {
    name: '绒球大丽花',
    tag: '精细建模',
    en: 'Pompon dahlia · true 3D',
    cat: 'main',
    defLen: 45,
    colors: ['#f4a27c', '#ee8763', '#f7c3a6', '#e8738a'],
    colorNames: ['蜜桃色', '珊瑚橙', '浅蜜桃', '玫粉'],
    note: '真 3D 绒球大丽花（Dahlia pompon 型）切花：花头是直径约 6.5 cm 的圆球，约 190 枚卷成小杯 / 短管的小花按斐波那契螺旋紧密排列，花心一簇闭合小管；粗壮中空的茎，中下部对生深绿羽状复叶。高 / 中画质带一个花苞。品种、花期、价格 待确认。',
  },
};

export function buildDahliaPlant(type, length, seed, color, detail) {
  const def = DAHLIA[type] || DAHLIA.dahlia;
  const r = buildDahlia(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat,
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    // 所有网格都直接挂在根上（物理弯曲只变形根下网格）
    flattened: true,
    heads: [],
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && r.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}

// 真 3D「新中式」切花三种：绿苋穗（垂穗苋）、龙胆。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态依据（花市切花，参考图只留本地）：
// - 苋穗 Amaranthus caudatus 'Viridis'：切枝 60–90 cm，茎粗、上部带 2–4 片长柄卵形叶；顶生主穗先上扬再弯垂，
//   长可到 40 cm 以上，叶腋另抽 4–6 条较短的侧穗，同样下垂；穗是一串串密集的小团伞花序，像绒线（chenille）。
// - 龙胆 Gentiana（花市切花龙胆，蓝紫色）：直立茎 50–60 cm，叶对生、披针形无柄、三出脉，交互对生；
//   上部 6–8 节叶腋各生 1–3 朵无梗钟状筒花，顶端簇生 3–5 朵；花筒 4–5 cm，五裂片微张，裂片间有褶。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const TAU = Math.PI * 2;
const UP = V3(0, 1, 0);

function perp(T) {
  const a = Math.abs(T.y) < 0.9 ? UP : V3(1, 0, 0);
  const e1 = new THREE.Vector3().crossVectors(T, a).normalize();
  const e2 = new THREE.Vector3().crossVectors(T, e1).normalize();
  return [e1, e2];
}
function stemCurve(pts) {
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
/** 叶片：沿 +Y 长 L，宽 W；fold 主脉折角，droop 叶尖下弯（-Z），tipAcute 叶尖尖度 */
function leafGeo(L, W, { fold = 0.25, droop = 0.2, nu = 6, nv = 10, shape = 'ovate', color = [1, 1, 1] } = {}) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      let w;
      if (shape === 'lance') w = Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + v)), 0.8) * (1 - 0.25 * v);
      else w = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, 0.03 + v), 0.75)), 0.85);
      const x = (s * W * w) / 2;
      const z = -fold * Math.abs(x) - droop * L * v * v;
      out.set(x, v * L, z);
    },
    nu,
    nv,
    {
      thickness: 0,
      color: (u, v, back) => {
        const s = Math.abs(2 * u - 1);
        const k = (back ? 0.78 : 1) * (0.9 + 0.1 * v) * (s < 0.08 ? 1.12 : 1);
        return [color[0] * k, color[1] * k, color[2] * k];
      },
    },
  );
}
/** 叶片放置：基点 p，主方向 dir（叶长方向），面朝上 */
function leafMatrix(p, dir, scale = 1) {
  const d = dir.clone().normalize();
  const m = matAlong(p, d, 0, scale);
  // 让叶面法线（局部 +Z）尽量朝上：绕叶长轴转
  const z = V3(0, 0, 1).transformDirection(m);
  const want = UP.clone().addScaledVector(d, -UP.dot(d));
  if (want.lengthSq() > 1e-6) {
    want.normalize();
    let ang = Math.acos(Math.max(-1, Math.min(1, z.dot(want))));
    const c = new THREE.Vector3().crossVectors(z, want);
    if (c.dot(d) < 0) ang = -ang;
    return matAlong(p, d, ang, scale);
  }
  return m;
}
/** 凹凸不平的管（苋穗绒线）：半径随长度和方位起伏 */
function lumpyTube(curve, radius, tubular, radial, ph, color) {
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [], col = [], idx = [];
  const P = new THREE.Vector3();
  const L = curve.getLength();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, P);
    const N = frames.normals[i], Bn = frames.binormals[i];
    const R = radius(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      const l = t * L;
      // 团伞花序：沿穗约 0.7 cm 一节的小团，周向 5–6 个小鼓包
      const bump = 0.5 + 0.5 * Math.sin(l * 7 + ph + 0.8 * Math.sin(a * 3)) * Math.sin(a * 6 + l * 2.3 + ph * 2);
      const glom = 0.5 + 0.5 * Math.cos(l * 4.4 + ph);
      const r = R * (0.62 + 0.38 * bump + 0.3 * glom);
      const c = Math.cos(a), s = Math.sin(a);
      pos.push(P.x + (N.x * c + Bn.x * s) * r, P.y + (N.y * c + Bn.y * s) * r, P.z + (N.z * c + Bn.z * s) * r);
      const k = 0.82 + 0.25 * bump;
      col.push(color[0] * k, color[1] * k, color[2] * k);
    }
  }
  for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** 垂穗中线：从 p 沿 d0 出发，越往外越受重力下垂（像绳子） */
function hangCurve(p, d0, len, random, { stiff = 0.9, gravity = 0.16 } = {}) {
  const pts = [p.clone()];
  const d = d0.clone().normalize();
  const step = len / 14;
  const side = V3(random() - 0.5, 0, random() - 0.5).multiplyScalar(0.05);
  let q = p.clone();
  for (let i = 1; i <= 14; i++) {
    const t = i / 14;
    const g = gravity * (1 - stiff * (1 - t) * (1 - t)) + 0.02;
    d.add(V3(0, -g * 1.6, 0)).add(side).normalize();
    q = q.clone().addScaledVector(d, step);
    pts.push(q);
  }
  return stemCurve(pts);
}

/* ======================= 苋穗 ======================= */
const amStemMat = new THREE.MeshStandardMaterial({ color: 0x7d9f4a, roughness: 0.6, vertexColors: true });
const amLeafMat = new THREE.MeshStandardMaterial({ color: 0x5f8a3a, roughness: 0.55, vertexColors: true, side: THREE.DoubleSide });
applyOrganMaps(amLeafMat, 'leaf', 0.4);

function buildAmaranth(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const ps = detail?.petalScale ?? 1;
  const B = new Builder();
  const yaw = random() * TAU;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  // 茎：粗壮直立，上端略偏；全长到穗基约 length - 4
  const stemLen = Math.max(25, length - 4);
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const off = 0.06 * stemLen * t * t;
    pts.push(V3(dx * off, -0.4 + t * (stemLen + 0.4), dz * off));
  }
  const stem = stemCurve(pts);
  const stemR = 0.5;
  B.add(taperTube(stem, (t) => stemR * (1 - 0.35 * t), Math.round(40 * ps), tier === 'low' ? 7 : 10, { color: (t) => [0.9 + 0.1 * t, 0.95, 0.85] }), amStemMat);

  // 穗材质：用所选颜色
  const tasselMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, vertexColors: true });
  tasselMat.userData.role = 'petal';
  tasselMat.userData.owned = true;
  const rad = tier === 'high' ? 14 : tier === 'medium' ? 10 : 7;
  const segPerCm = tier === 'high' ? 4 : tier === 'medium' ? 2.8 : 1.8;
  const top = stem.getPointAt(1);
  const T = stem.getTangentAt(1);
  // 主穗：先向上外扬，再弯垂
  const out = V3(dx, 0, dz);
  const mainLen = 36 + random() * 10;
  const mainC = hangCurve(top, T.clone().multiplyScalar(1.4).add(out.clone().multiplyScalar(0.7)), mainLen, random, { stiff: 0.55, gravity: 0.3 });
  B.add(lumpyTube(mainC, (t) => 1.6 * (1 - 0.5 * t) * (0.55 + 0.45 * smooth(0, 0.06, t)) * (t > 0.97 ? Math.sqrt(Math.max(0, (1 - t) / 0.03)) : 1), Math.round(mainLen * segPerCm), rad, random() * 10, [1, 1, 1]), tasselMat);
  let tassels = 1;
  // 侧穗：上部 12 cm 内的叶腋，螺旋排开，短而直接下垂
  const nSide = 6 + Math.floor(random() * 3);
  for (let k = 0; k < nSide; k++) {
    const t = 0.97 - (k / nSide) * (14 / stemLen) - random() * 0.01;
    const p = stem.getPointAt(t);
    const a = yaw + 2.4 * (k + 1) + (random() - 0.5) * 0.4;
    const dir = V3(Math.cos(a), 0.35 + random() * 0.4, Math.sin(a));
    const len = 14 + random() * 18 - k * 0.6;
    const c = hangCurve(p.clone().addScaledVector(V3(Math.cos(a), 0, Math.sin(a)), stemR * 0.6), dir, len, random, { stiff: 0.4, gravity: 0.45 });
    B.add(lumpyTube(c, (u) => 1.3 * (1 - 0.45 * u) * (0.5 + 0.5 * smooth(0, 0.08, u)) * (u > 0.95 ? Math.sqrt(Math.max(0, (1 - u) / 0.05)) : 1), Math.round(len * segPerCm), rad - 1, random() * 10, [0.95, 0.97, 0.95]), tasselMat);
    tassels++;
  }
  // 叶：上部 2–4 片长柄卵形叶，下部已摘净（花市切枝）
  const nLeaf = tier === 'low' ? 2 : 3 + Math.floor(random() * 2);
  const leafC = [0.95, 1, 0.92];
  for (let k = 0; k < nLeaf; k++) {
    const t = 0.62 + (k / nLeaf) * 0.3;
    const p = stem.getPointAt(t);
    const a = yaw + 2.4 * k + 1.2;
    const o = V3(Math.cos(a), 0, Math.sin(a));
    // 叶柄
    const petLen = 4 + random() * 2;
    const pe = p.clone().addScaledVector(o, petLen * 0.85).add(V3(0, petLen * 0.45, 0));
    B.add(taperTube(stemCurve([p, p.clone().lerp(pe, 0.5).add(V3(0, 0.4, 0)), pe]), () => 0.13, 6, 5, { color: () => [1, 1, 1] }), amStemMat);
    const L = 9 + random() * 5 - k;
    B.add(leafGeo(L, L * 0.55, { fold: 0.3, droop: 0.28, nu: 6, nv: tier === 'low' ? 6 : 10, color: leafC }), amLeafMat, leafMatrix(pe, o.clone().add(V3(0, 0.25, 0)), 1));
  }
  const head = mainC.getPointAt(0.15);
  return { B, head, headR: 8, stemR, accent: [tasselMat], smallMats: [amLeafMat], stats: { heads: 1, tassels, leaves: nLeaf, mainLen } };
}

/* ======================= 龙胆 ======================= */
const geStemMat = new THREE.MeshStandardMaterial({ color: 0x5e7f45, roughness: 0.55, vertexColors: true });
const geLeafMat = new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 0.5, vertexColors: true, side: THREE.DoubleSide });
applyOrganMaps(geLeafMat, 'leaf', 0.35);

/** 龙胆花：钟状筒，五裂片，裂片间有褶；open 0（闭）–1（开） */
function gentianFlower(len, open, tint, nu, nv) {
  return paramSurface(
    (u, v, out) => {
      const a = u * TAU;
      const lobe = Math.pow(Math.abs(Math.cos((a * 5) / 2)), 0.6); // 1 = 裂片中线，0 = 裂片之间
      const pleat = Math.pow(1 - lobe, 6); // 褶
      let r = 0.28 + 0.62 * smooth(0, 0.45, v) + 0.12 * v; // 筒
      r += open * 0.55 * smooth(0.72, 1, v) * lobe; // 裂片外张
      r *= 1 - 0.12 * pleat * smooth(0.5, 1, v);
      // 裂片先端尖：裂片间凹下
      const y = v * len - (1 - lobe) * 0.55 * smooth(0.82, 1, v) * len * 0.18;
      const close = (1 - open) * 0.35 * smooth(0.8, 1, v) * lobe; // 闭合时裂片向内收
      out.set((r - close) * Math.cos(a), y, (r - close) * Math.sin(a));
    },
    nu,
    nv,
    {
      thickness: 0.03,
      color: (u, v, back) => {
        const a = u * TAU;
        const lobe = Math.abs(Math.cos((a * 5) / 2));
        const t = tint(v);
        // 外面基部带绿，裂片间褶颜色浅；内面有浅色斑点带
        const k = (back ? 0.75 : 1) * (0.85 + 0.2 * lobe);
        const g = (1 - smooth(0, 0.35, v)) * 0.6;
        return [t[0] * k * (1 - g) + 0.55 * g, t[1] * k * (1 - g) + 0.9 * g, t[2] * k * (1 - g) + 0.5 * g];
      },
    },
  );
}

function buildGentian(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const ps = detail?.petalScale ?? 1;
  const B = new Builder();
  const stemLen = Math.max(25, length - 3);
  const yaw = random() * TAU;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const pts = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const off = 0.07 * stemLen * t * t + 0.25 * Math.sin(t * 4 + yaw);
    pts.push(V3(dx * off, -0.4 + t * (stemLen + 0.4), dz * off));
  }
  const stem = stemCurve(pts);
  const stemR = 0.22;
  B.add(taperTube(stem, (t) => stemR * (1 - 0.3 * t), Math.round(50 * ps), tier === 'low' ? 6 : 8, { color: (t) => [0.85 + 0.15 * t, 0.9, 0.82] }), geStemMat);

  const flowerMat = new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.4, sheen: 0.3, sheenRoughness: 0.4, sheenColor: new THREE.Color(color), side: THREE.DoubleSide });
  flowerMat.userData.role = 'petal';
  flowerMat.userData.owned = true;
  applyOrganMaps(flowerMat, 'petal', 0.15);
  addBacklight(flowerMat, 0.25);
  const tint = () => [1, 1, 1];
  const nu = tier === 'high' ? 30 : tier === 'medium' ? 20 : 15;
  const nv = tier === 'high' ? 10 : tier === 'medium' ? 8 : 6;

  // 节：上部节距短、下部长；叶对生交互
  const nodes = [];
  let y = 0.22;
  while (y < 0.97) { nodes.push(y); y += (0.085 - 0.04 * y) * (0.9 + random() * 0.2); }
  const nFlNodes = Math.min(nodes.length, 6 + Math.floor(random() * 3));
  let flowers = 0, leaves = 0;
  const leafC = [1, 1, 1];
  const addFlower = (p, dir, sc, open) => {
    const len = 4.4 * sc;
    B.add(gentianFlower(len, open, tint, nu, nv), flowerMat, matAlong(p, dir, random() * TAU, 1));
    flowers++;
  };
  nodes.forEach((t, i) => {
    const p = stem.getPointAt(t);
    const T = stem.getTangentAt(t);
    const [e1, e2] = perp(T);
    const rot = (i % 2) * (Math.PI / 2) + yaw;
    const isFl = i >= nodes.length - nFlNodes;
    const upper = (t - 0.22) / 0.75;
    for (const sgn of [1, -1]) {
      const o = e1.clone().multiplyScalar(Math.cos(rot) * sgn).addScaledVector(e2, Math.sin(rot) * sgn);
      const L = (isFl ? 6.5 - 2.5 * upper : 7.5) * (0.9 + random() * 0.2);
      if (tier !== 'low' || i % 2 === 0) {
        B.add(leafGeo(L, L * 0.26, { shape: 'lance', fold: 0.12, droop: 0.12, nu: 4, nv: tier === 'high' ? 8 : 6, color: leafC }), geLeafMat, leafMatrix(p.clone().addScaledVector(o, stemR * 0.8), o.clone().multiplyScalar(1.0).add(T.clone().multiplyScalar(0.9)), 1));
        leaves++;
      }
      if (isFl) {
        // 腋生 1–2 朵（无梗），贴茎向上
        const n = 1 + (random() < 0.4 ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const q = p.clone().addScaledVector(o, stemR + 0.55 + k * 0.5).add(V3(0, 0.3, 0)).addScaledVector(e2, (k - 0.5) * 0.6 * (n - 1));
          addFlower(q, T.clone().add(o.clone().multiplyScalar(0.28 + random() * 0.15)).normalize(), 0.85 + random() * 0.25, 0.15 + random() * 0.35);
        }
      }
    }
  });
  // 顶簇 3–5 朵
  const top = stem.getPointAt(1);
  const Tt = stem.getTangentAt(1);
  const [e1, e2] = perp(Tt);
  const nTop = 3 + Math.floor(random() * 3);
  addFlower(top.clone().addScaledVector(Tt, 0.2), Tt, 1.05, 0.25);
  for (let k = 1; k < nTop; k++) {
    const a = (k / (nTop - 1)) * TAU + random() * 0.4;
    const o = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
    addFlower(top.clone().addScaledVector(o, 0.6).addScaledVector(Tt, -0.6), Tt.clone().add(o.clone().multiplyScalar(0.3)).normalize(), 0.9 + random() * 0.15, 0.2 + random() * 0.4);
  }
  const head = top.clone().addScaledVector(Tt, 1.5);
  return { B, head, headR: 3.5, stemR, accent: [flowerMat], smallMats: [geLeafMat], stats: { heads: 1, flowers, leaves, nodes: nodes.length, flowerNodes: nFlNodes } };
}

export const XINZHONGSHI = {
  amaranthus_green: {
    name: '苋穗（绿垂穗）',
    tag: '精细建模',
    en: 'Hanging amaranth (green) · true 3D',
    cat: 'line',
    defLen: 70,
    colors: ['#a9c45a', '#b9cf6a', '#94b44a'],
    colorNames: ['青柠绿', '嫩黄绿', '草绿'],
    note: '真 3D 绿色垂穗苋（Amaranthus caudatus \'Viridis\'）切枝：粗茎直立，上部 2–4 片长柄卵形叶；顶生主穗先上扬再弯垂（约 35–45 cm），叶腋另抽 4–6 条短侧穗一起下垂，穗面是一节节小团伞花序的绒线质感。上市季节、价格 待确认。',
  },
  gentian: {
    name: '龙胆',
    tag: '精细建模',
    en: 'Gentian · true 3D',
    cat: 'filler',
    defLen: 55,
    colors: ['#3a4a9c', '#55409a', '#e9ecf2'],
    colorNames: ['蓝紫', '紫', '白'],
    note: '真 3D 切花龙胆（Gentiana，花市蓝紫色品种）：茎直立，叶披针形无柄、交互对生；上部 6–8 节叶腋各生 1–2 朵无梗钟状筒花，顶端簇生 3–5 朵；花筒约 4.5 cm，五裂片半开，裂片间有褶，基部带绿。具体种 / 品种、上市季节、价格 待确认。',
  },
};

const BUILDERS = { amaranthus_green: buildAmaranth, gentian: buildGentian };
const STEM_MATS = { amaranthus_green: amStemMat, gentian: geStemMat };

export function buildXinzhongshiPlant(type, length, seed, color, detail) {
  const def = XINZHONGSHI[type];
  const r = BUILDERS[type](length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat: STEM_MATS[type],
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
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

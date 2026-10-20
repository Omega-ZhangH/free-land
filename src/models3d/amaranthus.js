// 真 3D 千穗谷（垂吊绿色尾穗苋 Amaranthus caudatus 'Viridis'，切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（作品原图 + Wikimedia Commons 花市切花 / 绿色品种图，参考图只留本地，不进仓库）：
// - 作品里是一簇从瓶口同一侧挂下来的绿穗：茎只比瓶口略高，4–5 条穗都挂向同一边，贴着瓶身往下坠。
// - 穗粗短（粗约 2–2.5 cm），长短错开（约 7–22 cm，不等差、不对称），一节一节鼓成粗大团块，往穗尖逐渐变细，
//   末端打一个小弯。
// - 颜色黄绿到嫩绿、深浅不一。
// - 不穿瓶：原点 = 瓶口入口点；穗先拱过瓶口沿，下垂段离瓶轴的距离按「贴瓶包络」只增不减
//   （瓶口附近越过 4.6 cm 竹筒口，往下越过窄口陶瓶 6.5 cm 的瓶腹，再加穗半径和余量）。
// - 切花把大叶都打掉了：只在穗基留两片很小的叶。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';

const TAU = Math.PI * 2;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x6e8f45, roughness: 0.6, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x5f8a3a, roughness: 0.6, vertexColors: true });
applyOrganMaps(leafMat, 'leaf', 0.45);

function perp(T) {
  const a = Math.abs(T.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
  const e1 = new THREE.Vector3().crossVectors(T, a).normalize();
  const e2 = new THREE.Vector3().crossVectors(T, e1).normalize();
  return [e1, e2];
}

function basis(pos, dir, zHint, scale = 1) {
  const y = dir.clone().normalize();
  const z = zHint.clone().addScaledVector(y, -zHint.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.scale(V3(scale, scale, scale));
  m.setPosition(pos);
  return m;
}

/**
 * 垂穗的中轴（v4）：原点是瓶口入口点，穗要挂到瓶口以下、贴着瓶身往下坠。
 * 从茎顶 p0 向外、略向上拱过瓶口沿，然后下垂 drop；下垂段离瓶轴的水平距离按「贴瓶包络」给：
 *   瓶口附近 nearR（越过瓶口 / 竹筒口外沿 4.6 cm + 穗半径），往下渐增到 bellyR（越过窄口陶瓶 6.5 cm 的瓶腹 + 穗半径），
 * 只增不减，所以不会回缩穿进瓶身。dir 是穗所在的方位（单位水平向量，从瓶轴量）。
 */
function tasselCurve(p0, dir, drop, nearR, bellyR, random) {
  const up = V3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(dir, up).normalize();
  const sway = (random() - 0.5) * 2;
  const at = (h, y, sw) => V3(dir.x * h, y, dir.z * h).addScaledVector(side, sw);
  const h0 = p0.x * dir.x + p0.z * dir.z;
  const pts = [p0.clone()];
  // 拱出：先略向上、向外，越过瓶口沿
  pts.push(at(h0 + 0.45 * (nearR - h0), p0.y + 1.2, 0));
  pts.push(at(nearR, p0.y + 0.6, 0));
  const n = Math.max(6, Math.round(drop / 2.2));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const dy = drop * Math.pow(t, 1.1) + 0.6;
    const yy = p0.y - dy + 0.6;
    // 越往下越贴瓶腹包络；瓶口以下 3–15 cm 从 nearR 过渡到 bellyR
    const h = nearR + (bellyR - nearR) * smooth(3, 15, Math.max(0, -yy)) + 0.25 * t;
    pts.push(at(h, yy, sway * 0.8 * Math.sin(t * Math.PI)));
  }
  // 穗尖：往外勾一点
  const last = pts[pts.length - 1];
  pts.push(last.clone().addScaledVector(dir, 0.7).addScaledVector(side, sway * 0.4).addScaledVector(up, -0.7));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/** 沿中轴排串珠花簇；返回花簇数 */
function addTassel(B, mat, curve, thick, cfg, random) {
  const len = curve.getLength();
  const rings = Math.max(8, Math.round(len / cfg.spacing));
  const bead = cfg.bead;
  // 芯：细管，填住花簇之间的空隙
  B.add(
    taperTube(curve, (t) => thick * 0.42 * (1 - 0.65 * smooth(0.55, 1, t)) * smooth(0, 0.04, t + 0.01), Math.max(24, rings), 6, {
      color: () => [0.7, 0.75, 0.65],
    }),
    mat,
  );
  let n = 0;
  const p = new THREE.Vector3();
  for (let i = 0; i < rings; i++) {
    const t = (i + 0.5) / rings;
    curve.getPointAt(t, p);
    const T = curve.getTangentAt(t);
    const [e1, e2] = perp(T);
    // 粗细：从穗基往穗尖逐渐变细（团块也越来越小）
    const taper = smooth(0, 0.04, t) * (1 - 0.72 * Math.pow(t, 1.3));
    const rr = thick * 0.5 * (0.3 + 0.7 * taper);
    // 一节一节粗大的团块：每 cfg.nodeRings 环鼓成一节，节间明显收细
    const ph = ((i + cfg.phase) % cfg.nodeRings) / cfg.nodeRings;
    const knot = 0.55 + 0.75 * Math.pow(Math.sin(Math.PI * ph), 1.6) + 0.08 * (random() - 0.5);
    const k = Math.max(3, Math.round(cfg.perRing * (0.5 + 0.5 * taper) * (0.7 + 0.3 * knot)));
    const a0 = random() * TAU;
    for (let j = 0; j < k; j++) {
      const a = a0 + (j / k) * TAU + (random() - 0.5) * 0.5;
      const rad = rr * knot * (0.65 + 0.35 * random());
      const pos = p
        .clone()
        .addScaledVector(e1, Math.cos(a) * rad)
        .addScaledVector(e2, Math.sin(a) * rad)
        .addScaledVector(T, (random() - 0.5) * cfg.spacing * 0.5);
      const s = cfg.beadR * (0.4 + 0.6 * taper) * (0.8 + 0.4 * random()) * (0.6 + 0.5 * knot);
      const m = new THREE.Matrix4().compose(
        pos,
        new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * TAU, random() * TAU, 0)),
        V3(s, s * (0.85 + 0.3 * random()), s),
      );
      B.add(bead[(i + j) % bead.length], mat, m);
      n++;
    }
  }
  return n;
}

/** 宽卵形全缘叶：叶尖略下垂，主脉 + 侧脉（顶点色）；局部 +Y 叶尖，+Z 正面 */
function leafGeo(len, wid, nu, nv) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.5 * wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + 0.98 * v)), 0.7) * (1 - 0.25 * v);
      out.set(s * w, v * len, Math.abs(s) * w * 0.18 - 0.25 * len * v * v);
    },
    nu,
    nv,
    {
      thickness: 0.03,
      color: (u, v, back) => {
        const s = 2 * u - 1;
        const mid = Math.abs(s) < 0.08 ? 0.18 : 0;
        // 侧脉：从主脉斜向叶缘
        const lat = 0.08 * Math.pow(0.5 + 0.5 * Math.cos((v * 7 - Math.abs(s) * 1.2) * TAU), 8);
        const k = (0.84 + 0.1 * v + mid + lat) * (back ? 1.2 : 1);
        return [k, k, k * 0.92];
      },
    },
  );
}

function buildAmaranthus(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const B = new Builder();
  // 原点 = 瓶口入口点：茎只比瓶口高几厘米，穗从瓶口一侧挂下来
  const stemLen = Math.max(4.5, length - 2);
  const lean = random() * TAU;
  const lx = Math.cos(lean);
  const lz = Math.sin(lean);
  const stem = new THREE.CatmullRomCurve3(
    [
      V3(0, -0.4, 0),
      V3(lx * 0.15, stemLen * 0.4, lz * 0.15),
      V3(lx * 0.4, stemLen * 0.8, lz * 0.4),
      V3(lx * 0.9, stemLen, lz * 0.9),
    ],
    false,
    'centripetal',
  );
  const stemR = 0.42;
  // 茎：粗壮，上部颜色略浅
  B.add(
    taperTube(stem, (t) => stemR * (1 - 0.3 * t), Math.max(18, Math.round(30 * ps)), tier === 'low' ? 7 : 10, {
      color: (t) => [0.9 + 0.1 * t, 0.92 + 0.08 * t, 0.9],
    }),
    stemMat,
  );

  const tasselMat = new THREE.MeshStandardMaterial({
    color,
    vertexColors: true,
    roughness: 0.82,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  tasselMat.userData.role = 'petal';
  tasselMat.userData.owned = true;

  const cfg =
    tier === 'high'
      ? { spacing: 0.75, perRing: 6, beadR: 0.78, nodeRings: 4 }
      : tier === 'medium'
        ? { spacing: 0.85, perRing: 5, beadR: 0.85, nodeRings: 4 }
        : { spacing: 1.0, perRing: 4, beadR: 0.95, nodeRings: 3 };
  // 花簇：低多边形小球（球面法线，平滑着色），三种深浅轮换
  cfg.bead = [0, 1, 2].map((k) => {
    const g = new THREE.IcosahedronGeometry(1, 0);
    const c = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      const v = 0.82 + 0.1 * k + 0.08 * Math.sin(i * 2.3 + k);
      c.set([v, v, v * 0.95], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    // 法线取球面方向：20 面的小球看起来是圆的，不显棱角
    const nrm = g.attributes.position.array.slice();
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    return g;
  });

  const top = stem.getPointAt(1);
  const tOfY = (y) => Math.min(0.999, Math.max(0, (y + 0.4) / (stemLen + 0.4)));
  let clusters = 0;
  let tassels = 0;
  // v4：一簇穗都从茎顶挂到瓶口同一侧（lean 方向 ±0.75 rad，不对称），贴着瓶身往下坠；
  // 粗短、一节一节，长短错开（22/16/12.5/9.5/7 cm，不等差）。
  const dmax = 24;
  const defs = [
    { dy: 0.2, yaw: -0.12, drop: 22, thick: 2.5 },
    { dy: 0.6, yaw: 0.34, drop: 16, thick: 2.35 },
    { dy: 1.0, yaw: -0.5, drop: 12.5, thick: 2.2 },
    { dy: 1.3, yaw: 0.66, drop: 9.5, thick: 2.1 },
  ];
  if (tier !== 'low') defs.push({ dy: 1.7, yaw: -0.75, drop: 7, thick: 1.9 });
  defs.forEach((sd) => {
    const p = stem.getPointAt(tOfY(Math.max(3, stemLen - sd.dy))); // 穗基至少高出瓶口 3 cm，粗穗基部不压到瓶口沿
    const yaw = lean + sd.yaw;
    const dir = V3(Math.cos(yaw), 0, Math.sin(yaw));
    // 穗团块最大半径约 0.67·thick + 1.2·beadR；瓶口处再留 1.6 cm、瓶腹处 2.6 cm 余量（植株倾斜到 8° 也不碰瓶）
    const rad = 0.67 * sd.thick + 1.2 * cfg.beadR;
    const c = tasselCurve(p, dir, Math.min(dmax, sd.drop * (0.92 + 0.16 * random())), 4.6 + rad + 1.6, 6.5 + rad + 2.6, random);
    cfg.phase = Math.floor(random() * cfg.nodeRings);
    clusters += addTassel(B, tasselMat, c, sd.thick, cfg, random);
    tassels++;
  });

  // 叶：切花把大叶都打掉了，只在穗基留 2 片很小的叶（长约 2.5 cm）
  const nLeaves = ls >= 0.75 ? 2 : 1;
  const lnu = tier === 'high' ? 6 : 5;
  const lnv = tier === 'high' ? 6 : 5;
  let leaves = 0;
  for (let i = 0; i < nLeaves; i++) {
    const p = stem.getPointAt(tOfY(Math.max(0.5, stemLen - 2.4 - i * 1.0)));
    const yaw = lean + Math.PI + 0.6 + i * 2.4;
    const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const dir = out.clone().multiplyScalar(0.9).add(V3(0, 0.35, 0));
    const side = new THREE.Vector3().crossVectors(out, V3(0, 1, 0));
    const face = V3(0, 1, 0).addScaledVector(out, -0.6).addScaledVector(side, (random() - 0.5) * 1.2);
    B.add(leafGeo(2.5, 1.5, lnu, lnv), leafMat, basis(p, dir, face));
    leaves++;
  }

  return {
    B,
    head: top.clone().add(V3(Math.cos(lean) * 7, -8, Math.sin(lean) * 7)),
    headR: 6,
    stemR,
    accent: [tasselMat],
    smallMats: [leafMat],
    stats: { heads: tassels, tassels, clusters, leaves },
  };
}

export const AMARANTHUS = {
  amaranthus: {
    name: '千穗谷（垂吊绿）',
    tag: '精细建模',
    en: 'Hanging amaranth · true 3D',
    cat: 'main',
    defLen: 8,
    colors: ['#a9c45a', '#b8cf6a', '#8fae4e'],
    colorNames: ['黄绿', '嫩绿', '绿色'],
    note: '真 3D 垂吊绿色尾穗苋（Amaranthus caudatus，千穗谷）切花：从瓶口同一侧挂下来的一簇黄绿色粗短绒穗：4–5 条、长约 7–22 cm 长短错开，一节一节的粗大团块往穗尖渐细，贴着瓶身往下坠、末端打弯；去掉了大叶，只在穗基留两片小叶。品种、花期、价格 待确认。',
  },
};

export function buildAmaranthusPlant(type, length, seed, color, detail) {
  const def = AMARANTHUS[type] || AMARANTHUS.amaranthus;
  const r = buildAmaranthus(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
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

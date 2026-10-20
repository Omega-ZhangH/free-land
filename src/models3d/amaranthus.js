// 真 3D 千穗谷（垂吊绿色尾穗苋 Amaranthus caudatus 'Viridis'，切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（作品原图 + Wikimedia Commons 花市切花 / 绿色品种图，参考图只留本地，不进仓库）：
// - 作品里是一串从瓶口垂下来的绿穗：茎只比瓶口略高，茎顶一小段同时垂下 4–5 条穗。
// - 主穗约 40 cm，侧穗 15–30 cm，粗约 1.2–1.6 cm，像软绒线绳：先短短拱出，然后像软绳一样下坠，
//   越往下越竖直，末端变细、打一个小弯。
// - 穗面由密集的小圆球花簇串成，一节一节鼓成绒团，颜色黄绿到嫩绿、深浅不一。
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
 * 垂穗的中轴（v3）：从茎顶 p0 先向上、向外拱出一道弧（约 3 cm 高），水平离开茎顶 reach（≥ 10 cm，
 * 越过窄口陶瓶最宽 6.5 cm 的瓶腹再留出团块半径），然后像软绳一样下垂 drop；下垂段水平距离只增不减，
 * 不会缩回去穿进瓶身。途中轻微左右摆、末端向外勾一个小弯。
 */
function tasselCurve(p0, out, drop, reach, random) {
  const up = V3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(out, up).normalize();
  const sway = (random() - 0.5) * 2;
  const rise = 3.0;
  const ta = 0.32; // 拱出段占的参数比例
  const pts = [p0.clone()];
  const n = 16;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const a = Math.min(1, t / ta);
    const d = Math.max(0, (t - ta) / (1 - ta));
    // 水平：拱出段快速到达 reach，之后只缓缓再外伸一点
    const hx = reach * (1 - (1 - a) * (1 - a)) + 1.5 * d;
    // 竖直：拱出段先上后回到茎顶高度，下垂段先慢后快
    const vy = rise * Math.sin(Math.PI * a) * (a < 0.5 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (a - 0.5))) - drop * Math.pow(d, 1.25);
    pts.push(
      p0
        .clone()
        .addScaledVector(out, hx)
        .addScaledVector(side, sway * Math.sin(d * Math.PI * 1.3) * 1.2)
        .addScaledVector(up, vy),
    );
  }
  const last = pts[pts.length - 1];
  pts.push(last.clone().addScaledVector(out, 1.0).addScaledVector(side, sway * 0.5).addScaledVector(up, -0.6));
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
  // 茎至少 26 cm：插在瓶底（22 cm 窄口陶瓶）时茎顶仍高出瓶口约 4 cm，穗从瓶口上方拱出，不在瓶里起穗
  const stemLen = Math.max(26, length - 2);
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
  // 一串穗都从茎顶一小段垂下：主穗最长，侧穗 3–4 条长短不一，方向错开，彼此分开
  const ls2 = Math.max(0.9, Math.min(1.05, length / 45)); // 穗长基本不随茎长变：短茎插在瓶口也照样长长垂下
  // reach 从茎顶算；茎顶偏离瓶轴不到 1 cm，所以离瓶轴 ≥ 9 cm，减去团块半径仍在 6.5 cm 瓶腹之外。
  // 下垂量不超过茎顶高度（穗尖停在桌面以上）。
  const dmax = (y) => Math.max(8, y - 2);
  const defs = [
    { y: stemLen - 0.3, yaw: lean, drop: Math.min(dmax(stemLen), 34 * ls2), reach: 10.5, thick: 1.6 },
    { y: stemLen - 0.9, yaw: lean + 1.25, drop: Math.min(dmax(stemLen), 27 * ls2), reach: 10, thick: 1.45 },
    { y: stemLen - 1.5, yaw: lean - 1.2, drop: Math.min(dmax(stemLen), 22 * ls2), reach: 10, thick: 1.4 },
    { y: stemLen - 2.1, yaw: lean + 2.5, drop: Math.min(dmax(stemLen), 17 * ls2), reach: 10.5, thick: 1.3 },
  ];
  if (tier !== 'low') defs.push({ y: stemLen - 2.7, yaw: lean - 2.5, drop: Math.min(dmax(stemLen), 14 * ls2), reach: 10.5, thick: 1.2 });
  defs.forEach((sd, k) => {
    const p = stem.getPointAt(tOfY(sd.y));
    const c = tasselCurve(p, V3(Math.cos(sd.yaw), 0, Math.sin(sd.yaw)), sd.drop, sd.reach, random);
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
    const p = stem.getPointAt(tOfY(stemLen - 3.2 - i * 1.6));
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
    head: top.clone().add(V3(Math.cos(lean) * 6, -6, Math.sin(lean) * 6)),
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
    defLen: 30,
    colors: ['#a9c45a', '#b8cf6a', '#8fae4e'],
    colorNames: ['黄绿', '嫩绿', '绿色'],
    note: '真 3D 垂吊绿色尾穗苋（Amaranthus caudatus，千穗谷）切花：从瓶口垂下的一串黄绿色绒穗：主穗约 40 cm，另有 3–4 条 15–30 cm 的侧穗，都由一节节小圆球花簇串成，软软下坠、末端收细打弯；去掉了大叶，只在穗基留两片小叶。品种、花期、价格 待确认。',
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

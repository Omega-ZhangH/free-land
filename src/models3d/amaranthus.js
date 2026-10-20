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
 * 垂穗的中轴：从 p0 沿 out 方向先短短拱出，再在重力下像软绳一样垂下 drop（悬链线式：
 * 出口段水平分量迅速衰减，越往下越接近竖直），途中轻微左右摆、末端向外勾一个小弯。
 */
function tasselCurve(p0, out, drop, reach, random) {
  const up = V3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(out, up).normalize();
  const sway = (random() - 0.5) * 2;
  const pts = [p0.clone(), p0.clone().addScaledVector(out, 1.2).addScaledVector(up, 0.9)];
  const n = 10;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    // 水平：快速到达 reach 后几乎不再外伸；竖直：先慢后快（软绳下坠）
    const hx = 1.6 + reach * (1 - Math.exp(-4 * t));
    const vy = 0.6 - drop * (t * 0.25 + 0.75 * t * t) ;
    pts.push(
      p0
        .clone()
        .addScaledVector(out, hx)
        .addScaledVector(side, sway * Math.sin(t * Math.PI * 1.3) * 1.4)
        .addScaledVector(up, vy),
    );
  }
  // 末端小弯：往外、往上勾一点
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
    // 粗细：拱出段由细变粗，下垂段保持，末端收细
    const taper = smooth(0, 0.06, t) * (1 - 0.7 * smooth(0.6, 1, t));
    const rr = thick * 0.5 * (0.35 + 0.65 * taper);
    // 局部「结」：每隔几环鼓一点（串珠感）
    // 每隔几环鼓成一团（作品里的穗是一节一节的绒团）
    const knot = 0.85 + 0.45 * Math.pow(Math.sin(i * 0.42 + cfg.phase), 2) + 0.1 * Math.sin(i * 1.7 + random() * 0.6);
    const k = Math.max(3, Math.round(cfg.perRing * (0.55 + 0.45 * taper)));
    const a0 = random() * TAU;
    for (let j = 0; j < k; j++) {
      const a = a0 + (j / k) * TAU + (random() - 0.5) * 0.5;
      const rad = rr * knot * (0.7 + 0.3 * random());
      const pos = p
        .clone()
        .addScaledVector(e1, Math.cos(a) * rad)
        .addScaledVector(e2, Math.sin(a) * rad)
        .addScaledVector(T, (random() - 0.5) * cfg.spacing * 0.6);
      const s = cfg.beadR * (0.6 + 0.4 * taper) * (0.75 + 0.5 * random()) * knot;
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
  const stemLen = Math.max(8, length - 2); // 允许很短：茎只比瓶口高一点，穗从瓶口垂下
  const lean = random() * TAU;
  const lx = Math.cos(lean);
  const lz = Math.sin(lean);
  const stem = new THREE.CatmullRomCurve3(
    [
      V3(0, -0.4, 0),
      V3(lx * 0.3, stemLen * 0.4, lz * 0.3),
      V3(lx * 1.0, stemLen * 0.8, lz * 1.0),
      V3(lx * 2.6, stemLen, lz * 2.6),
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
      ? { spacing: 0.6, perRing: 6, beadR: 0.46 }
      : tier === 'medium'
        ? { spacing: 0.7, perRing: 5, beadR: 0.52 }
        : { spacing: 0.85, perRing: 4, beadR: 0.6 };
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
  const defs = [
    { y: stemLen, yaw: lean, drop: 40 * ls2, reach: 7.5, thick: 1.6 },
    { y: stemLen - 1.2, yaw: lean + 1.0, drop: 29 * ls2, reach: 7, thick: 1.4 },
    { y: stemLen - 2.0, yaw: lean - 0.95, drop: 24 * ls2, reach: 6.5, thick: 1.35 },
    { y: stemLen - 3.0, yaw: lean + 2.1, drop: 18 * ls2, reach: 5.5, thick: 1.25 },
  ];
  if (tier !== 'low') defs.push({ y: stemLen - 3.8, yaw: lean - 2.1, drop: 15 * ls2, reach: 5, thick: 1.15 });
  defs.forEach((sd, k) => {
    const p = k === 0 ? top : stem.getPointAt(tOfY(sd.y));
    const c = tasselCurve(p, V3(Math.cos(sd.yaw), 0, Math.sin(sd.yaw)), sd.drop, sd.reach, random);
    cfg.phase = random() * TAU;
    clusters += addTassel(B, tasselMat, c, sd.thick, cfg, random);
    tassels++;
  });

  // 叶：切花把大叶都打掉了，只在穗基留 2 片很小的叶（长约 2.5 cm）
  const nLeaves = ls >= 0.75 ? 2 : 1;
  const lnu = tier === 'high' ? 6 : 5;
  const lnv = tier === 'high' ? 6 : 5;
  let leaves = 0;
  for (let i = 0; i < nLeaves; i++) {
    const p = stem.getPointAt(tOfY(stemLen - 1.5 - i * 2.2));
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
    head: top.clone().add(V3(Math.cos(lean) * 4, -8, Math.sin(lean) * 4)),
    headR: 4.5,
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
    defLen: 16,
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

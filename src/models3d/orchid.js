// 真 3D 蝴蝶兰（切花大花蕙兰型花序，Phalaenopsis hybrid）。
// 弯弧花梗，花沿花序轴交替着生；尖端是小花苞，向下逐朵变大直至盛开。
// 唇瓣用顶点色做成异色（更深，边缘发白，喉部黄色），换色时花瓣跟材料色走、唇瓣仍分开。
// 1 unit = 1 cm。petal-material.js 只调用、不修改。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, V3, smooth, rng } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (n, scale) => Math.max(3, Math.round(n * scale));

function petalMaterial(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.4,
    sheen: 0.48,
    sheenRoughness: 0.38,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.5),
    emissive: c.clone(),
    emissiveIntensity: 0.03,
  });
  applyOrganMaps(m, 'petal', 0.22);
  addBacklight(m, 0.28);
  addPaleMix(m);
  return m;
}

function stemMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0x5a7340, roughness: 0.58, vertexColors: true });
}

const bractMat = new THREE.MeshStandardMaterial({ color: 0x4c6a34, roughness: 0.66, vertexColors: true });
applyOrganMaps(bractMat, 'leaf', 0.4);

/** 局部 +Y 为尖端，+Z 为正面。yDir / zDir 给出花空间里的朝向。 */
function frameMatrix(yDir, zDir, pos, scale = 1) {
  const y = yDir.clone().normalize();
  const z = zDir.clone().addScaledVector(y, -zDir.clone().dot(y));
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  z.crossVectors(x, y).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  if (scale !== 1) m.scale(new THREE.Vector3(scale, scale, scale));
  m.setPosition(pos);
  return m;
}

/** 花平面里的器官：azimuth 0 = 朝上，elevate > 0 尖端转向观众。 */
function organMatrix(azimuth, elevate, pos) {
  const y = new THREE.Vector3(
    Math.sin(azimuth) * Math.cos(elevate),
    Math.cos(azimuth) * Math.cos(elevate),
    Math.sin(elevate),
  );
  return frameMatrix(y, V3(0, 0, 1), pos || V3());
}

function blade({ len, wid, nu, nv, thick = 0.05, profile, cup = 0.2, reflex = 0, arch = 0, wave = 0, groove = 0.08, colorFn }) {
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const e = Math.abs(s);
    const w = wid * 0.5 * profile(v);
    const tip = clamp01((v - 0.62) / 0.38);
    let x = s * w;
    let y = v * len - e * e * len * 0.07 * v * v;
    let z = arch * Math.sin(Math.PI * v) * len * 0.12;
    z += cup * e * e * wid * Math.sin(Math.PI * Math.min(1, v * 1.05));
    z -= groove * (1 - e) * (1 - e) * Math.sin(Math.PI * v) * wid;
    if (wave) z += wave * Math.sin((s * 2.2 + v * 3.1) * Math.PI) * e * e * v * wid;
    if (reflex) {
      z -= reflex * tip * (0.3 + 0.7 * e * e) * wid;
      y -= reflex * tip * 0.06 * len;
    }
    o.set(x, y, z);
  }, nu, nv, { thickness: thick, color: colorFn });
}

const sepalProfile = (v) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.88))), 0.6);
const petalProfile = (v) => {
  const body = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp01(v), 0.5))), 0.36);
  const q = clamp01((v - 0.7) / 0.3);
  const round = Math.sqrt(Math.max(0, 1 - q * q));
  return body * (v < 0.7 ? 1 : 0.28 + 0.72 * round);
};

function petalColor(u, v, back) {
  const s = Math.abs(u * 2 - 1);
  const base = 1 - smooth(0, 0.42, v);
  const shade = 0.93 - 0.07 * base - 0.03 * Math.pow(0.5 + 0.5 * Math.cos(s * Math.PI * 4), 2) * base;
  const edge = Math.pow(s, 2.6) * smooth(0.35, 0.92, v) * 0.62;
  return paleColor([shade, shade * 0.985, shade * 0.99], back ? 0 : edge);
}

function dorsalGeo(ps) {
  return blade({
    len: 4.55, wid: 2.35, nu: seg(8, ps), nv: seg(14, ps), thick: 0.045,
    profile: sepalProfile, cup: 0.22, reflex: 0.12, arch: 0.06, groove: 0.05, colorFn: petalColor,
  });
}
function petalGeo(ps) {
  return blade({
    len: 4.15, wid: 4.35, nu: seg(12, ps), nv: seg(16, ps), thick: 0.055,
    profile: petalProfile, cup: 0.16, reflex: 0.22, arch: 0.04, wave: 0.035, groove: 0.045, colorFn: petalColor,
  });
}
function latSepalGeo(ps) {
  return blade({
    len: 4.2, wid: 2.55, nu: seg(8, ps), nv: seg(13, ps), thick: 0.045,
    profile: sepalProfile, cup: 0.2, reflex: 0.16, arch: 0.02, groove: 0.05, colorFn: petalColor,
  });
}

function lipColor(u, v, back) {
  const s = u * 2 - 1;
  const e = Math.abs(s);
  const vein = Math.pow(0.5 + 0.5 * Math.cos(s * Math.PI * (2.5 + v * 5)), 3);
  const dark = 1 - 0.22 * vein * (1 - v * 0.35);
  const margin = Math.pow(e, 1.7) * smooth(0.25, 0.88, v);
  const body = [0.58 * dark, 0.16 * dark, 0.4 * dark];
  return paleColor(body, back ? margin * 0.25 : margin * 0.82);
}

function lipMidGeo(ps) {
  const nu = seg(14, ps);
  const nv = seg(16, ps);
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const e = Math.abs(s);
    const half = 0.24
      + 0.95 * smooth(0.02, 0.28, v)
      + 0.72 * smooth(0.22, 0.5, v)
      - 0.28 * smooth(0.46, 0.66, v)
      + 0.42 * smooth(0.62, 0.9, v);
    const notch = Math.exp(-s * s * 12) * clamp01((v - 0.55) / 0.45);
    const tooth = Math.exp(-s * s * 70) * clamp01((v - 0.86) / 0.14);
    const y = -0.12 - v * 2.65 + notch * 0.78 - tooth * 0.38;
    const x = s * half;
    let z = 0.38 + v * 1.15;
    z += e * e * 0.38 * (1 - v * 0.35);
    z -= (1 - e * e) * 0.12 * Math.sin(Math.PI * v);
    z -= clamp01((v - 0.7) / 0.3) * e * 0.28;
    z += notch * 0.12;
    o.set(x, y, z);
  }, nu, nv, { thickness: 0.07, color: lipColor });
}

function lipLobeGeo(sign, ps) {
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = 0.58 * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.55);
    const curl = v * v;
    const x = sign * (0.34 + v * 0.16 - curl * 0.5) + s * w;
    const y = 0.02 + v * 1.28 - curl * 0.12;
    const z = 0.32 + v * 0.42 + Math.abs(s) * 0.05;
    o.set(x, y, z);
  }, seg(6, ps), seg(8, ps), {
    thickness: 0.045,
    color: (u, v, back) => {
      const s = u * 2 - 1;
      const stripe = 0.7 + 0.3 * (0.5 + 0.5 * Math.sin((s * 3.4 + v * 1.2) * Math.PI * 2));
      const c = [0.5 * stripe, 0.14 * stripe, 0.34 * stripe];
      return back ? c.map((x) => x * 0.86) : c;
    },
  });
}

function callusGeo(ps) {
  const spots = [[-0.28, 0.32], [0.22, 0.4], [0.02, 0.58], [-0.18, 0.72], [0.32, 0.66], [-0.02, 0.2]];
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = 0.34 * (1 - v * 0.35);
    const ridge = Math.sin(s * Math.PI * 2.2) * 0.055 * (1 - v);
    o.set(s * w, -0.08 - v * 0.62, 0.58 + v * 0.32 + ridge + (1 - s * s) * 0.07);
  }, seg(8, ps), seg(6, ps), {
    thickness: 0.06,
    color: (u, v) => {
      const s = u * 2 - 1;
      let spot = 0;
      for (const [px, py] of spots) spot += Math.exp(-((s - px) ** 2 + (v - py) ** 2) * 70);
      spot = Math.min(1, spot);
      return [1, 0.8 - spot * 0.48, 0.16 - spot * 0.08];
    },
  });
}

function columnGeo() {
  const curve = new THREE.CatmullRomCurve3([
    V3(0, 0.06, 0.18),
    V3(0, 0.2, 0.46),
    V3(0, 0.06, 0.74),
    V3(0, -0.1, 0.96),
  ]);
  return taperTube(curve, (t) => 0.2 - t * 0.07, 8, 6, {
    color: () => paleColor([0.97, 0.95, 0.9], 0.7),
  });
}

function antherGeo() {
  const g = new THREE.SphereGeometry(0.15, 8, 6);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const c = paleColor([1, 0.84, 0.32], 0.12);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function bractGeo(ps) {
  return blade({
    len: 1.2, wid: 0.52, nu: seg(4, ps), nv: seg(6, ps), thick: 0.03,
    profile: (v) => Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.7) * (1 - 0.35 * v),
    cup: 0.18, reflex: 0, arch: 0.04, groove: 0.02,
    colorFn: (u, v, back) => (back ? [0.7, 0.82, 0.58] : [0.82, 0.94, 0.66]),
  });
}

function budColor(spread) {
  return (u, v, back) => {
    const g = clamp01(0.95 - spread * 1.35 - v * (0.35 + spread));
    const c = [1 - g * 0.42, 1 - g * 0.12, 1 - g * 0.58];
    return back ? c.map((x) => x * 0.9) : c;
  };
}

function budBlade(ps, scale, spread) {
  return blade({
    len: 2.15 * scale,
    wid: 0.95 * scale * (0.85 + spread * 0.35),
    nu: seg(6, ps),
    nv: seg(9, ps),
    thick: 0.04,
    profile: (v) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.9))), 0.58),
    cup: 0.7 - spread * 0.25,
    arch: 0.1,
    groove: 0.04,
    colorFn: budColor(spread),
  });
}

/** 三片萼片收成泪滴状花苞，绕尖端轴排开。 */
function addBud(B, mat, yDir, zDir, pos, scale, spread, ps) {
  const F = frameMatrix(yDir, zDir, pos, 1);
  const geo = budBlade(ps, scale, spread);
  const tilt = 0.28 + spread * 0.35;
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 + 0.25;
    const s = Math.sin(tilt);
    const c = Math.cos(tilt);
    const dir = new THREE.Vector3(s * Math.cos(a), c, s * Math.sin(a));
    const face = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    B.add(geo, mat, F.clone().multiply(frameMatrix(dir, face, V3())));
  }
}

/**
 * 一朵花。spread 1 = 盛开，0.6 左右 = 半开。scale 是整朵尺寸。
 * 花的 +Y 朝世界上方（唇瓣在下，蝴蝶兰会转位），+Z 朝观众。
 */
function addBloom(B, mat, up, face, pos, scale, spread, ps, roll) {
  const zDir = face.clone();
  const yDir = up.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(face, roll));
  const F = frameMatrix(yDir, zDir, pos, scale);
  const add = (geo, local) => B.add(geo, mat, local ? F.clone().multiply(local) : F.clone());
  const az = (a) => a * (0.5 + 0.5 * spread);
  const el = (e) => e * spread + (1 - spread) * 0.55;
  const dorsal = dorsalGeo(ps);
  const petal = petalGeo(ps);
  const sepal = latSepalGeo(ps);
  add(dorsal, organMatrix(az(0), el(-0.22), V3(0, 0.08, 0.02)));
  add(petal, organMatrix(az(1.02), el(0.02), V3(0.06, 0.02, 0.12)));
  add(petal, organMatrix(az(-1.02), el(0.02), V3(-0.06, 0.02, 0.12)));
  add(sepal, organMatrix(az(2.2), el(-0.08), V3(0.04, -0.02, 0)));
  add(sepal, organMatrix(az(-2.2), el(-0.08), V3(-0.04, -0.02, 0)));
  if (spread > 0.45) {
    add(lipMidGeo(ps), new THREE.Matrix4());
    add(lipLobeGeo(1, ps), new THREE.Matrix4());
    add(lipLobeGeo(-1, ps), new THREE.Matrix4());
    add(callusGeo(ps), new THREE.Matrix4());
    add(columnGeo(), new THREE.Matrix4());
    add(antherGeo(), new THREE.Matrix4().makeTranslation(0, -0.1, 1.0).multiply(new THREE.Matrix4().makeScale(1.15, 0.72, 0.9)));
  }
}

/**
 * 花序轴：先直立，再向 +Z 弯成弓，末端下垂。
 * 侧面（从 +X 看）能看到整段弓；花脸朝 +Z，正面看得到。弧长大约等于枝长 L。
 */
function spikeCurve(L, yaw) {
  const k = L / 42;
  const raw = [
    [0, -0.4, 0],
    [0.05, 5.6, 0.25],
    [0.1, 11.8, 1.1],
    [0.06, 17.6, 4.2],
    [-0.12, 22.8, 9.0],
    [-0.28, 25.2, 13.6],
    [-0.08, 20.6, 17.8],
    [0.18, 14.8, 20.6],
  ];
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pts = raw.map(([x, y, z]) => V3((x * c - z * s) * k, y * k, (x * s + z * c) * k));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

function showBract(i, leafScale) {
  if (leafScale >= 0.95) return true;
  if (leafScale >= 0.7) return i % 2 === 0;
  return i % 3 === 0;
}

function buildOrchid(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(12, length || 42);
  const B = new Builder();
  const accent = petalMaterial(color || '#f7f4f0');
  const stemMat = stemMaterial();
  const yaw = (random() - 0.5) * 0.22;
  const curve = spikeCurve(L, yaw);
  const openN = Math.max(3, Math.min(6, Math.round(L / 8.5)));
  const budN = L >= 34 ? 3 : 2;
  const nodes = [];
  for (let i = 0; i < openN; i++) {
    const u = openN === 1 ? 0 : i / (openN - 1);
    nodes.push({ t: 0.4 + u * 0.38, kind: 'open', u });
  }
  for (let j = 0; j < budN; j++) {
    const u = budN === 1 ? 1 : j / (budN - 1);
    nodes.push({ t: 0.84 + u * 0.13, kind: 'bud', u, j });
  }
  const radius = (t) => {
    let r = 0.27 - 0.11 * t;
    for (const n of nodes) {
      const d = (t - n.t) * 26;
      r += Math.exp(-d * d) * 0.03;
    }
    return r;
  };
  B.add(taperTube(curve, radius, Math.max(40, Math.round(72 * ps)), Math.max(6, Math.round(8 * ps)), {
    color: (t) => {
      const k = 0.82 + 0.16 * (1 - t);
      return [k, 0.98 * k, 0.9 * k];
    },
  }), stemMat);

  const up = V3(0, 1, 0);
  const heads = [];
  const sizes = [];
  const spreads = [];
  let bracts = 0;
  const bract = bractGeo(ps);
  nodes.forEach((n, i) => {
    const t = Math.min(0.995, n.t);
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = i % 2 === 0 ? 1 : -1;
    const yawJ = side * (0.16 + random() * 0.05);
    // 花脸朝弓的外侧（大致 +Z），左右略错开，正面能看见整张脸
    const face = new THREE.Vector3(Math.sin(yaw + yawJ), -0.05, Math.cos(yaw + yawJ)).normalize();
    const right = new THREE.Vector3().crossVectors(up, face);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    const pedLen = n.kind === 'bud' ? 1.6 + (1 - n.u) * 0.5 : 2.8 + (1 - n.u) * 0.9;
    const end = p.clone()
      .addScaledVector(face, pedLen)
      .addScaledVector(right, side * (n.kind === 'bud' ? 0.35 : 1.15))
      .addScaledVector(up, n.kind === 'bud' ? 0.2 : -0.35);
    const mid = p.clone().addScaledVector(tangent, 0.35).addScaledVector(face, pedLen * 0.45).addScaledVector(up, 0.12);
    B.add(taperTube(new THREE.CatmullRomCurve3([p, mid, end]), (tt) => 0.075 + tt * tt * 0.05, 8, 5), stemMat);
    if (showBract(i, ls)) {
      const bdir = tangent.clone().addScaledVector(right, -side * 0.25).addScaledVector(up, 0.15).normalize();
      B.add(bract, bractMat, frameMatrix(bdir, face, p.clone().addScaledVector(tangent, -0.12)));
      bracts++;
    }
    if (n.kind === 'open') {
      const spread = i === openN - 1 ? 0.6 : 1 - i * 0.035;
      const scale = 1.06 - (openN === 1 ? 0 : (i / (openN - 1)) * 0.4);
      const roll = (random() - 0.5) * 0.16;
      addBloom(B, accent, up, face, end, scale, spread, ps, roll);
      heads.push({ p: end.clone().addScaledVector(up, 0.35 * scale), r: 4.6 * scale });
      sizes.push(+scale.toFixed(3));
      spreads.push(+spread.toFixed(3));
    } else {
      const scale = 1.05 - n.j * 0.22;
      const spread = 0.34 - n.j * 0.1;
      const tip = tangent.clone().multiplyScalar(0.75).add(face).normalize();
      addBud(B, accent, tip, face, end, scale, Math.max(0.08, spread), ps);
      heads.push({ p: end.clone().addScaledVector(tip, 0.7 * scale), r: 1.15 * scale });
      sizes.push(+scale.toFixed(3));
      spreads.push(+Math.max(0.08, spread).toFixed(3));
    }
  });

  const primary = heads[Math.min(2, openN - 1)] || heads[0];
  return {
    B,
    head: primary.p.clone(),
    headR: primary.r,
    headPoints: heads,
    stemR: 0.27,
    stemMat,
    accent: [accent],
    smallMats: [bractMat],
    stats: { open: openN, buds: budN, bracts, sizes, spreads, arc: +curve.getLength().toFixed(2) },
  };
}

export const ORCHID = {
  orchid: {
    name: '蝴蝶兰',
    tag: '精细建模',
    en: 'Phalaenopsis',
    cat: 'main',
    defLen: 42,
    colors: ['#f7f4f0', '#f2b6cf', '#c55a9a', '#e9d36a'],
    colorNames: ['白', '粉', '玫红', '黄'],
    note: '切花蝴蝶兰：弯弧花枝，花沿花序轴交替排开，尖端花苞向下逐朵变大至盛开；唇瓣比花瓣更深，喉部黄色。花径按大花型约 8–11 cm，枝长 1 unit = 1 cm。具体品种待确认。',
  },
};

export function buildOrchidPlant(type, length, seed, color, detail) {
  const def = ORCHID[type] || ORCHID.orchid;
  const res = buildOrchid(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = res.B.build();
  g.userData = {
    head: res.head,
    headR: res.headR,
    headPoints: res.headPoints,
    stemR: res.stemR,
    stemMat: res.stemMat,
    accent: res.accent,
    type: 'orchid',
    stats: res.stats,
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && res.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}

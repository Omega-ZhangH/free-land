// 真 3D 蝴蝶兰（切花大花型，Phalaenopsis hybrid）。
// 一根连续花茎：下方直立，顶部向一侧弯成弧，末端略下垂。
// 花用短花梗挂在弧的下侧、朝向观众的一侧，花脸朝前，茎留在花的后方，不穿过花。
// 一朵花：三片尖卵形萼片（上一下二）+ 两片很宽的圆形侧瓣，颜色都跟所选花色；
// 中间一个较小的立体唇瓣（中裂片、两个侧裂片、一对卷须，喉部黄色），只有唇瓣异色。
// 尖端是小花苞，沿花序向下逐朵变大。1 unit = 1 cm。petal-material.js 只调用、不修改。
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
    let y = v * len - e * e * len * 0.05 * v * v;
    let z = arch * Math.sin(Math.PI * v) * len * 0.1;
    z += cup * e * e * wid * Math.sin(Math.PI * Math.min(1, v * 1.05));
    z -= groove * (1 - e) * (1 - e) * Math.sin(Math.PI * v) * wid;
    if (wave) z += wave * Math.sin((s * 2.2 + v * 3.1) * Math.PI) * e * e * v * wid;
    if (reflex) {
      z -= reflex * tip * (0.25 + 0.75 * e * e) * wid;
      y -= reflex * tip * 0.05 * len;
    }
    o.set(x, y, z);
  }, nu, nv, { thickness: thick, color: colorFn });
}

/** 尖卵形萼片：中段最宽，两端收尖。 */
const sepalProfile = (v) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.92))), 0.72);
/** 圆形侧瓣：爪窄，中段很宽，先端圆。 */
const petalProfile = (v) => {
  const claw = smooth(0.02, 0.22, v);
  const body = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp01(v), 0.55))), 0.32);
  const q = clamp01((v - 0.72) / 0.28);
  const round = Math.sqrt(Math.max(0, 1 - q * q));
  return body * (0.22 + 0.78 * claw) * (v < 0.72 ? 1 : 0.2 + 0.8 * round);
};

/** 萼片和侧瓣同一套顶点色：接近白，边缘略提白，色相完全由材质色决定。 */
function petalColor(u, v, back) {
  const s = Math.abs(u * 2 - 1);
  const edge = Math.pow(s, 3.4) * smooth(0.45, 0.96, v) * 0.28;
  return paleColor([0.985, 0.985, 0.985], back ? 0 : edge);
}

function dorsalGeo(ps) {
  return blade({
    len: 4.85, wid: 2.25, nu: seg(8, ps), nv: seg(14, ps), thick: 0.14,
    profile: sepalProfile, cup: 0.22, reflex: 0.1, arch: 0.05, groove: 0.05, colorFn: petalColor,
  });
}
function petalGeo(ps) {
  return blade({
    len: 4.55, wid: 5.55, nu: seg(12, ps), nv: seg(16, ps), thick: 0.18,
    profile: petalProfile, cup: 0.28, reflex: 0.18, arch: 0.04, wave: 0.025, groove: 0.04, colorFn: petalColor,
  });
}
function latSepalGeo(ps) {
  return blade({
    len: 4.45, wid: 2.3, nu: seg(8, ps), nv: seg(13, ps), thick: 0.14,
    profile: sepalProfile, cup: 0.2, reflex: 0.12, arch: 0.03, groove: 0.05, colorFn: petalColor,
  });
}

/** 唇瓣本体：比侧瓣深，边缘只薄薄提一点白，大部分顶点留在异色范围。 */
function lipColor(u, v, back) {
  const e = Math.abs(u * 2 - 1);
  const vein = 0.82 + 0.18 * Math.cos((u * 2 - 1) * Math.PI * 3);
  const margin = Math.pow(e, 3.2) * smooth(0.7, 0.98, v);
  const body = [0.52 * vein, 0.14 * vein, 0.36 * vein];
  return paleColor(body, back ? 0 : margin * 0.35);
}

function lipMidGeo(ps) {
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const e = Math.abs(s);
    const half = 0.16
      + 0.62 * smooth(0.05, 0.36, v)
      + 0.38 * smooth(0.3, 0.58, v)
      - 0.16 * smooth(0.5, 0.7, v)
      + 0.28 * smooth(0.66, 0.92, v);
    const notch = Math.exp(-s * s * 16) * smooth(0.55, 0.96, v);
    const y = -0.28 - v * 2.15 + notch * 0.46;
    const x = s * half;
    let z = 0.55 + v * 0.95;
    z += e * e * 0.28 * (1 - v * 0.15);
    z -= (1 - e * e) * 0.1 * Math.sin(Math.PI * v);
    z += notch * 0.08;
    o.set(x, y, z);
  }, seg(12, ps), seg(14, ps), { thickness: 0.14, color: lipColor });
}

/** 唇瓣两侧直立的小侧裂片。 */
function lipLobeGeo(sign, ps) {
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = 0.38 * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.6);
    const curl = v * v;
    const x = sign * (0.22 + v * 0.28 + curl * 0.22) + s * w;
    const y = 0.06 + v * 1.05 - curl * 0.28;
    const z = 0.48 + v * 0.42 + Math.abs(s) * 0.06;
    o.set(x, y, z);
  }, seg(6, ps), seg(8, ps), { thickness: 0.1, color: lipColor });
}


/** 中裂片先端的一对卷须，细、有厚度，颜色跟唇瓣。 */
function tendrilGeo(sign, ps) {
  const curve = new THREE.CatmullRomCurve3([
    V3(sign * 0.42, -2.15, 1.15),
    V3(sign * 0.78, -2.48, 1.22),
    V3(sign * 1.05, -2.62, 0.95),
    V3(sign * 0.82, -2.78, 0.72),
    V3(sign * 0.48, -2.62, 0.88),
  ]);
  const c = [0.5, 0.13, 0.34];
  return taperTube(curve, (t) => 0.055 - t * 0.028, seg(8, ps), 5, { color: () => c });
}

function callusGeo(ps) {
  const spots = [[-0.35, 0.28], [0.3, 0.36], [0.0, 0.55], [-0.22, 0.7], [0.28, 0.68]];
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = 0.36 * (1 - v * 0.2);
    const ridge = Math.sin(s * Math.PI * 2) * 0.05 * (1 - v);
    o.set(s * w, -0.2 - v * 0.62, 0.72 + v * 0.32 + ridge + (1 - s * s) * 0.08);
  }, seg(7, ps), seg(5, ps), {
    thickness: 0.05,
    color: (u, v) => {
      const s = u * 2 - 1;
      let spot = 0;
      for (const [px, py] of spots) spot += Math.exp(-((s - px) ** 2 + (v - py) ** 2) * 48);
      spot = Math.min(1, spot);
      return [1, 0.78 - spot * 0.42, 0.16 - spot * 0.06];
    },
  });
}

function columnGeo() {
  const curve = new THREE.CatmullRomCurve3([
    V3(0, 0.02, 0.28),
    V3(0, 0.12, 0.48),
    V3(0, 0.02, 0.68),
    V3(0, -0.08, 0.82),
  ]);
  return taperTube(curve, (t) => 0.16 - t * 0.05, 7, 6, {
    color: () => paleColor([0.97, 0.96, 0.93], 0.55),
  });
}

function antherGeo() {
  const g = new THREE.SphereGeometry(0.12, 8, 6);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const c = paleColor([1, 0.86, 0.35], 0.08);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function bractGeo(ps) {
  return blade({
    len: 1.05, wid: 0.42, nu: seg(4, ps), nv: seg(6, ps), thick: 0.028,
    profile: (v) => Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.7) * (1 - 0.35 * v),
    cup: 0.16, reflex: 0, arch: 0.03, groove: 0.02,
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
    len: 1.85 * scale,
    wid: 0.78 * scale * (0.85 + spread * 0.35),
    nu: seg(5, ps),
    nv: seg(8, ps),
    thick: 0.04,
    profile: (v) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.9))), 0.58),
    cup: 0.7 - spread * 0.25,
    arch: 0.08,
    groove: 0.03,
    colorFn: budColor(spread),
  });
}

/** 三片萼片收成泪滴状花苞。 */
function addBud(B, mat, yDir, zDir, pos, scale, spread, ps) {
  const F = frameMatrix(yDir, zDir, pos, 1);
  const geo = budBlade(ps, scale, spread);
  const tilt = 0.32 + spread * 0.28;
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 + 0.2;
    const s = Math.sin(tilt);
    const c = Math.cos(tilt);
    const dir = new THREE.Vector3(s * Math.cos(a), c, s * Math.sin(a));
    const face = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    B.add(geo, mat, F.clone().multiply(frameMatrix(dir, face, V3())));
  }
}

/**
 * 一朵花。spread 1 = 盛开。局部 +Y 朝上（唇瓣在下），+Z 朝观众。
 * 萼片与侧瓣同色；唇瓣、侧裂片、卷须用更深的顶点色。
 */
function addBloom(B, mat, up, face, pos, scale, spread, ps, roll) {
  const zDir = face.clone();
  const yDir = up.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(face, roll));
  const F = frameMatrix(yDir, zDir, pos, scale);
  const add = (geo, local) => B.add(geo, mat, local ? F.clone().multiply(local) : F.clone());
  const open = 0.42 + 0.58 * spread;
  add(dorsalGeo(ps), organMatrix(0, -0.16 * open, V3(0, 0.15, -0.08)));
  add(petalGeo(ps), organMatrix(1.18 * open, 0.08 * open, V3(0.05, 0.04, 0.1)));
  add(petalGeo(ps), organMatrix(-1.18 * open, 0.08 * open, V3(-0.05, 0.04, 0.1)));
  add(latSepalGeo(ps), organMatrix(2.45 * open, -0.02 * open, V3(0.03, -0.08, -0.04)));
  add(latSepalGeo(ps), organMatrix(-2.45 * open, -0.02 * open, V3(-0.03, -0.08, -0.04)));
  if (spread > 0.45) {
    add(lipMidGeo(ps), new THREE.Matrix4());
    add(lipLobeGeo(1, ps), new THREE.Matrix4());
    add(lipLobeGeo(-1, ps), new THREE.Matrix4());
    add(tendrilGeo(1, ps), new THREE.Matrix4());
    add(tendrilGeo(-1, ps), new THREE.Matrix4());
    add(callusGeo(ps), new THREE.Matrix4());
    add(columnGeo(), new THREE.Matrix4());
    add(antherGeo(), new THREE.Matrix4().makeTranslation(0, -0.06, 0.86).multiply(new THREE.Matrix4().makeScale(1.1, 0.7, 0.85)));
  }
}

/**
 * 花序轴：先直立，再以等半径圆弧弯向一侧，末端下垂。
 * 参数 t 按弧长均匀。直段和圆弧在接点处切线连续，不会折成折线。
 * 设计长度 LEAD + R * TH_MAX，再按枝长 L 等比缩放。
 */
const SPIKE_LEAD = 7;
const SPIKE_R = 15.2;
const SPIKE_TH = 2.65;
const SPIKE_RAW = SPIKE_LEAD + SPIKE_R * SPIKE_TH;

class SpikeCurve extends THREE.Curve {
  constructor(L, yaw) {
    super();
    this.scale = Math.max(12, L || 42) / 42;
    this.yaw = yaw;
  }
  getPoint(t, optionalTarget = new THREE.Vector3()) {
    const s = clamp01(t) * SPIKE_RAW;
    let x;
    let y;
    let z;
    let th = 0;
    if (s <= SPIKE_LEAD) {
      x = 0;
      y = s;
      z = 0;
    } else {
      th = (s - SPIKE_LEAD) / SPIKE_R;
      x = SPIKE_R * (1 - Math.cos(th));
      y = SPIKE_LEAD + SPIKE_R * Math.sin(th);
      z = -7.2 * Math.pow(th / SPIKE_TH, 1.15);
    }
    const k = this.scale;
    const c = Math.cos(this.yaw);
    const sn = Math.sin(this.yaw);
    return optionalTarget.set((x * c - z * sn) * k, y * k, (x * sn + z * c) * k);
  }
}

/** t → 圆弧转角。直段为 0。 */
function spikeTheta(t) {
  const s = clamp01(t) * SPIKE_RAW;
  return s <= SPIKE_LEAD ? 0 : (s - SPIKE_LEAD) / SPIKE_R;
}

/** 弧的下侧：指向圆心，并略朝观众，花挂在这里，茎留在花的后上方。 */
function underside(th, yaw) {
  const lx = Math.cos(th);
  const ly = -Math.sin(th);
  const lz = 0.72;
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  return new THREE.Vector3(lx * c - lz * sn, ly, lx * sn + lz * c).normalize();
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
  const yaw = (random() - 0.5) * 0.05;
  const curve = new SpikeCurve(L, yaw);
  // 一茎 5–8 朵：盛开在弧的下段，往尖端收成半开，最尖是花苞。
  const openN = Math.max(4, Math.min(6, Math.round(L / 8)));
  const budN = 2;
  // 沿弧长排开：盛开间距约 6–7 cm，往尖端略收，花苞再靠近一点。按枝长缩放。
  const openCm = [11.5, 18.4, 25.0, 31.2, 36.8, 41.6].slice(0, openN);
  const budCm = openN >= 5 ? [44.2, 46.6] : [40.5, 43.2];
  const nodes = [
    ...openCm.map((cm, i) => ({ t: Math.min(0.985, cm / SPIKE_RAW), kind: 'open', u: openN === 1 ? 0 : i / (openN - 1) })),
    ...budCm.slice(0, budN).map((cm, j) => ({ t: Math.min(0.992, cm / SPIKE_RAW), kind: 'bud', u: j / Math.max(1, budN - 1), j })),
  ];
  const radius = (t) => {
    let r = 0.26 - 0.12 * t;
    for (const n of nodes) {
      const d = (t - n.t) * 28;
      r += Math.exp(-d * d) * 0.02;
    }
    return r;
  };
  B.add(taperTube(curve, radius, Math.max(64, Math.round(110 * ps)), Math.max(8, Math.round(10 * ps)), {
    color: (t) => {
      const k = 0.78 + 0.2 * (1 - t);
      return [k * 0.95, k, k * 0.78];
    },
  }), stemMat);

  const up = V3(0, 1, 0);
  const heads = [];
  const sizes = [];
  const spreads = [];
  let bracts = 0;
  const bract = bractGeo(ps);
  nodes.forEach((n, i) => {
    const t = Math.min(0.992, n.t);
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = i % 2 === 0 ? 1 : -1;
    const jitter = (random() - 0.5) * 0.08;
    const th = spikeTheta(t);
    const down = underside(Math.max(th, 0.35), yaw);
    // 花脸大致朝前。短花梗沿弧的下侧伸出，左右略错开，间距跟在弧上。
    const face = new THREE.Vector3(side * 0.07 + jitter, -0.05, 1).normalize();
    const hang = (n.kind === 'bud' ? 1.15 : 2.05) * (L / 42);
    const center = p.clone().addScaledVector(down, hang).add(new THREE.Vector3(side * 0.55, 0, 0));
    const ovary = center.clone().addScaledVector(face, -0.35);
    const mid = p.clone().lerp(ovary, 0.5).addScaledVector(down, 0.15);
    B.add(taperTube(new THREE.CatmullRomCurve3([p, mid, ovary]), (tt) => 0.07 - tt * 0.02, 7, 5), stemMat);
    if (showBract(i, ls)) {
      const bdir = tangent.clone().add(new THREE.Vector3(-side * 0.2, 0.2, -0.15)).normalize();
      B.add(bract, bractMat, frameMatrix(bdir, face, p.clone().addScaledVector(tangent, -0.08)));
      bracts++;
    }
    if (n.kind === 'open') {
      const spread = i === openN - 1 ? 0.52 : i === openN - 2 ? 0.78 : 1 - i * 0.04;
      const scale = 1.0 - (openN === 1 ? 0 : (i / (openN - 1)) * 0.36);
      const roll = (random() - 0.5) * 0.1;
      addBloom(B, accent, up, face, center, scale, spread, ps, roll);
      heads.push({ p: center.clone().addScaledVector(up, 0.15 * scale), r: 4.35 * scale });
      sizes.push(+scale.toFixed(3));
      spreads.push(+spread.toFixed(3));
    } else {
      const scale = 0.9 - n.j * 0.2;
      const spread = 0.28 - n.j * 0.08;
      const tip = tangent.clone().addScaledVector(face, 0.25).normalize();
      addBud(B, accent, tip, face, center, scale, Math.max(0.08, spread), ps);
      heads.push({ p: center.clone().addScaledVector(tip, 0.55 * scale), r: 1.0 * scale });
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
    stemR: 0.26,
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
    note: '切花蝴蝶兰：一根顺滑弯弧花梗，尖端花苞、接着半开，下方盛开逐朵变大。花挂在弧下，花脸朝前。三萼片与两片圆侧瓣同色，唇瓣异色、立体，带侧裂片、卷须和黄色喉部。1 unit = 1 cm。具体品种待确认。',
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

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
    len: 4.7, wid: 2.05, nu: seg(7, ps), nv: seg(14, ps), thick: 0.045,
    profile: sepalProfile, cup: 0.16, reflex: 0.08, arch: 0.04, groove: 0.04, colorFn: petalColor,
  });
}
function petalGeo(ps) {
  return blade({
    len: 4.25, wid: 5.15, nu: seg(12, ps), nv: seg(16, ps), thick: 0.05,
    profile: petalProfile, cup: 0.1, reflex: 0.16, arch: 0.03, wave: 0.02, groove: 0.03, colorFn: petalColor,
  });
}
function latSepalGeo(ps) {
  return blade({
    len: 4.35, wid: 2.15, nu: seg(7, ps), nv: seg(13, ps), thick: 0.045,
    profile: sepalProfile, cup: 0.14, reflex: 0.1, arch: 0.02, groove: 0.04, colorFn: petalColor,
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
    const half = 0.08
      + 0.32 * smooth(0.04, 0.38, v)
      + 0.2 * smooth(0.32, 0.62, v)
      - 0.1 * smooth(0.5, 0.72, v)
      + 0.12 * smooth(0.68, 0.92, v);
    const notch = Math.exp(-s * s * 22) * smooth(0.58, 0.96, v);
    const y = -0.18 - v * 1.35 + notch * 0.28;
    const x = s * half;
    let z = 0.48 + v * 0.62;
    z += e * e * 0.16 * (1 - v * 0.2);
    z -= (1 - e * e) * 0.06 * Math.sin(Math.PI * v);
    z += notch * 0.05;
    o.set(x, y, z);
  }, seg(12, ps), seg(14, ps), { thickness: 0.06, color: lipColor });
}

/** 唇瓣两侧直立的小侧裂片。 */
function lipLobeGeo(sign, ps) {
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = 0.22 * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.65);
    const curl = v * v;
    const x = sign * (0.16 + v * 0.16 + curl * 0.16) + s * w;
    const y = 0.04 + v * 0.62 - curl * 0.16;
    const z = 0.4 + v * 0.28 + Math.abs(s) * 0.04;
    o.set(x, y, z);
  }, seg(5, ps), seg(7, ps), { thickness: 0.04, color: lipColor });
}


/** 中裂片先端的一对卷须，细、有厚度，颜色跟唇瓣。 */
function tendrilGeo(sign, ps) {
  const curve = new THREE.CatmullRomCurve3([
    V3(sign * 0.16, -1.38, 0.82),
    V3(sign * 0.42, -1.68, 0.9),
    V3(sign * 0.7, -1.88, 0.7),
    V3(sign * 0.55, -2.12, 0.52),
    V3(sign * 0.22, -2.02, 0.66),
  ]);
  const c = [0.5, 0.13, 0.34];
  return taperTube(curve, (t) => 0.045 - t * 0.022, seg(8, ps), 5, { color: () => c });
}

function callusGeo(ps) {
  const spots = [[-0.35, 0.28], [0.3, 0.36], [0.0, 0.55], [-0.22, 0.7], [0.28, 0.68]];
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = 0.22 * (1 - v * 0.25);
    const ridge = Math.sin(s * Math.PI * 2) * 0.035 * (1 - v);
    o.set(s * w, -0.12 - v * 0.42, 0.62 + v * 0.22 + ridge + (1 - s * s) * 0.05);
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
  const open = 0.55 + 0.45 * spread;
  add(dorsalGeo(ps), organMatrix(0, -0.2 * open, V3(0, 0.12, -0.06)));
  add(petalGeo(ps), organMatrix(0.92 * open, 0.06 * open, V3(0.04, 0.02, 0.08)));
  add(petalGeo(ps), organMatrix(-0.92 * open, 0.06 * open, V3(-0.04, 0.02, 0.08)));
  add(latSepalGeo(ps), organMatrix(2.35 * open, -0.04 * open, V3(0.02, -0.06, -0.02)));
  add(latSepalGeo(ps), organMatrix(-2.35 * open, -0.04 * open, V3(-0.02, -0.06, -0.02)));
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
 * 花序轴。按 L=42 设计再等比缩放。
 * 先沿 Y 直立，再向 +X（一侧）并略向 -Z（离开观众）弯成弧，末端下垂。
 * 正面能看见整段侧弯；茎在花的后方。
 */
function spikeCurve(L, yaw) {
  const k = L / 42;
  const raw = [
    [0, 0, 0],
    [0.04, 6.4, -0.05],
    [0.1, 12.4, -0.25],
    [0.35, 18.0, -0.7],
    [1.5, 22.8, -1.8],
    [4.4, 26.2, -3.6],
    [8.6, 27.8, -5.8],
    [13.2, 27.2, -7.8],
    [17.4, 24.6, -9.4],
    [20.8, 20.8, -10.6],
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
  const yaw = (random() - 0.5) * 0.08;
  const curve = spikeCurve(L, yaw);
  const openN = Math.max(3, Math.min(6, Math.round(L / 8.5)));
  const budN = L >= 34 ? 3 : 2;
  const nodes = [];
  for (let i = 0; i < openN; i++) {
    const u = openN === 1 ? 0 : i / (openN - 1);
    nodes.push({ t: 0.34 + u * 0.42, kind: 'open', u });
  }
  for (let j = 0; j < budN; j++) {
    const u = budN === 1 ? 1 : j / (budN - 1);
    nodes.push({ t: 0.82 + u * 0.15, kind: 'bud', u, j });
  }
  const radius = (t) => {
    let r = 0.26 - 0.12 * t;
    for (const n of nodes) {
      const d = (t - n.t) * 28;
      r += Math.exp(-d * d) * 0.02;
    }
    return r;
  };
  B.add(taperTube(curve, radius, Math.max(48, Math.round(80 * ps)), Math.max(6, Math.round(8 * ps)), {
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
    const jitter = (random() - 0.5) * 0.1;
    // 花脸朝观众（+Z）。短花梗向下、略向镜头，把花挂在弧的下侧，茎留在后面。
    const face = new THREE.Vector3(side * 0.05 + jitter, -0.03, 1).normalize();
    const hang = n.kind === 'bud' ? 0.55 : 1.25;
    const reach = n.kind === 'bud' ? 0.85 : 1.4;
    const center = p.clone().add(new THREE.Vector3(side * 0.4, -hang, reach));
    const ovary = center.clone().addScaledVector(face, -0.28);
    const mid = p.clone().lerp(ovary, 0.55).add(new THREE.Vector3(0, -0.12, 0.05));
    B.add(taperTube(new THREE.CatmullRomCurve3([p, mid, ovary]), (tt) => 0.065 - tt * 0.02, 6, 5), stemMat);
    if (showBract(i, ls)) {
      const bdir = tangent.clone().add(new THREE.Vector3(-side * 0.2, 0.2, -0.15)).normalize();
      B.add(bract, bractMat, frameMatrix(bdir, face, p.clone().addScaledVector(tangent, -0.08)));
      bracts++;
    }
    if (n.kind === 'open') {
      const spread = i === openN - 1 ? 0.62 : 1 - i * 0.03;
      const scale = 1.02 - (openN === 1 ? 0 : (i / (openN - 1)) * 0.34);
      const roll = (random() - 0.5) * 0.1;
      addBloom(B, accent, up, face, center, scale, spread, ps, roll);
      heads.push({ p: center.clone().addScaledVector(up, 0.2 * scale), r: 4.15 * scale });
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
    note: '切花蝴蝶兰：一根花茎直立后向一侧弯成弧，花以短花梗挂在弧下，花脸朝前。三萼片加两片圆侧瓣同色，唇瓣较小且异色，带侧裂片、卷须和黄色喉部。花径约 8–10 cm，1 unit = 1 cm。具体品种待确认。',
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

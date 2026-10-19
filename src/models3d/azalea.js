// 杜鹃枝：木质分枝，枝端簇生漏斗状五裂花和小叶。花冠合生，不是五片分开的平板。
// 单位厘米。换色改花冠；枝、叶、花药保持本色。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, smooth, V3 } from '../geom.js';
import { modelDetail } from '../model-detail.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));
const matCache = new Map();
const cachedMat = (k, f) => matCache.get(k) || (matCache.set(k, f()), matCache.get(k));

function detailOf(q) {
  if (q && typeof q === 'object' && Number.isFinite(q.petalScale)) return q;
  const n = Number(q);
  return modelDetail(Number.isFinite(n) ? n : 1);
}
function colorOf(accent, fallback) {
  if (accent && typeof accent === 'object' && accent.color) return accent.color;
  if (typeof accent === 'string' && accent) return accent;
  return fallback;
}
const segs = (n, ps) => Math.max(3, Math.round(n * ps));

function woodMaterial() {
  return cachedMat('wood', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x6a5140, roughness: 0.9, vertexColors: true });
    m.userData.role = 'stem';
    m.userData.shared = true;
    return m;
  });
}
function leafMaterial() {
  return cachedMat('leaf', () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0x3c5a2e,
      roughness: 0.42,
      vertexColors: true,
      sheen: 0.25,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0xd5e2cc),
    });
    applyOrganMaps(m, 'leaf', 0.55);
    m.userData.role = 'leaf';
    m.userData.shared = true;
    return m;
  });
}
function petalMaterial(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.42,
    sheen: 0.35,
    sheenRoughness: 0.4,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.4),
    emissive: c.clone(),
    emissiveIntensity: 0.03,
  });
  applyOrganMaps(m, 'petal', 0.22);
  addBacklight(m, 0.26);
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}

function paint(geo, rgb) {
  const g = geo.clone();
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** 上方一片（局部 +Z）相对其余裂片的权重，0–1。斑点画在这一片上。 */
function bannerWeight(th) {
  const d = Math.atan2(Math.sin(th - Math.PI / 2), Math.cos(th - Math.PI / 2));
  return Math.exp(-(d * d) / (0.62 * 0.62));
}

/**
 * 漏斗花冠：基部合生成筒，上方张开成五枚宽圆裂片。
 * 裂片先端圆，窦只轻轻凹入，不是尖星。open=1 盛开，较小是花苞。
 */
function corollaGeo(ps, open) {
  const nu = Math.max(20, segs(32, ps));
  const nv = Math.max(12, segs(18, ps));
  const key = `corolla-funnel-${nu}x${nv}-${open.toFixed(2)}`;
  return cachedGeo(key, () => paramSurface((u, v, o) => {
    const th = u * Math.PI * 2;
    const period = (Math.PI * 2) / 5;
    let ang = ((th % period) + period) % period;
    if (ang > period * 0.5) ang = period - ang;
    const across = ang / (period * 0.5);
    // 裂片中部宽、先端圆，靠近窦才收
    const round = Math.pow(Math.cos(across * Math.PI * 0.5), 0.55);
    const banner = bannerWeight(th);
    const flare = smooth(0.42, 0.68, v) * (0.2 + 0.8 * open);
    const tubeR = 0.34 + 0.28 * smooth(0.05, 0.48, v);
    // 筒口已经有宽度，裂片在此之上只再探出一截圆头，窦不会收成尖角
    const limbR = (0.95 + 1.15 * open) * (1 + 0.1 * banner)
      + (0.28 + 0.72 * open) * round * (1 + 0.08 * banner);
    let rad = tubeR * (1 - flare) + limbR * flare;
    rad = Math.max(rad, 0.28);
    const tubeH = 1.65;
    const limbH = 0.55 + 0.45 * open;
    let y = 0.05 + v * (tubeH * (1 - flare * 0.25) + limbH * flare);
    const lip = smooth(0.82, 1, v) * flare * (0.25 + 0.75 * round);
    y -= lip * 0.18;
    y -= flare * across * across * 0.06;
    o.set(Math.cos(th) * rad, y, Math.sin(th) * rad);
  }, nu, nv, {
    thickness: 0.045,
    color: (u, v, back) => {
      const th = u * Math.PI * 2;
      const banner = bannerWeight(th);
      const throat = (1 - smooth(0.22, 0.58, v)) * smooth(0.08, 0.2, v);
      const grain = Math.pow(0.5 + 0.5 * Math.sin(th * 13 + v * 21), 5);
      const speck = banner * throat * grain;
      const wash = banner * smooth(0.28, 0.5, v) * (1 - smooth(0.78, 0.96, v));
      let k = 1 - speck * 0.72 - wash * 0.22;
      if (back) k *= 0.9;
      else k *= 0.96;
      return [k * (1 - speck * 0.02), k * (1 - speck * 0.45 - wash * 0.18), k * (1 - speck * 0.2 - wash * 0.08)];
    },
  }));
}

function leafGeo(ps) {
  const nu = segs(5, ps);
  const nv = segs(8, ps);
  return cachedGeo(`leaf-${nu}x${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = Math.pow(Math.sin(Math.PI * Math.pow(v, 1.15)), 0.7);
    const x = s * 0.85 * w;
    const y = v * 3.6;
    const z = 0.18 * Math.abs(x) - 0.22 * v * v;
    o.set(x, y, z);
  }, nu, nv, {
    thickness: 0.028,
    color: (u, v, back) => {
      const k = 0.86 + 0.14 * smooth(0.2, 0.8, v);
      return back ? [0.7 * k, 0.82 * k, 0.62 * k] : [0.55 * k, 0.72 * k, 0.4 * k];
    },
  }));
}

function filamentGeo() {
  return cachedGeo('filament', () => {
    const g = new THREE.CylinderGeometry(0.02, 0.028, 1, 5, 1);
    g.translate(0, 0.5, 0);
    return paint(g, [0.96, 0.9, 0.88]);
  });
}
function antherGeo() {
  return cachedGeo('anther', () => {
    const g = new THREE.SphereGeometry(0.07, 6, 4);
    g.scale(1, 1.35, 0.7);
    return paint(g, [0.42, 0.26, 0.14]);
  });
}

/** 让局部 +Z（带斑的上方裂片）朝向世界上方。 */
function rollUp(face) {
  const f = face.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), f);
  const zAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0);
  const upP = up.clone().addScaledVector(f, -up.dot(f));
  const zP = zAxis.clone().addScaledVector(f, -zAxis.dot(f));
  if (upP.lengthSq() < 1e-8 || zP.lengthSq() < 1e-8) return 0;
  upP.normalize();
  zP.normalize();
  return Math.atan2(zP.clone().cross(upP).dot(f), zP.dot(upP));
}

function placeFlower(B, pm, pos, face, scale, open, detail, random) {
  const roll = rollUp(face) + (random() - 0.5) * 0.2;
  const M = matAlong(pos, face, roll, scale);
  const add = (g, local) => B.add(g, pm, local ? M.clone().multiply(local) : M.clone());
  add(corollaGeo(detail.petalScale, open), null);
  if (open > 0.55) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.35;
      const origin = V3(Math.cos(a) * 0.14, 0.85, Math.sin(a) * 0.14);
      const dir = V3(Math.cos(a) * 0.32, 1, Math.sin(a) * 0.32).normalize();
      const len = 2.55 + random() * 0.5;
      add(filamentGeo(), matAlong(origin, dir, 0, V3(1, len, 1)));
      add(antherGeo(), matAlong(origin.clone().addScaledVector(dir, len), dir, random(), 1));
    }
  }
}

function placeLeaves(B, lm, leaf, pos, face, detail, random) {
  const origin = pos.clone().addScaledVector(face, -1.1).add(V3(0, -0.45, 0));
  const nLeaf = Math.max(4, Math.round((detail.tier === 'low' ? 5 : 7) * detail.leafScale));
  for (let i = 0; i < nLeaf; i++) {
    const a = (i / nLeaf) * Math.PI * 2 + random() * 0.2;
    const dir = V3(Math.cos(a) * 0.85, -0.15 + (random() - 0.5) * 0.25, Math.sin(a) * 0.85)
      .addScaledVector(face, -0.25)
      .normalize();
    B.add(leaf, lm, matAlong(origin, dir, random() * 0.5, 0.9 + random() * 0.35));
  }
}

/**
 * @param {number} L
 * @param {() => number} random
 * @param {string|{color?: string}} accent
 * @param {number|object} [q]
 */
export function buildAzalea(L, random, accent, q = 1) {
  const detail = detailOf(q);
  const tier = detail.tier;
  const color = colorOf(accent, '#e03d86');
  const B = new Builder();
  const sm = woodMaterial();
  const lm = leafMaterial();
  const pm = petalMaterial(color);
  const leaf = leafGeo(detail.petalScale);
  const tips = [];
  const depth0 = tier === 'low' ? 1 : 2;
  const flowersPer = tier === 'high' ? 3 : tier === 'medium' ? 2 : 1;
  let placed = 0;

  function grow(start, dir, len, rad, depth) {
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone();
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      d = d.clone().add(V3((random() - 0.5) * 0.42, 0.04, (random() - 0.5) * 0.42)).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    B.add(taperTube(curve, (t) => Math.max(0.06, rad * (1 - 0.55 * t)), tier === 'low' ? 8 : 12, 6, {
      color: (t) => {
        const k = 0.72 + 0.28 * Math.sin(t * 17);
        return [0.85 + 0.1 * k, 0.78 + 0.08 * t, 0.7];
      },
    }), sm);
    if (depth <= 0) {
      tips.push({ p, d: curve.getTangentAt(1) });
      return;
    }
    const kids = 2 + (random() < 0.45 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const t = Math.min(0.94, 0.48 + random() * 0.4);
      const a = random() * Math.PI * 2;
      const nd = curve.getTangentAt(t).add(V3(Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85)).normalize();
      grow(curve.getPointAt(t), nd, len * (0.42 + random() * 0.16), rad * 0.62, depth - 1);
    }
  }

  grow(V3(0, -0.4, 0), V3(0, 1, 0), Math.max(16, L * 0.58), 0.4, depth0);
  const hc = V3();
  for (const tip of tips) {
    const base = tip.p;
    const axis = tip.d.clone().add(V3(0, 0.35, 0)).normalize();
    for (let f = 0; f < flowersPer; f++) {
      const a = (f / Math.max(1, flowersPer)) * Math.PI * 2 + random();
      const face = axis.clone().add(V3(Math.cos(a) * 0.55, 0.15, Math.sin(a) * 0.55)).normalize();
      const pos = base.clone().addScaledVector(face, 0.35 + f * 0.15);
      placeFlower(B, pm, pos, face, 0.92 + random() * 0.2, 1, detail, random);
      hc.add(pos);
      placed++;
    }
    placeLeaves(B, lm, leaf, base, axis, detail, random);
    if (tier !== 'low') {
      const budFace = axis.clone().add(V3((random() - 0.5) * 0.3, 0.4, (random() - 0.5) * 0.3)).normalize();
      const budPos = base.clone().addScaledVector(budFace, 0.2);
      placeFlower(B, pm, budPos, budFace, 0.62, 0.28, detail, random);
      hc.add(budPos);
      placed++;
    }
  }
  return {
    B,
    head: placed ? hc.multiplyScalar(1 / placed) : V3(0, L * 0.7, 0),
    headR: Math.max(5.5, L * 0.16),
    stemR: 0.4,
    stemMat: sm,
    accent: [pm],
    smallMats: [lm],
  };
}

export const AZALEA = {
  azalea: {
    name: '杜鹃枝',
    tag: '精细建模',
    en: 'Azalea branch',
    cat: 'filler',
    defLen: 40,
    colors: ['#e03d86', '#f28bb3', '#f6f0ec', '#e2553a'],
    colorNames: ['玫红', '粉色', '白色', '珊瑚'],
    build: buildAzalea,
  },
};

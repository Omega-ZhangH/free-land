// 杜鹃枝：木质分枝，枝端簇生漏斗状五裂花和小叶。花冠合生，不是五片分开的平板。
// 单位厘米。换色改花冠；枝、叶、花药保持本色。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, smooth, V3 } from '../geom.js';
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

/**
 * 合生花冠：下半是窄筒，上半张开成五枚圆裂片，裂片间有深窦。
 * open=1 盛开，open 较小是花苞。
 */
function corollaGeo(ps, open) {
  const nu = Math.max(15, segs(25, ps));
  const nv = Math.max(8, segs(14, ps));
  const key = `corolla-${nu}x${nv}-${open}`;
  return cachedGeo(key, () => paramSurface((u, v, o) => {
    const th = u * Math.PI * 2;
    const lobe = Math.cos(th * 5);
    const lobe01 = lobe * 0.5 + 0.5;
    // 短筒 + 提前张开，正面是五裂的盘，不是长钟
    const flare = smooth(0.18, 0.48, v) * open;
    const tube = 1 - flare;
    const tubeR = 0.15 + 0.1 * smooth(0, 0.22, v);
    const limbR = 0.18 + (0.45 + 1.85 * Math.pow(lobe01, 0.72)) * (0.15 + 0.85 * open);
    let rad = tubeR * tube + limbR * flare;
    const sinus = flare * (1 - lobe01);
    rad *= 1 - sinus * 0.72;
    rad = Math.max(rad, 0.11);
    let y = 0.15 + v * (0.7 * tube + 0.28 * flare);
    const tip = smooth(0.72, 1, v) * flare * (0.3 + 0.7 * lobe01);
    y -= tip * 0.16;
    rad += tip * 0.1;
    const cup = flare * (0.5 - lobe01) * 0.08 * open;
    o.set(Math.cos(th) * rad, y + cup, Math.sin(th) * rad);
  }, nu, nv, {
    thickness: 0.04,
    color: (u, v, back) => {
      const th = u * Math.PI * 2;
      const throat = 1 - smooth(0.04, 0.42, v);
      const upper = smooth(-0.2, 0.85, Math.sin(th + 0.6));
      const speck = throat * smooth(0.1, 0.22, v) * (1 - smooth(0.34, 0.5, v))
        * upper * Math.pow(0.5 + 0.5 * Math.sin(th * 11 + v * 16), 14);
      let k = 1 - throat * 0.1 - speck * 0.5;
      if (back) k *= 0.84;
      return [k, k * (1 - speck * 0.25 - throat * 0.03), k * (1 - throat * 0.05)];
    },
  }));
}

function leafGeo(ps) {
  const nu = segs(5, ps);
  const nv = segs(8, ps);
  return cachedGeo(`leaf-${nu}x${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = Math.pow(Math.sin(Math.PI * Math.pow(v, 1.15)), 0.7);
    const x = s * 0.55 * w;
    const y = v * 2.15;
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

function placeFlower(B, pm, pos, face, roll, scale, open, detail, random) {
  const M = matAlong(pos, face, roll, scale);
  const add = (g, mat, local) => B.add(g, mat, local ? M.clone().multiply(local) : M.clone());
  add(corollaGeo(detail.petalScale, open), pm, null);
  if (open > 0.6) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      const origin = V3(Math.cos(a) * 0.1, 0.42, Math.sin(a) * 0.1);
      const dir = V3(Math.cos(a) * 0.22, 1, Math.sin(a) * 0.22).normalize();
      const len = 1.85 + random() * 0.3;
      add(filamentGeo(), pm, matAlong(origin, dir, 0, V3(1, len, 1)));
      add(antherGeo(), pm, matAlong(origin.clone().addScaledVector(dir, len), dir, random(), 1));
    }
  }
}

function placeLeaves(B, lm, leaf, pos, face, detail, random) {
  const M = matAlong(pos, face, random() * 0.2, 1);
  const nLeaf = Math.max(3, Math.round((detail.tier === 'low' ? 4 : 6) * detail.leafScale));
  for (let i = 0; i < nLeaf; i++) {
    B.add(leaf, lm, M.clone().multiply(matYawPitch(
      V3((random() - 0.5) * 0.3, -0.2, (random() - 0.5) * 0.3),
      (i / nLeaf) * Math.PI * 2 + random() * 0.3,
      1.0 + random() * 0.4,
      (random() - 0.5) * 0.25,
      0.8 + random() * 0.4,
    )));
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
      placeFlower(B, pm, pos, face, random() * 0.4, 0.92 + random() * 0.2, 1, detail, random);
      hc.add(pos);
      placed++;
    }
    placeLeaves(B, lm, leaf, base, axis, detail, random);
    if (tier !== 'low') {
      const budFace = axis.clone().add(V3((random() - 0.5) * 0.3, 0.4, (random() - 0.5) * 0.3)).normalize();
      const budPos = base.clone().addScaledVector(budFace, 0.2);
      placeFlower(B, pm, budPos, budFace, random(), 0.62, 0.28, detail, random);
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

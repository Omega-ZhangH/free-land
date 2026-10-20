// 满天星：细茎多级分枝，枝端疏散着生重瓣小白花。小花用实例化网格，面数随画质档下降。
// 单位厘米。整体保持透空，能看见枝条，而不是一团实心白雾。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, matYawPitch, V3 } from '../geom.js';
import { modelDetail } from '../model-detail.js';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';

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

function stemMaterial() {
  return cachedMat('stem', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x7a8b62, roughness: 0.62, vertexColors: true });
    m.userData.role = 'stem';
    m.userData.shared = true;
    return m;
  });
}
function leafMaterial() {
  return cachedMat('leaf', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x5d7344, roughness: 0.6, vertexColors: true });
    applyOrganMaps(m, 'leaf', 0.35);
    m.userData.role = 'leaf';
    m.userData.shared = true;
    return m;
  });
}
function eyeMaterial() {
  return cachedMat('eye', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xc5d6a4, roughness: 0.7 });
    m.userData.role = 'disc';
    m.userData.shared = true;
    return m;
  });
}
function petalMaterial(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.72,
    sheen: 0.22,
    sheenRoughness: 0.65,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.6),
    emissive: c.clone(),
    emissiveIntensity: 0.04,
  });
  applyOrganMaps(m, 'petal', 0.2);
  addBacklight(m, 0.22);
  addPaleMix(m);
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}

function miniPetal(nu, nv, len, wid) {
  return paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const e = Math.abs(s);
    const body = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(v, 0.999), 0.92)), 0.55);
    const q = Math.max(0, (v - 0.62) / 0.38);
    const round = Math.sqrt(Math.max(0, 1 - q * q));
    const w = body * (v < 0.62 ? 1 : 0.45 + 0.55 * round);
    const x = s * wid * 0.5 * Math.max(0.05, w);
    const y = v * len;
    const z = -0.55 * e * e * wid - 0.06 * v * v * len;
    o.set(x, y, z);
  }, nu, nv, {
    thickness: 0.018,
    color: (u, v, back) => {
      const k = back ? 0.9 : 1;
      return [k, k, k];
    },
  });
}

/** 一朵重瓣小球：外轮展开、内轮包心。几何只建一次，整枝实例化。 */
function floretGeometry(tier, ps) {
  const outerN = 5;
  const innerN = tier === 'low' ? 2 : 4;
  const nu = 2;
  const nv = tier === 'low' ? 2 : 3;
  const key = `floret-${outerN}-${innerN}-${nu}-${nv}`;
  return cachedGeo(key, () => {
    const B = new Builder();
    const dummy = new THREE.MeshBasicMaterial();
    const outer = miniPetal(nu, nv, 0.4, 0.3);
    const inner = miniPetal(nu, Math.max(2, nv - 1), 0.26, 0.2);
    for (let i = 0; i < outerN; i++) {
      const yaw = (i / outerN) * Math.PI * 2;
      B.add(outer, dummy, matYawPitch(V3(-Math.sin(yaw) * 0.04, 0.02, -Math.cos(yaw) * 0.04), yaw, 1.08, 0));
    }
    for (let i = 0; i < innerN; i++) {
      const yaw = (i / innerN) * Math.PI * 2 + 0.4;
      B.add(inner, dummy, matYawPitch(V3(-Math.sin(yaw) * 0.02, 0.04, -Math.cos(yaw) * 0.02), yaw, 0.48, 0));
    }
    const mesh = B.build().children[0];
    return mesh.geometry;
  });
}

function eyeGeometry() {
  return cachedGeo('eye', () => new THREE.SphereGeometry(0.045, 6, 4));
}

function leafGeo(ps) {
  const nu = Math.max(2, Math.round(3 * ps));
  const nv = Math.max(3, Math.round(5 * ps));
  return cachedGeo(`leaf-${nu}x${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = Math.pow(Math.sin(Math.PI * v), 0.8);
    o.set(s * 0.18 * w, v * 1.15, 0.04 * Math.abs(s) * w - 0.08 * v * v);
  }, nu, nv, { thickness: 0.015, color: () => [0.8, 0.92, 0.72] }));
}

function instanced(geo, mat, matrices, colors) {
  const m = new THREE.InstancedMesh(geo, mat, matrices.length);
  const c = new THREE.Color();
  matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
  if (colors) {
    colors.forEach((hex, i) => m.setColorAt(i, c.set(hex)));
  }
  m.castShadow = true;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}

/**
 * @param {number} L
 * @param {() => number} random
 * @param {string|{color?: string}} accent
 * @param {number|object} [q]
 */
export function buildGypsophila(L, random, accent, q = 1) {
  const detail = detailOf(q);
  const tier = detail.tier;
  const color = colorOf(accent, '#ffffff');
  const B = new Builder();
  const sm = stemMaterial();
  const lm = leafMaterial();
  const pm = petalMaterial(color);
  const eyeM = eyeMaterial();
  const matrices = [];
  const shades = [];
  const eyes = [];
  const hc = V3();
  const perTip = tier === 'high' ? 5 : tier === 'medium' ? 3 : 2;
  const depth0 = tier === 'low' ? 2 : 3;

  function grow(start, dir, len, rad, depth) {
    const wob = V3((random() - 0.5) * len * 0.18, (random() - 0.5) * len * 0.04, (random() - 0.5) * len * 0.18);
    const mid = start.clone().addScaledVector(dir, len * 0.48).addScaledVector(wob, 0.45);
    const end = start.clone().addScaledVector(dir, len).addScaledVector(wob, 0.85);
    if (end.distanceTo(start) < 0.7) end.copy(start).addScaledVector(dir, Math.max(len, 0.8));
    const curve = new THREE.CatmullRomCurve3([start.clone(), mid, end]);
    const tubular = depth >= 2 ? 7 : 4;
    const radial = depth >= 2 ? 5 : 4;
    B.add(taperTube(curve, (t) => Math.max(0.02, rad * (1 - 0.45 * t)), tubular, radial, {
      color: (t) => [0.78 + 0.16 * t, 0.9 + 0.08 * t, 0.74 + 0.12 * t],
    }), sm);
    if (depth <= 0) {
      const tangent = curve.getTangentAt(1);
      for (let k = 0; k < perTip; k++) {
        const a = random() * Math.PI * 2;
        const spread = 0.2 + random() * 1.15;
        const fp = end.clone()
          .addScaledVector(tangent, (k - (perTip - 1) / 2) * 0.62)
          .add(V3(Math.cos(a) * spread, (random() - 0.35) * 0.4, Math.sin(a) * spread));
        const face = tangent.clone().add(V3((random() - 0.5) * 0.9, 0.45 + random() * 0.55, (random() - 0.5) * 0.9)).normalize();
        const bud = random() < 0.16;
        const s = (bud ? 0.42 : 0.78) + random() * (bud ? 0.12 : 0.38);
        matrices.push(matAlong(fp, face, random() * Math.PI * 2, s));
        const dim = 0.9 + random() * 0.1;
        shades.push(new THREE.Color(dim, dim, dim));
        eyes.push(matAlong(fp, face, 0, s));
        hc.add(fp);
      }
      return;
    }
    if (depth === 1 && tier !== 'low') {
      const tangent = curve.getTangentAt(0.7);
      const midP = curve.getPointAt(0.7);
      for (let k = 0; k < 2; k++) {
        const a = random() * Math.PI * 2;
        const fp = midP.clone().add(V3(Math.cos(a) * 0.7, (random() - 0.2) * 0.3, Math.sin(a) * 0.7));
        const face = tangent.clone().add(V3((random() - 0.5), 0.4, (random() - 0.5))).normalize();
        const s = 0.7 + random() * 0.35;
        matrices.push(matAlong(fp, face, random() * Math.PI * 2, s));
        const dim = 0.9 + random() * 0.1;
        shades.push(new THREE.Color(dim, dim, dim));
        eyes.push(matAlong(fp, face, 0, s));
        hc.add(fp);
      }
    }
    const kids = depth >= 3 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const t = Math.min(0.96, 0.58 + random() * 0.36);
      const a = random() * Math.PI * 2;
      const nd = curve.getTangentAt(t).add(V3(Math.cos(a) * 1.05, 0.12 + random() * 0.4, Math.sin(a) * 1.05)).normalize();
      grow(curve.getPointAt(t), nd, len * (0.46 + random() * 0.16), rad * 0.6, depth - 1);
    }
  }

  const mainL = Math.max(12, L * 0.46);
  const main = naturalCurve(mainL, random, { bend: 0.04, wobble: 0.01 });
  B.add(taperTube(main, (t) => 0.16 - 0.05 * t, tier === 'low' ? 14 : 22, 6, {
    color: (t) => [0.7 + 0.22 * t, 0.82 + 0.14 * t, 0.62 + 0.16 * t],
  }), sm);
  const nLeaf = Math.max(2, Math.round((tier === 'low' ? 4 : 8) * detail.leafScale));
  const leaf = leafGeo(detail.petalScale);
  for (let i = 0; i < nLeaf; i++) {
    const t = 0.08 + (i / nLeaf) * 0.42;
    const p = main.getPointAt(Math.min(0.95, t));
    const yaw = i * 1.7 + random();
    for (const sgn of [0, Math.PI]) {
      B.add(leaf, lm, matYawPitch(p, yaw + sgn, 1.15 + random() * 0.3, 0, 0.85 + random() * 0.3));
    }
  }
  const primaries = tier === 'low' ? 3 : 4;
  for (let i = 0; i < primaries; i++) {
    const t = Math.min(0.97, 0.52 + (i / Math.max(1, primaries - 1)) * 0.4);
    const a = i * 2.399963 + random() * 0.35;
    const dir = main.getTangentAt(t).add(V3(Math.cos(a) * 0.9, 0.2, Math.sin(a) * 0.9)).normalize();
    grow(main.getPointAt(t), dir, L * (0.2 + random() * 0.05), 0.075, depth0);
  }
  const geo = floretGeometry(tier, detail.petalScale);
  if (matrices.length) {
    const flowers = instanced(geo, pm, matrices, shades);
    const centers = instanced(eyeGeometry(), eyeM, eyes);
    if (!detail.castShadowSmall) centers.castShadow = false;
    B.addObject(flowers);
    B.addObject(centers);
  }
  const n = Math.max(1, matrices.length);
  return {
    B,
    head: hc.multiplyScalar(1 / n),
    headR: Math.max(6, L * 0.2),
    stemR: 0.16,
    stemMat: sm,
    accent: [pm],
    smallMats: [lm, eyeM],
  };
}

export const GYPSOPHILA = {
  gypsophila: {
    name: '满天星',
    tag: '精细建模',
    en: "Baby's breath",
    cat: 'filler',
    defLen: 34,
    colors: ['#ffffff', '#f6d6e0', '#d9c8f0', '#e6d9b8'],
    colorNames: ['白色', '粉色', '淡紫', '米色'],
    build: buildGypsophila,
  },
};

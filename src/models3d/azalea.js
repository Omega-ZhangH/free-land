// 杜鹃枝：木质分枝，枝端簇生漏斗状五裂花和小叶。花冠合生，不是五片分开的平板。
// 单位厘米。换色改花冠；枝、叶、花药保持本色。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
  return Math.exp(-(d * d) / (0.5 * 0.5));
}

/** 五裂片半径：裂片宽圆，窦只浅浅凹进去。返回 0–1，1 在裂片中线。 */
function lobeShape(th) {
  const period = (Math.PI * 2) / 5;
  let ang = ((th % period) + period) % period;
  if (ang > period * 0.5) ang = period - ang;
  const across = ang / (period * 0.5);
  return Math.pow(Math.cos(Math.min(1, across) * Math.PI * 0.5), 0.48);
}

/** 上方裂片喉部到中部的几块深色斑，不是细碎噪点。 */
function spotMask(th, v) {
  const d = Math.atan2(Math.sin(th - Math.PI / 2), Math.cos(th - Math.PI / 2));
  const banner = bannerWeight(th);
  const blobs = [
    [0.0, 0.64, 0.2, 0.1],
    [-0.26, 0.76, 0.15, 0.07],
    [0.24, 0.74, 0.14, 0.065],
    [-0.06, 0.5, 0.12, 0.055],
    [0.1, 0.86, 0.11, 0.05],
  ];
  let s = 0;
  for (const [td, vd, ts, vs] of blobs) {
    const a = (d - td) / ts;
    const b = (v - vd) / vs;
    s = Math.max(s, Math.exp(-(a * a + b * b)));
  }
  return s * banner;
}

/**
 * 合生曲面：u 方向首尾焊在一起，厚度只包住花喉底和裂片边缘。
 * 普通 paramSurface 会沿接缝再挤一条荷叶边，远看就像多了一层花瓣。
 */
function closedFunnel(fn, nu, nv, { thickness = 0.028, color = null } = {}) {
  const cols = nu;
  const rows = nv + 1;
  const N = cols * rows;
  const pos = new Float32Array(N * 3);
  const uv = new Float32Array(N * 2);
  const col = new Float32Array(N * 3);
  const tmp = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const u = i / nu;
      const v = j / nv;
      fn(u, v, tmp);
      pos[k * 3] = tmp.x;
      pos[k * 3 + 1] = tmp.y;
      pos[k * 3 + 2] = tmp.z;
      uv[k * 2] = u;
      uv[k * 2 + 1] = v;
      const c = color ? color(u, v, false) : [1, 1, 1];
      col[k * 3] = c[0];
      col[k * 3 + 1] = c[1];
      col[k * 3 + 2] = c[2];
    }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i;
      const b = j * cols + ((i + 1) % cols);
      const c = a + cols;
      const d = (j + 1) * cols + ((i + 1) % cols);
      idx.push(a, b, d, a, d, c);
    }
  }
  const front = new THREE.BufferGeometry();
  front.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  front.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  front.setAttribute('color', new THREE.BufferAttribute(col, 3));
  front.setIndex(idx);
  front.computeVertexNormals();
  const nrm = front.attributes.normal.array;
  const bpos = new Float32Array(N * 3);
  const bcol = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    bpos[k * 3] = pos[k * 3] - nrm[k * 3] * thickness;
    bpos[k * 3 + 1] = pos[k * 3 + 1] - nrm[k * 3 + 1] * thickness;
    bpos[k * 3 + 2] = pos[k * 3 + 2] - nrm[k * 3 + 2] * thickness;
    const c = color ? color(uv[k * 2], uv[k * 2 + 1], true) : [1, 1, 1];
    bcol[k * 3] = c[0];
    bcol[k * 3 + 1] = c[1];
    bcol[k * 3 + 2] = c[2];
  }
  const back = new THREE.BufferGeometry();
  back.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  back.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2));
  back.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
  const bidx = [];
  for (let t = 0; t < idx.length; t += 3) bidx.push(idx[t], idx[t + 2], idx[t + 1]);
  back.setIndex(bidx);
  back.computeVertexNormals();
  const rims = [];
  for (const j of [0, nv]) {
    const spos = new Float32Array(cols * 2 * 3);
    const scol = new Float32Array(cols * 2 * 3);
    const suv = new Float32Array(cols * 2 * 2);
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      spos.set(pos.subarray(k * 3, k * 3 + 3), i * 6);
      spos.set(bpos.subarray(k * 3, k * 3 + 3), i * 6 + 3);
      scol.set(col.subarray(k * 3, k * 3 + 3), i * 6);
      scol.set(col.subarray(k * 3, k * 3 + 3), i * 6 + 3);
      suv.set(uv.subarray(k * 2, k * 2 + 2), i * 4);
      suv.set(uv.subarray(k * 2, k * 2 + 2), i * 4 + 2);
    }
    const sidx = [];
    for (let i = 0; i < cols; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = ((i + 1) % cols) * 2;
      const d = c + 1;
      if (j === nv) sidx.push(a, c, b, b, c, d);
      else sidx.push(a, b, c, b, d, c);
    }
    const side = new THREE.BufferGeometry();
    side.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    side.setAttribute('uv', new THREE.BufferAttribute(suv, 2));
    side.setAttribute('color', new THREE.BufferAttribute(scol, 3));
    side.setIndex(sidx);
    side.computeVertexNormals();
    rims.push(side);
  }
  return mergeGeometries([front, back, ...rims]);
}

/**
 * 单层漏斗：短筒，口部一次张开成五片宽裂片。
 * open=1 盛开，较小是还没张开的花苞。
 */
function corollaGeo(ps, open) {
  const nu = Math.max(24, segs(36, ps));
  const nv = Math.max(12, segs(18, ps));
  const key = `corolla-funnel-${nu}x${nv}-${open.toFixed(2)}`;
  return cachedGeo(key, () => closedFunnel((u, v, o) => {
    const th = u * Math.PI * 2;
    const lobe = lobeShape(th);
    const flare = smooth(0.4, 0.58, v) * (0.08 + 0.92 * open);
    const tubeR = 0.32 + 0.1 * smooth(0.05, 0.38, v);
    const limbR = (1.12 + 1.22 * lobe) * (0.2 + 0.8 * open);
    const rad = Math.max(0.22, tubeR * (1 - flare) + limbR * flare);
    let y = 0.05 + (1 - flare) * v * 2.15 + flare * 1.12;
    y -= smooth(0.84, 1, v) * flare * 0.14 * (0.25 + 0.75 * lobe);
    o.set(Math.cos(th) * rad, y, Math.sin(th) * rad);
  }, nu, nv, {
    thickness: 0.026,
    color: (u, v, back) => {
      const th = u * Math.PI * 2;
      const speck = spotMask(th, v);
      const throat = smooth(0.2, 0.42, v) * (1 - smooth(0.58, 0.78, v));
      let r = 1 - speck * 0.62;
      let g = 1 - speck * 0.88 - throat * 0.08;
      let b = 1 - speck * 0.35;
      if (back) { r *= 0.9; g *= 0.88; b *= 0.9; }
      return [r, g, b];
    },
  }));
}

/** 7 根向上弯的雄蕊，加一根更长、弯得更高的花柱。几何只建一次。 */
function reproductiveGeo() {
  return cachedGeo('repro-curve-v2', () => {
    const B = new Builder();
    const dummy = new THREE.MeshBasicMaterial();
    const addCurve = (pts, rad, rgb) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      B.add(taperTube(curve, (t) => rad * (1 - 0.35 * t), 6, 4, { color: () => rgb }), dummy);
    };
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.2;
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        pts.push([
          Math.cos(a) * (0.06 + t * 0.18),
          0.45 + t * 2.7,
          Math.sin(a) * 0.04 + 1.2 * t * t,
        ]);
      }
      addCurve(pts, 0.016, [0.98, 0.95, 0.9]);
      const end = pts[pts.length - 1];
      const an = new THREE.SphereGeometry(0.055, 6, 4);
      an.translate(end[0], end[1] + 0.02, end[2]);
      B.add(paint(an, [0.32, 0.16, 0.1]), dummy);
    }
    const style = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      style.push([0.015 * Math.sin(t * 2.4), 0.4 + t * 3.45, 0.02 + 1.65 * t * t]);
    }
    addCurve(style, 0.02, [0.95, 0.8, 0.76]);
    const tip = style[style.length - 1];
    const stigma = new THREE.SphereGeometry(0.085, 8, 6);
    stigma.translate(tip[0], tip[1] + 0.02, tip[2]);
    B.add(paint(stigma, [0.42, 0.55, 0.2]), dummy);
    return B.build().children[0].geometry;
  });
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

function throatCap() {
  return cachedGeo('throat-cap', () => {
    const g = new THREE.CircleGeometry(0.34, 18);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.08, 0);
    return paint(g, [0.42, 0.22, 0.32]);
  });
}

function placeFlower(B, pm, pos, face, scale, open, detail, random) {
  const roll = rollUp(face) + (random() - 0.5) * 0.08;
  const M = matAlong(pos, face, roll, scale);
  const add = (g, local) => B.add(g, pm, local ? M.clone().multiply(local) : M.clone());
  add(corollaGeo(detail.petalScale, open), null);
  add(throatCap(), null);
  if (open > 0.6) add(reproductiveGeo(), null);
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
  const flowersPer = tier === 'low' ? 2 : tier === 'medium' ? 2 : 3;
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
    const nFlower = flowersPer + (tier === 'high' && random() < 0.4 ? 1 : 0);
    let hero = null;
    let heroFace = null;
    // 花心间距约 7.5 cm，比花冠直径大出一圈，朝外开、彼此分开
    const ring = 3.75 / Math.sin(Math.PI / nFlower);
    for (let f = 0; f < nFlower; f++) {
      const a = (f / nFlower) * Math.PI * 2 + 0.5;
      const side = V3(Math.cos(a), 0, Math.sin(a));
      side.addScaledVector(axis, -side.dot(axis));
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      const face = side.clone().addScaledVector(axis, 0.42).normalize();
      const pos = base.clone().addScaledVector(side, ring).addScaledVector(axis, 0.7);
      placeFlower(B, pm, pos, face, 0.96 + random() * 0.08, 1, detail, random);
      hc.add(pos);
      placed++;
      if (!hero) {
        hero = pos.clone();
        heroFace = face.clone();
      }
    }
    placeLeaves(B, lm, leaf, base, axis, detail, random);
    if (tier !== 'low') {
      const budFace = axis.clone().add(V3(0.4, 0.2, -0.3)).normalize();
      const budPos = base.clone().addScaledVector(budFace, 1.3);
      placeFlower(B, pm, budPos, budFace, 0.55, 0.22, detail, random);
      hc.add(budPos);
      placed++;
    }
    if (hero) {
      hc.hero = hero;
      hc.heroFace = heroFace;
    }
  }
  const hero = hc.hero;
  const heroFace = hc.heroFace;
  return {
    B,
    head: placed ? hc.multiplyScalar(1 / placed) : V3(0, L * 0.7, 0),
    focus: hero || (placed ? hc.clone() : V3(0, L * 0.7, 0)),
    focusDir: heroFace || V3(0, 0.3, 1),
    headR: Math.max(10, L * 0.24),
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

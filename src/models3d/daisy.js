// 雏菊（切花）：一圈白 / 粉舌状花瓣围着黄色凸起花盘，单枝或分叉多头。
// 单位厘米。花瓣有厚度，换色只改舌状花瓣；花盘保持黄色。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, matYawPitch, smooth, V3 } from '../geom.js';
import { modelDetail } from '../model-detail.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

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
const segs = (n, ps) => Math.max(2, Math.round(n * ps));

function stemMaterial() {
  return cachedMat('stem', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x5a7638, roughness: 0.55, vertexColors: true });
    m.userData.role = 'stem';
    m.userData.shared = true;
    return m;
  });
}
function leafMaterial() {
  return cachedMat('leaf', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x4c6834, roughness: 0.58, vertexColors: true });
    applyOrganMaps(m, 'leaf', 0.45);
    m.userData.role = 'leaf';
    m.userData.shared = true;
    return m;
  });
}
function bractMaterial() {
  return cachedMat('bract', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x6d8a48, roughness: 0.62, vertexColors: true });
    m.userData.role = 'bract';
    m.userData.shared = true;
    return m;
  });
}
function discMaterial() {
  return cachedMat('disc', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffd24a, roughness: 0.58, vertexColors: true });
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
    roughness: 0.46,
    sheen: 0.4,
    sheenRoughness: 0.46,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.55),
    emissive: c.clone(),
    emissiveIntensity: 0.03,
  });
  applyOrganMaps(m, 'petal', 0.26);
  addBacklight(m, 0.28);
  addPaleMix(m);
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}

/** 舌状花瓣：基部窄、中部宽、先端圆钝并有浅缺刻，近水平展开。 */
function rayGeo(ps, inner) {
  const nu = segs(inner ? 4 : 6, ps);
  const nv = segs(inner ? 7 : 10, ps);
  const len = inner ? 1.62 : 2.55;
  const wid = inner ? 0.42 : 0.64;
  return cachedGeo(`ray-${inner ? 'i' : 'o'}-${nu}x${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const e = Math.abs(s);
    const base = Math.min(1, v * 8);
    const body = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(v, 0.999), 0.88)), 0.7);
    const q = Math.max(0, (v - 0.74) / 0.26);
    const round = Math.sqrt(Math.max(0, 1 - q * q));
    const tipMix = smooth(0.7, 0.88, v);
    let w = base * (0.18 + 0.82 * body);
    w *= 1 - tipMix + tipMix * (0.28 + 0.72 * round);
    const notch = smooth(0.84, 1, v) * (1 - e * e) * 0.14;
    const x = s * wid * 0.5 * Math.max(0.02, w);
    const y = v * len * (1 - notch);
    // 近乎平展，只在先端轻轻下垂，侧面才看得出是雏菊而不是球菊
    const z = -0.03 * e * e * wid - smooth(0.78, 1, v) * 0.05 * v;
    o.set(x, y, z);
  }, nu, nv, {
    thickness: inner ? 0.026 : 0.032,
    color: (u, v, back) => {
      const tip = smooth(0.6, 1, v);
      const edge = smooth(0.5, 1, Math.abs(u - 0.5) * 2);
      const pale = Math.min(0.5, tip * 0.38 + edge * 0.2);
      const k = back ? 0.86 : 1;
      return paleColor([k, k, k], back ? pale * 0.35 : pale);
    },
  }));
}

function bractGeo(ps) {
  const nu = segs(3, ps);
  const nv = segs(5, ps);
  return cachedGeo(`bract-${nu}x${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.75)), 0.85);
    o.set(s * 0.18 * w, v * 0.78, -0.16 * v * v);
  }, nu, nv, { thickness: 0.02, color: () => [0.78, 0.9, 0.64] }));
}

function leafGeo(ps) {
  const nu = segs(5, ps);
  const nv = segs(8, ps);
  return cachedGeo(`leaf-${nu}x${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    let w = Math.pow(Math.sin(Math.PI * Math.pow(v, 1.25)), 0.72);
    w *= 1 - 0.08 * Math.pow(Math.abs(Math.sin(v * Math.PI * 7)), 3) * smooth(0.15, 0.4, v);
    const x = s * 0.85 * w;
    const y = v * 3.4;
    const z = 0.12 * Math.abs(x) - 0.55 * v * v;
    o.set(x, y, z);
  }, nu, nv, {
    thickness: 0.03,
    color: (u, v, back) => (back ? [0.9, 0.96, 0.86] : [0.82, 0.92, 0.74]),
  }));
}

/** 盘面上按黄金角排一圈管状小花的高度。边缘收到 0，避免把圆边挤出棱。 */
function floretBump(x, z, R) {
  const n = 86;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const rad = Math.hypot(x, z);
  const fade = 1 - smooth(0.78, 0.94, rad / R);
  if (fade <= 0) return 0;
  let h = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const r = Math.sqrt(t) * R * 0.9;
    const th = i * golden;
    const dx = x - Math.cos(th) * r;
    const dz = z - Math.sin(th) * r;
    const sigma = 0.048 + 0.018 * t;
    h += Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
  }
  return Math.min(1, h) * 0.04 * fade;
}

/**
 * 扁平微鼓的圆盘。直径 1.8 cm，连圆边厚度约直径的 1/5。
 * 边缘是圆角，表面是细密的管状花颗粒，中心颜色更深。
 */
function discDome(ps) {
  const steps = Math.max(16, segs(24, ps));
  const radial = Math.max(48, segs(80, ps));
  const lipSteps = 6;
  return cachedGeo(`disc-floret-${steps}x${radial}`, () => {
    const R = 0.9;
    const H = 0.26;
    const lip = 0.06;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const rad = Math.max(0.001, R * Math.sin(t * Math.PI * 0.5));
      const y = H * Math.cos(t * Math.PI * 0.5);
      pts.push(new THREE.Vector2(rad, y));
    }
    for (let i = 1; i <= lipSteps; i++) {
      const a = (i / lipSteps) * Math.PI * 0.5;
      pts.push(new THREE.Vector2((R - lip) + lip * Math.cos(a), -lip * Math.sin(a)));
    }
    pts.push(new THREE.Vector2(0.001, -lip));
    const g = new THREE.LatheGeometry(pts, radial);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const rad = Math.hypot(x, z) / R;
      const bump = y > 0.02 ? floretBump(x, z, R) : 0;
      p.setXYZ(i, x, y + bump, z);
      const center = 1 - smooth(0.02, 0.7, rad);
      const grain = bump / 0.04;
      const n = 0.94 + 0.06 * grain;
      const rr = (0.98 - center * 0.08) * n;
      const gg = (0.78 - center * 0.22) * n;
      const bb = (0.12 + center * 0.05) * (0.96 + 0.04 * grain);
      col.set([rr, gg, bb], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}

function finishHead(head) {
  const box = new THREE.Box3();
  for (const o of head.children) {
    if (!o.isMesh || !o.geometry) continue;
    o.geometry.computeBoundingBox();
    o.updateMatrix();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrix));
  }
  head.userData.kind = 'open';
  head.userData.localCenter = box.isEmpty() ? new THREE.Vector3(0, 0.4, 0) : box.getCenter(new THREE.Vector3());
  const sz = box.isEmpty() ? new THREE.Vector3(2, 2, 2) : box.getSize(new THREE.Vector3());
  head.userData.localRadius = 0.5 * Math.max(sz.x, sz.y, sz.z);
}

function addHead(parent, spec, pm, discM, bractM, detail, random) {
  const head = new THREE.Group();
  head.name = 'flowerHead';
  head.userData.role = 'head';
  head.userData.baseScale = spec.scale;
  head.userData.attachment = [spec.end.x, spec.end.y, spec.end.z];
  matAlong(spec.end, spec.face, spec.roll, 1).decompose(head.position, head.quaternion, head.scale);
  head.scale.setScalar(spec.scale);
  parent.add(head);
  const H = new Builder();
  const ps = detail.petalScale;
  const high = detail.tier === 'high';
  const mid = detail.tier === 'medium';
  const nOut = high ? 26 : mid ? 18 : 14;
  const nIn = high ? 12 : mid ? 8 : 0;
  const outer = rayGeo(ps, false);
  const inner = nIn ? rayGeo(ps, true) : null;
  for (let i = 0; i < nOut; i++) {
    const yaw = (i / nOut) * Math.PI * 2;
    H.add(outer, pm, matYawPitch(
      V3(-Math.sin(yaw) * 0.84, 0.06, -Math.cos(yaw) * 0.84),
      yaw,
      1.34 + (random() - 0.5) * 0.03,
      (random() - 0.5) * 0.06,
    ));
  }
  for (let i = 0; i < nIn; i++) {
    const yaw = (i / nIn) * Math.PI * 2 + Math.PI / nIn;
    H.add(inner, pm, matYawPitch(
      V3(-Math.sin(yaw) * 0.72, 0.08, -Math.cos(yaw) * 0.72),
      yaw,
      1.08,
      (random() - 0.5) * 0.05,
    ));
  }
  const bract = bractGeo(ps);
  const nBr = high ? 11 : 8;
  for (let i = 0; i < nBr; i++) {
    H.add(bract, bractM, matYawPitch(V3(0, -0.02, 0), (i / nBr) * Math.PI * 2 + 0.2, 1.72, 0, 0.95));
  }
  H.add(discDome(ps), discM, new THREE.Matrix4().makeTranslation(0, 0.02, 0));
  const neck = cachedGeo('neck', () => new THREE.SphereGeometry(0.28, 8, 6));
  H.add(neck, bractM, new THREE.Matrix4().makeTranslation(0, -0.08, 0).multiply(new THREE.Matrix4().makeScale(1.15, 0.7, 1.15)));
  const tmp = H.build();
  while (tmp.children.length) head.add(tmp.children[0]);
  finishHead(head);
  return head;
}

/**
 * @param {number} L 茎长（厘米）
 * @param {() => number} random
 * @param {string|{color?: string}} accent
 * @param {number|object} [q] 画质系数或 modelDetail()
 */
export function buildDaisy(L, random, accent, q = 1) {
  const detail = detailOf(q);
  const color = colorOf(accent, '#ffffff');
  const ps = detail.petalScale;
  const B = new Builder();
  const sm = stemMaterial();
  const lm = leafMaterial();
  const bractM = bractMaterial();
  const pm = petalMaterial(color);
  const discM = discMaterial();
  const stemLen = Math.max(14, L - 3.4);
  const curve = naturalCurve(stemLen, random, { bend: 0.075, wobble: 0.012 });
  const stemSeg = segs(detail.tier === 'low' ? 18 : 32, 1);
  B.add(taperTube(curve, (t) => 0.18 - 0.07 * t, stemSeg, 6, {
    color: (t) => [0.84 + 0.12 * t, 0.94, 0.82],
  }), sm);
  const nLeaf = Math.max(1, Math.round((detail.tier === 'low' ? 1 : 3) * detail.leafScale));
  const leaf = leafGeo(ps);
  for (let i = 0; i < nLeaf; i++) {
    B.add(leaf, lm, matYawPitch(
      curve.getPointAt(0.12 + i * 0.1),
      i * 2.2 + random(),
      1.05 + random() * 0.25,
      (random() - 0.5) * 0.2,
      0.85 + random() * 0.25,
    ));
  }
  const nHead = 1 + Math.floor(random() * 3);
  const forkT = 0.86;
  const fork = curve.getPointAt(forkT);
  const top = curve.getPointAt(1);
  const tangent = curve.getTangentAt(1);
  const lean = top.clone();
  lean.y = 0;
  if (lean.lengthSq() < 0.04) lean.set(tangent.x, 0, tangent.z);
  if (lean.lengthSq() < 1e-6) lean.set(0.15, 0, 1);
  lean.normalize();
  const side = V3(-lean.z, 0, lean.x);
  const specs = [];
  const mainIndex = Math.floor((nHead - 1) / 2);
  for (let i = 0; i < nHead; i++) {
    const k = nHead === 1 ? 0 : i - (nHead - 1) / 2;
    const main = i === mainIndex;
    const lift = main ? 3.1 : 1.7;
    const end = fork.clone().addScaledVector(side, k * 3.4).addScaledVector(lean, main ? 0.4 : 1.1).add(V3(0, lift, 0));
    const from = curve.getPointAt(Math.min(0.98, forkT - (main ? 0 : 0.04)));
    const mid = from.clone().lerp(end, 0.55);
    mid.y += main ? 0.45 : 0.25;
    const ped = new THREE.CatmullRomCurve3([from, mid, end]);
    B.add(taperTube(ped, (t) => 0.085 - 0.03 * t, detail.tier === 'low' ? 6 : 10, 5, {
      color: (t) => [0.88 + 0.08 * t, 0.96, 0.84],
    }), sm);
    const face = V3(0, 1, 0).addScaledVector(lean, 0.22).addScaledVector(side, k * 0.12).normalize();
    specs.push({ end, face, scale: main ? 1 : 0.84, roll: (random() - 0.5) * 0.2 });
  }
  const group = B.build();
  const heads = specs.map((s) => addHead(group, s, pm, discM, bractM, detail, random));
  if (!detail.castShadowSmall) {
    group.traverse((o) => {
      if (o.isMesh && (o.material === lm || o.material === bractM)) o.castShadow = false;
    });
  }
  group.userData.modelDetail = detail;
  return { group, heads, accent: [pm], stemMat: sm, headR: 3.4, stemR: 0.18, preset: accent };
}

export const DAISY = {
  daisy: {
    name: '雏菊',
    tag: '精细建模',
    en: 'Daisy',
    cat: 'filler',
    defLen: 24,
    colors: ['#ffffff', '#f7c4d4'],
    colorNames: ['白色', '粉色'],
    build: buildDaisy,
  },
};

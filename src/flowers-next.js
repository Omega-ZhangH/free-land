// 下一枝花材：百合、多色玫瑰、康乃馨、雏菊、多头玫瑰、鹤望兰
// 约定与 plants.js 相同：单位厘米；每枝以入口点为原点，+Y 向上。
// 依赖 ./geom.js、./textures.js，运行时只有 three。花头是独立 Group，
// 缩放绕着与茎的连接点，不改变茎长；花瓣材质单独持有，调色不碰到雄蕊、叶和茎。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, matYawPitch, rng, smooth, V3 } from './geom.js';
import { leafTextures, petalTextures, barkTextures, fuzzTextures } from './textures.js';

export const HEAD_SCALE_MIN = 0.5;
export const HEAD_SCALE_MAX = 2;

const ownedGeo = new WeakSet();
const mc = new Map();
const cached = (k, f) => mc.get(k) || (mc.set(k, f()), mc.get(k));
const TX = {};
function tex() {
  if (!TX.leaf) Object.assign(TX, { leaf: leafTextures(), petal: petalTextures(), bark: barkTextures(), fuzz: fuzzTextures() });
  return TX;
}

const greenStem = (color = 0x5c7a42, rough = 0.55) => cached('gs' + color + rough, () => {
  const m = new THREE.MeshStandardMaterial({
    color, roughness: rough, vertexColors: true,
    normalMap: tex().fuzz.normal, normalScale: new THREE.Vector2(0.15, 0.15),
  });
  m.userData.role = 'stem';
  m.userData.shared = true;
  return m;
});
const leafMat = (color, rough = 0.55) => cached('lf' + color + rough, () => {
  const m = new THREE.MeshStandardMaterial({
    color, roughness: rough, vertexColors: true,
    map: tex().leaf.map, normalMap: tex().leaf.normal, normalScale: new THREE.Vector2(0.7, 0.7),
  });
  m.userData.role = 'leaf';
  m.userData.shared = true;
  return m;
});
const fixedMat = (role, color, rough = 0.6, extra = {}) => cached('fx' + role + color + rough + JSON.stringify(extra), () => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, vertexColors: true, ...extra });
  m.userData.role = role;
  m.userData.shared = true;
  return m;
});

/** 每枝单独的花瓣材质，供 setHeadColor / setPlantColor 改色 */
function petalMaterial(color, opts = {}) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c, vertexColors: true,
    map: tex().petal.map, normalMap: tex().petal.normal, normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: opts.roughness ?? 0.52,
    sheen: opts.sheen ?? 0.38,
    sheenRoughness: opts.sheenRoughness ?? 0.5,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45),
    emissive: c.clone(),
    emissiveIntensity: opts.emissiveIntensity ?? 0.04,
  });
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}

function paintPetal(m, color) {
  const c = new THREE.Color(color);
  m.color.copy(c);
  if (m.emissive) m.emissive.copy(c);
  if (m.sheenColor && m.sheen > 0) m.sheenColor.copy(c).lerp(new THREE.Color(0xffffff), 0.45);
}

const geoCache = new Map();
const gc = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));
const stemColor = (t) => { const k = 0.82 + 0.18 * t; return [k, k, k * 0.95]; };
const seg = (q, lo, mid) => ((q ?? 1) < 0.75 ? lo : mid);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function randPerp(t, r) {
  const a = V3(r() - 0.5, r() - 0.5, r() - 0.5);
  return a.addScaledVector(t, -a.dot(t)).normalize();
}

function leafW(v, shape) {
  switch (shape) {
    case 'round': return Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2)) * 0.98 + 0.02;
    case 'lance': return Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.9);
    case 'strap': return Math.min(1, v * 8) * Math.pow(1 - v, 0.55);
    case 'obovate': return Math.pow(Math.sin(Math.PI * Math.pow(v, 1.45)), 0.75);
    default: return Math.pow(Math.sin(Math.PI * v), 0.75);
  }
}
function leafGeo(o) {
  const { len, wid, shape = 'oval', fold = 0.25, curve = 0.12, serr = 0, teeth = 10, twist = 0, nu = 6, nv = 12, thick = 0.03, tone = [0.9, 0.92, 0.88] } = o;
  return gc('leaf' + JSON.stringify(o), () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    let w = leafW(v, shape);
    if (serr) w *= 1 - serr * Math.pow(Math.abs(Math.sin(v * Math.PI * teeth)), 3) * smooth(0.05, 0.2, v);
    const x = s * wid * 0.5 * w;
    const y = v * len * (1 - curve * 0.25 * v * v);
    const z = fold * Math.abs(x) - curve * len * v * v;
    const a = twist * v;
    out.set(x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
  }, nu, nv, {
    thickness: thick,
    color: (u, v, back) => {
      const k = 0.88 + 0.12 * smooth(0, 0.4, v);
      return back ? [tone[0] * 1.12, tone[1] * 1.12, tone[2] * 1.1] : [tone[0] * k, tone[1] * k, tone[2] * k];
    },
  }));
}

/** 与 plants.js 的花瓣相同：基部深、边缘浅；rose / round / strap / point */
function petalGeo(o) {
  const { len, wid, shape = 'rose', cup = 0.5, reflex = 0, curl = 0, notch = 0, nu = 8, nv = 10, thick = 0.035, base = [0.6, 0.55, 0.55], tip = [1, 1, 1], back = 0.9, key = null } = o;
  const make = () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    let w;
    if (shape === 'rose') w = 0.14 + 0.86 * (v < 0.62 ? Math.pow(Math.sin(Math.PI / 2 * v / 0.62), 0.7) : 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - ((v - 0.62) / 0.38) ** 2)));
    else if (shape === 'round') w = 0.12 + 0.88 * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.25)), 0.55);
    else if (shape === 'strap') w = Math.min(1, 0.25 + v * 5) * (1 - 0.6 * smooth(0.8, 1, v));
    else if (shape === 'point') w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8);
    else w = Math.pow(Math.sin(Math.PI * v), 0.7);
    const x = s * wid * 0.5 * w;
    const rf = Math.pow(Math.max(0, v - 0.5) / 0.5, 2);
    const e = Math.max(0, Math.abs(s) - 0.5) / 0.5;
    let y = v * len - reflex * rf * len * 0.12 - notch * (1 - s * s) * smooth(0.88, 1, v) * len * 0.08;
    if (shape === 'rose' || shape === 'round') y -= s * s * smooth(0.55, 1, v) * len * (shape === 'rose' ? 0.2 : 0.12);
    const z = cup * s * s * wid * 0.5 * (0.3 + 0.7 * v) - reflex * rf * len * 0.38 - curl * e * e * (0.3 + v) * wid * 0.3;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: thick,
    color: (u, v, bk) => {
      const k = smooth(0, 0.85, v), ed = Math.abs(u - 0.5) * 2 * 0.15;
      const c = [0, 1, 2].map((i) => Math.min(1, base[i] + (tip[i] - base[i]) * Math.min(1, k + ed)));
      return bk ? c.map((x) => Math.min(1, x * back + 0.04)) : c;
    },
  });
  return key ? gc(key, make) : make();
}

const coneGeo = () => gc('cone', () => { const g = new THREE.ConeGeometry(0.1, 0.5, 6, 1); g.translate(0, 0.25, 0); return g; });
const sphereGeo = (r = 1, w = 10, h = 8) => gc('sph' + r + w + h, () => new THREE.SphereGeometry(r, w, h));

function commit(B, parent) {
  const tmp = B.build();
  while (tmp.children.length) parent.add(tmp.children[0]);
}
function placeHead(parent, pos, dir, roll = 0, baseScale = 1) {
  const g = new THREE.Group();
  g.name = 'flowerHead';
  g.userData.role = 'head';
  g.userData.baseScale = baseScale;
  g.userData.attachment = [pos.x, pos.y, pos.z];
  const d = dir.clone();
  if (d.lengthSq() < 1e-8) d.set(0, 1, 0);
  matAlong(pos, d, roll, 1).decompose(g.position, g.quaternion, g.scale);
  g.scale.setScalar(baseScale);
  parent.add(g);
  return g;
}
/** forward 为局部 +Y，upHint 尽量成为局部 +Z */
function placeBasis(parent, pos, forward, upHint, baseScale = 1) {
  const y = forward.clone().normalize();
  const z = upHint.clone().sub(y.clone().multiplyScalar(upHint.dot(y)));
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  const g = new THREE.Group();
  g.name = 'flowerHead';
  g.userData.role = 'head';
  g.userData.baseScale = baseScale;
  g.userData.attachment = [pos.x, pos.y, pos.z];
  g.position.copy(pos);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  g.scale.setScalar(baseScale);
  parent.add(g);
  return g;
}
function finishHead(head, kind) {
  const box = new THREE.Box3();
  for (const o of head.children) {
    if (!o.isMesh || !o.geometry) continue;
    o.geometry.computeBoundingBox();
    o.updateMatrix();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrix));
  }
  head.userData.kind = kind;
  head.userData.localCenter = box.isEmpty() ? new THREE.Vector3(0, 1, 0) : box.getCenter(new THREE.Vector3());
  const sz = box.isEmpty() ? new THREE.Vector3(2, 2, 2) : box.getSize(new THREE.Vector3());
  head.userData.localRadius = 0.5 * Math.max(sz.x, sz.y, sz.z);
}
function claim(group) {
  group.traverse((o) => {
    if (o.geometry && !o.isInstancedMesh) ownedGeo.add(o.geometry);
  });
}
function pedicel(B, from, to, mat, q, rad = 0.12, lift = 0.35) {
  const mid = from.clone().lerp(to, 0.5);
  mid.y += lift;
  const c = new THREE.CatmullRomCurve3([from.clone(), mid, to.clone()]);
  B.add(taperTube(c, (t) => rad * (1 - 0.4 * t), seg(q, 6, 9), 5, { color: stemColor }), mat);
  return c;
}

/* ---------------- 百合 ---------------- */
function lilySpot(u, v) {
  if (v < 0.14 || v > 0.58) return 0;
  const x = u * 5.5, y = v * 4.2;
  const i = Math.floor(x), j = Math.floor(y);
  let m = 0;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const ii = i + di, jj = j + dj;
    if (ii < 0 || jj < 0) continue;
    const h = hash2(ii + 2, jj + 5);
    if (h > 0.58) continue;
    const cx = ii + 0.5 + (hash2(ii, jj + 8) - 0.5) * 0.6;
    const cy = jj + 0.5 + (hash2(ii + 4, jj) - 0.5) * 0.6;
    const d = Math.hypot(x - cx, (y - cy) * 1.25);
    const rad = 0.09 + h * 0.07;
    if (d < rad) m = Math.max(m, 1 - d / rad);
  }
  return m;
}
function lilyTepal({ len, wid, reflex, cup, spots, nu, nv }) {
  const key = ['lt', len, wid, reflex, cup, spots, nu, nv].join(',');
  return gc(key, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const width = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(v, 0.999), 0.8)), 0.7);
    const x = s * wid * 0.5 * width;
    const wave = smooth(0.4, 1, v);
    const w2 = wave * wave;
    const y = v * len * (1 - 0.58 * w2);
    const z = cup * s * s * wid * 0.2 * (1 - wave) - reflex * w2 * len * 0.72
      + Math.sin(u * Math.PI * 2.5) * 0.06 * wave * wid;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.045,
    color: (u, v, back) => {
      const throat = 1 - smooth(0.04, 0.4, v);
      const spot = lilySpot(u, v) * spots;
      let r = 1 - throat * 0.22 - spot * 0.55;
      let g = 1 - throat * 0.02 - spot * 0.7;
      let b = 1 - throat * 0.5 - spot * 0.5;
      if (back) { r *= 0.9; g *= 0.92; b *= 0.88; }
      return [clamp01(r), clamp01(g), clamp01(b)];
    },
  }));
}
function addLilyOpen(head, pm, q, spots) {
  const B = new Builder();
  const nu = seg(q, 7, 10), nv = seg(q, 12, 16);
  const filament = fixedMat('stamen', 0xf3e6b4, 0.45);
  const anther = fixedMat('stamen', 0xb56a28, 0.55);
  const pistil = fixedMat('pistil', 0xe4e7c4, 0.45);
  const stigma = fixedMat('pistil', 0xc5d09a, 0.4);
  for (let i = 0; i < 6; i++) {
    const outer = i % 2 === 0;
    const len = outer ? 6.6 : 5.8;
    const wid = outer ? 2.75 : 2.35;
    const g = lilyTepal({ len, wid, reflex: outer ? 0.88 : 0.66, cup: outer ? 0.45 : 0.75, spots, nu, nv });
    const yaw = i * Math.PI / 3 + (outer ? 0 : 0.08);
    const pitch = outer ? 0.98 : 0.58;
    B.add(g, pm, matYawPitch(V3(0, 0.15, 0), yaw, pitch, 0));
  }
  const stamLen = 4.6;
  for (let i = 0; i < 6; i++) {
    const yaw = i * Math.PI / 3 + 0.25;
    const p0 = V3(Math.sin(yaw) * 0.18, 0.35, Math.cos(yaw) * 0.18);
    const p1 = V3(Math.sin(yaw) * 0.85, stamLen * 0.55, Math.cos(yaw) * 0.85);
    const p2 = V3(Math.sin(yaw) * 1.25, stamLen * 0.95, Math.cos(yaw) * 1.25);
    const c = new THREE.CatmullRomCurve3([p0, p1, p2]);
    B.add(taperTube(c, () => 0.045, seg(q, 4, 6), 4), filament);
    const tip = c.getPointAt(1);
    const side = V3(-Math.cos(yaw), 0.15, Math.sin(yaw)).normalize();
    B.add(sphereGeo(1, 8, 6), anther, matAlong(tip, side, 0, V3(0.13, 0.42, 0.13)));
  }
  const pc = new THREE.CatmullRomCurve3([V3(0, 0.3, 0), V3(0.12, 2.4, 0.05), V3(0.2, 5.1, 0.02)]);
  B.add(taperTube(pc, (t) => 0.07 - 0.02 * t, seg(q, 4, 6), 5), pistil);
  const tip = pc.getPointAt(1);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094;
    B.add(sphereGeo(0.16, 6, 5), stigma, new THREE.Matrix4().makeTranslation(tip.x + Math.cos(a) * 0.12, tip.y + 0.08, tip.z + Math.sin(a) * 0.12));
  }
  commit(B, head);
}
function addLilyBud(head, pm, lm, q) {
  const B = new Builder();
  const budH = 6.15;
  const bud = gc('lilyBudElong' + seg(q, 0, 1), () => {
    const pts = [[0.12, 0], [0.36, 0.4], [0.52, 1.35], [0.6, 2.7], [0.46, 4.2], [0.2, 5.4], [0.04, 5.95], [0, budH]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, seg(q, 8, 12));
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const t = clamp01(p.getY(i) / budH);
      const k = smooth(0.34, 0.8, t);
      // 基部偏绿，上端回到花瓣本色（顶点色会乘上花瓣材质）
      col.set([0.16 + 0.84 * k, 0.9 + 0.1 * k, 0.2 + 0.8 * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  B.add(bud, pm);
  const sep = leafGeo({ len: 4.15, wid: 0.92, shape: 'lance', fold: 0.32, curve: 0.1, nu: 4, nv: seg(q, 8, 10), tone: [0.58, 0.86, 0.5] });
  for (let i = 0; i < 3; i++) B.add(sep, lm, matYawPitch(V3(0, 0.05, 0), i * 2.0944 + 0.15, 0.62, 0));
  commit(B, head);
}
export function buildLily(L, r, accent, q = 1) {
  const preset = presetOf(accent, '#f2c84a');
  const B = new Builder();
  const sm = greenStem(0x5e7c40, 0.5);
  const lm = leafMat(0x6a9444, 0.5);
  const stemLen = Math.max(18, L - 9);
  const curve = naturalCurve(stemLen, r, { bend: 0.04, wobble: 0.012 });
  B.add(taperTube(curve, (t) => 0.36 - 0.16 * t, seg(q, 28, 46), seg(q, 6, 8), { color: stemColor }), sm);
  const bend = curve.getPointAt(0.62);
  const az = Math.atan2(bend.x, bend.z);
  const nLeaf = seg(q, 4, 6);
  for (let i = 0; i < nLeaf; i++) {
    const t = 0.22 + (i / nLeaf) * 0.5;
    const side = i % 2 === 0 ? 1 : -1;
    const len = +(7.4 - i * 0.4).toFixed(1);
    const g = leafGeo({ len, wid: 1.15, shape: 'lance', fold: 0.04, curve: 0.48, twist: 0, nu: seg(q, 3, 4), nv: seg(q, 10, 14), tone: [0.95, 1, 0.82] });
    // 叶面朝茎的弯曲一侧，叶尖分向左右，避免叶片正对镜头收成深色圆斑
    B.add(g, lm, matYawPitch(curve.getPointAt(Math.min(t, 0.9)), az + side * 1.02, 1.12, side * 0.18, 1));
  }
  const pm = petalMaterial(preset.color, { roughness: 0.4, sheen: 0.58, emissiveIntensity: 0.045 });
  const lum = new THREE.Color(preset.color);
  const spots = (lum.r + lum.g + lum.b) / 3 > 0.84 ? 0.12 : 0.62;
  const nOpen = 2 + Math.floor(r() * 3);
  const nBud = 1 + Math.floor(r() * 2);
  const fork = curve.getPointAt(0.98);
  const ends = [];
  for (let i = 0; i < nOpen; i++) {
    const a = (i / nOpen) * Math.PI * 2 + r() * 0.25;
    const reach = 3.4 + (i % 2) * 1.6 + r() * 0.6;
    const end = fork.clone().add(V3(Math.sin(a) * reach, 1.6 + r() * 1.4, Math.cos(a) * reach));
    const c = pedicel(B, fork, end, sm, q, 0.13, 0.5);
    const dir = c.getTangentAt(1).add(V3(0, -0.45, 0)).normalize();
    ends.push({ kind: 'open', end, dir, roll: r() * 0.4, base: 0.92 + r() * 0.12 });
  }
  const face = curve.getPointAt(0.86);
  const faz = Math.atan2(face.x, face.z);
  for (let i = 0; i < nBud; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const a = faz + side * (0.62 + i * 0.2);
    const end = fork.clone().add(V3(Math.sin(a) * 2.15, 5.6 + i * 2.4, Math.cos(a) * 2.15));
    pedicel(B, fork, end, sm, q, 0.09, 0.12);
    ends.push({
      kind: 'bud', end,
      dir: V3(Math.sin(a) * 0.07, 1, Math.cos(a) * 0.07).normalize(),
      roll: side * 0.25, base: 0.92,
    });
  }
  const group = B.build();
  const heads = [];
  for (const e of ends) {
    const head = placeHead(group, e.end, e.dir, e.roll, e.base);
    if (e.kind === 'open') addLilyOpen(head, pm, q, spots);
    else addLilyBud(head, pm, lm, q);
    finishHead(head, e.kind);
    heads.push(head);
  }
  return pack(group, heads, [pm], sm, 5.2, 0.36);
}

/* ---------------- 玫瑰（单头 / 多头共用） ---------------- */
function roseShade(hex, inner) {
  const c = new THREE.Color(hex);
  const light = (c.r + c.g + c.b) / 3;
  if (light > 0.78) return { base: [0.9, 0.86, 0.8], tip: [1, 1, 0.98] };
  if (inner) return { base: [0.42 + c.r * 0.15, 0.28 + c.g * 0.1, 0.3 + c.b * 0.1], tip: [1, 0.9, 0.88] };
  return { base: [0.5, 0.4, 0.4], tip: [1, 0.96, 0.94] };
}
/** 杯状玫瑰瓣：局部 +Z 朝花心，高 cup 把瓣缘和瓣尖收到中心，外瓣 reflex 只把尖端略向外翻 */
function roseBloomPetal(o) {
  const { len, wid, cup, reflex, nu, nv, base, tip } = o;
  const key = ['rbp', len, wid, cup, reflex, nu, nv, base.join(','), tip.join(',')].join('|');
  return gc(key, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const vv = Math.min(v, 0.999);
    const w = 0.2 + 0.8 * Math.sin(Math.PI * Math.pow(vv, 0.62));
    const x = s * wid * 0.5 * w;
    const y = v * len * 0.9 - s * s * smooth(0.42, 1, v) * len * 0.14;
    const across = s * s;
    const along = v * v;
    const inward = cup * (0.22 + 0.78 * along) * (0.38 + 0.62 * across);
    const rollOut = reflex * Math.pow(smooth(0.62, 1, v), 2);
    const z = inward * Math.min(wid, len) * 0.95 - rollOut * len * 0.34;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.04,
    color: (u, v, bk) => {
      const along = smooth(0.08, 0.92, v);
      const edge = Math.pow(Math.abs(u - 0.5) * 2, 1.15);
      const m = Math.min(1, along * 0.45 + edge * 1.05);
      const c = [0, 1, 2].map((i) => Math.min(1, base[i] + (tip[i] - base[i]) * m));
      return bk ? c.map((x) => Math.min(1, x * 0.9 + 0.03)) : c;
    },
  }));
}
function addRoseHead(parent, r, mats, q, opt) {
  const { pos, dir, roll = 0, baseScale = 1, open = 0.82, petals = 20, kind = 'open', nu: nuOpt, nv: nvOpt } = opt;
  const head = placeHead(parent, pos, dir, roll, baseScale);
  const innerMat = mats[0];
  const outerMat = mats[1] || mats[0];
  const bicolour = mats.length > 1 && innerMat !== outerMat;
  const shadeIn = roseShade(innerMat.color, true);
  const shadeOut = roseShade(outerMat.color, false);
  const B = new Builder();
  const sm = greenStem(0x4c6834);
  const lm = leafMat(0x3c5830, 0.46);
  const rec = gc('roseRec', () => new THREE.LatheGeometry([[0.18, -0.12], [0.42, 0.2], [0.62, 0.55], [0.48, 0.9], [0.05, 1.02]].map(([x, y]) => new THREE.Vector2(x, y)), 12));
  B.add(rec, sm);
  const sepal = leafGeo({
    len: kind === 'bud' ? 2.55 : 2.15,
    wid: kind === 'bud' ? 0.78 : 0.62,
    shape: 'lance', fold: 0.16, curve: kind === 'bud' ? 0.28 : 0.55,
    nu: 4, nv: seg(q, 6, 8), tone: [0.7, 0.86, 0.62],
  });
  for (let i = 0; i < 5; i++) B.add(sepal, lm, matYawPitch(V3(0, 0.4, 0), i * 1.2566 + 0.2, kind === 'bud' ? 0.72 : 1.72, 0));
  if (kind !== 'bud') {
    B.add(sphereGeo(1, seg(q, 8, 10), seg(q, 6, 8)), innerMat, new THREE.Matrix4().makeTranslation(0, 1.15, 0).multiply(new THREE.Matrix4().makeScale(0.28, 0.42, 0.28)));
  }
  const nu = nuOpt ?? seg(q, 6, kind === 'bud' ? 7 : 10);
  const nv = nvOpt ?? seg(q, 6, kind === 'bud' ? 8 : 12);
  const N = kind === 'bud' ? Math.max(7, Math.round(petals * 0.55)) : petals;
  const op = kind === 'bud' ? 0.2 : Math.min(open, 0.78);
  for (let i = 0; i < N; i++) {
    const k = i / Math.max(1, N - 1);
    const len = (kind === 'bud' ? 1.7 : 1.55) + k * (kind === 'bud' ? 1.15 : 1.7) * (0.84 + op * 0.16);
    const wid = len * (kind === 'bud' ? 0.72 : 0.9 + 0.22 * k);
    const outerBand = k > 0.46;
    const useOuter = bicolour && outerBand;
    const cup = kind === 'bud' ? 1.45 : +(1.7 - 0.22 * k).toFixed(2);
    const reflex = kind === 'bud' ? 0 : +((Math.max(0, k - 0.8) / 0.2) ** 1.3 * 0.36).toFixed(2);
    let baseC;
    let tipC;
    if (useOuter) {
      baseC = [1, 0.98, 0.93];
      tipC = [0.72, 0.24, 0.28];
    } else {
      const sh = outerBand ? shadeOut : shadeIn;
      baseC = sh.base;
      tipC = sh.tip;
    }
    const g = roseBloomPetal({
      len: +len.toFixed(2), wid: +wid.toFixed(2), cup, reflex, nu, nv, base: baseC, tip: tipC,
    });
    const yaw = i * 2.399963;
    const pitch = kind === 'bud' ? 0.08 + k * 0.3 : 0.16 + Math.pow(k, 1.08) * 0.5;
    const r0 = 0.03 + k * (kind === 'bud' ? 0.08 : 0.14);
    const p = V3(-Math.sin(yaw) * r0, 0.48 + (1 - k) * 0.62, -Math.cos(yaw) * r0);
    B.add(g, useOuter ? outerMat : innerMat, matYawPitch(p, yaw, pitch, (r() - 0.5) * 0.05));
  }
  commit(B, head);
  finishHead(head, kind);
  return head;
}
/** 倒卵形：爪部窄，中上部最宽，端部保持圆钝，不收到一个尖 */
function obovateWidth(v) {
  const vv = Math.min(v, 0.999);
  if (vv < 0.58) return 0.28 + 0.72 * Math.pow(Math.sin((Math.PI * 0.5) * (vv / 0.58)), 0.62);
  const t = (vv - 0.58) / 0.42;
  return 0.58 + 0.42 * Math.sqrt(Math.max(0, 1 - t * t));
}
/**
 * 高心杯状切花玫瑰瓣。局部 +Z 朝花心。
 * 瓣面宽圆，边缘略向后卷；外瓣 reflex 只把端部轻轻翻开。
 */
function cutRosePetal(o) {
  const { len, wid, cup, reflex, roll, nu, nv, face, edge } = o;
  const key = ['crp3', len, wid, cup, reflex, roll, nu, nv, face.join(','), edge.join(',')].join('|');
  return gc(key, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const w = obovateWidth(v);
    const x = s * wid * 0.5 * w;
    const y = v * len * 0.96 - s * s * smooth(0.72, 1, v) * len * 0.06;
    const across = s * s;
    const cupZ = cup * (0.2 + 0.8 * v) * (0.12 + 0.88 * across);
    const spoon = cup * 0.16 * Math.sin(Math.PI * Math.min(v, 0.999));
    const edgeRoll = roll * Math.pow(Math.abs(s), 2.4) * smooth(0.35, 0.95, v);
    const tipReflex = reflex * Math.pow(smooth(0.62, 1, v), 1.7);
    const z = (cupZ + spoon) * Math.min(wid, len) * 0.62 - edgeRoll * wid * 0.16 - tipReflex * len * 0.22;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.055,
    color: (u, v, bk) => {
      const across = Math.abs(u - 0.5) * 2;
      const margin = smooth(0.22, 0.78, across);
      const tip = smooth(0.62, 1, v);
      const band = Math.min(1, Math.max(margin * 0.95, tip * margin));
      const c = [0, 1, 2].map((i) => face[i] + (edge[i] - face[i]) * band);
      return (bk ? c.map((x) => x * 0.82 + 0.04) : c).map((x) => Math.min(1.05, Math.max(0, x)));
    },
  }));
}
/** 只给单头多色玫瑰用。内层螺旋成锥，外层包成杯，最外 3 瓣略开并反卷。 */
function addCutRoseHead(parent, mats, q, opt) {
  const { pos, dir, baseScale = 1 } = opt;
  const head = placeBasis(parent, pos, dir, V3(0, 1, 0), baseScale);
  const innerMat = mats[0];
  const outerMat = mats[1] || mats[0];
  const bicolour = mats.length > 1 && innerMat !== outerMat;
  const shade = roseShade(innerMat.color, true);
  const B = new Builder();
  const sm = greenStem(0x4c6834);
  const lm = leafMat(0x3c5830, 0.46);
  const rec = gc('roseRec', () => new THREE.LatheGeometry([[0.18, -0.12], [0.42, 0.2], [0.62, 0.55], [0.48, 0.9], [0.05, 1.02]].map(([x, y]) => new THREE.Vector2(x, y)), 12));
  B.add(rec, sm);
  const sepal = leafGeo({
    len: 1.65, wid: 0.7, shape: 'lance', fold: 0.22, curve: 0.62,
    nu: 4, nv: seg(q, 6, 8), tone: [0.7, 0.86, 0.62],
  });
  for (let i = 0; i < 5; i++) B.add(sepal, lm, matYawPitch(V3(0, 0.28, 0), i * 1.2566 + 0.35, 2.05, 0));
  const nu = seg(q, 6, 10);
  const nv = seg(q, 8, 15);
  const full = (q ?? 1) >= 0.75;
  const place = (spec, mat, face, edgeCol) => {
    const g = cutRosePetal({
      len: +spec.len.toFixed(2),
      wid: +spec.wid.toFixed(2),
      cup: +spec.cup.toFixed(2),
      reflex: +spec.reflex.toFixed(2),
      roll: +spec.roll.toFixed(2),
      nu, nv, face, edge: edgeCol,
    });
    const p = V3(-Math.sin(spec.yaw) * spec.rad, spec.y, -Math.cos(spec.yaw) * spec.rad);
    B.add(g, mat, matYawPitch(p, spec.yaw, spec.pitch, spec.spin || 0));
  };
  const innerFace = bicolour ? [0.86, 0.7, 0.68] : shade.base;
  const innerEdge = bicolour ? [1, 0.95, 0.92] : shade.tip;
  const outerFace = [1, 0.99, 0.97];
  const outerEdge = bicolour ? [0.83, 0.22, 0.35] : shade.tip;
  B.add(sphereGeo(1, seg(q, 8, 12), seg(q, 6, 8)), innerMat, new THREE.Matrix4().makeTranslation(0, 1.25, 0).multiply(new THREE.Matrix4().makeScale(0.28, 0.62, 0.28)));
  const nCore = full ? 11 : 7;
  for (let i = 0; i < nCore; i++) {
    const t = i / Math.max(1, nCore - 1);
    const len = 1.15 + t * 0.85;
    place({
      len, wid: len * 0.78, cup: 1.55, reflex: 0, roll: 0.08,
      yaw: i * 0.82 + 0.4, pitch: 0.12 + t * 0.2,
      rad: 0.04 + t * 0.08, y: 0.72 + t * 0.55, spin: 0,
    }, innerMat, innerFace, innerEdge);
  }
  const whorls = full
    ? [
      { n: 8, len: 2.35, wid: 2.05, pitch: 0.36, cup: 1.25, reflex: 0, roll: 0.12, y: 0.95, rad: 0.14, outer: false },
      { n: 7, len: 2.85, wid: 2.55, pitch: 0.5, cup: 1.05, reflex: 0.04, roll: 0.16, y: 0.78, rad: 0.2, outer: true },
      { n: 6, len: 3.25, wid: 2.95, pitch: 0.64, cup: 0.88, reflex: 0.1, roll: 0.2, y: 0.62, rad: 0.26, outer: true },
      { n: 3, len: 3.45, wid: 3.15, pitch: 0.78, cup: 0.62, reflex: 0.26, roll: 0.28, y: 0.5, rad: 0.3, outer: true },
    ]
    : [
      { n: 6, len: 2.4, wid: 2.1, pitch: 0.4, cup: 1.15, reflex: 0.02, roll: 0.12, y: 0.88, rad: 0.16, outer: false },
      { n: 5, len: 3.05, wid: 2.7, pitch: 0.58, cup: 0.9, reflex: 0.08, roll: 0.18, y: 0.68, rad: 0.22, outer: true },
      { n: 3, len: 3.35, wid: 3.0, pitch: 0.76, cup: 0.64, reflex: 0.24, roll: 0.24, y: 0.52, rad: 0.28, outer: true },
    ];
  whorls.forEach((layer, wi) => {
    const useOuter = bicolour && layer.outer;
    for (let i = 0; i < layer.n; i++) {
      const yaw = (i / layer.n) * Math.PI * 2 + wi * 0.62 + 0.2;
      place({
        ...layer,
        yaw,
        pitch: layer.pitch,
        spin: 0,
      }, useOuter ? outerMat : innerMat, useOuter ? outerFace : innerFace, useOuter ? outerEdge : innerEdge);
    }
  });
  commit(B, head);
  finishHead(head, 'open');
  return head;
}
function roseLeafFan(B, curve, sm, lm, r, q, count) {
  const leaflet = leafGeo({ len: 2.8, wid: 1.7, shape: 'oval', serr: 0.14, teeth: 8, fold: 0.16, curve: 0.08, nu: seg(q, 5, 7), nv: seg(q, 8, 10) });
  for (let i = 0; i < count; i++) {
    const t = Math.min(0.86, 0.3 + i * 0.18 + r() * 0.02);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const yaw = r() * Math.PI * 2;
    const side = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const p1 = p.clone().addScaledVector(side, 1.5).addScaledVector(tg, 0.3).add(V3(0, 0.2, 0));
    const p2 = p.clone().addScaledVector(side, 3.2).add(V3(0, -0.35, 0));
    const pet = new THREE.CatmullRomCurve3([p.clone(), p1, p2]);
    B.add(taperTube(pet, (t2) => 0.07 - 0.028 * t2, 8, 4), sm);
    B.add(leaflet, lm, matYawPitch(p2, yaw, 0.45, 0, 1));
    if ((q ?? 1) >= 0.75) {
      for (const [tt, sgn] of [[0.48, 1], [0.48, -1], [0.78, 1], [0.78, -1]]) {
        B.add(leaflet, lm, matYawPitch(pet.getPointAt(tt), yaw + sgn * 1.15, 1.05, 0, 0.72));
      }
    }
  }
}
export function buildMarketRose(L, r, accent, q = 1) {
  const preset = presetOf(accent, '#9e1b2c');
  const B = new Builder();
  const sm = greenStem(0x55703c);
  const lm = leafMat(0x3f5c31, 0.42);
  const stemLen = Math.max(14, L - 5);
  const curve = naturalCurve(stemLen, r, { bend: 0.035, wobble: 0.014 });
  B.add(taperTube(curve, (t) => 0.32 - 0.1 * t, seg(q, 32, 48), seg(q, 6, 8), { color: stemColor }), sm);
  const nThorn = seg(q, 4, Math.floor(stemLen / 3.4));
  const thorn = fixedMat('thorn', 0x7a5a3a, 0.6);
  for (let i = 0; i < nThorn; i++) {
    const t = 0.08 + r() * 0.78;
    const p = curve.getPointAt(t), tg = curve.getTangentAt(t), rd = randPerp(tg, r);
    const dir = rd.clone().addScaledVector(tg, -0.35).normalize();
    const sr = 0.32 - 0.1 * t;
    B.add(coneGeo(), thorn, matAlong(p.addScaledVector(rd, sr * 0.7), dir, 0, V3(1.2, 0.85 + r() * 0.4, 1.2)));
  }
  roseLeafFan(B, curve, sm, lm, r, q, seg(q, 2, 3));
  const inner = petalMaterial(preset.color, { roughness: 0.42, sheen: 0.28 });
  inner.normalScale.set(0.12, 0.12);
  const mats = [inner];
  if (preset.color2) {
    const outer = petalMaterial(preset.color2, { roughness: 0.4, sheen: 0.32 });
    outer.normalScale.set(0.12, 0.12);
    mats.push(outer);
  }
  const top = curve.getPointAt(1);
  const tangent = curve.getTangentAt(1);
  const lean = top.clone();
  lean.y = 0;
  if (lean.lengthSq() < 0.2) {
    lean.set(tangent.x, 0, tangent.z);
    if (lean.lengthSq() < 1e-4) lean.set(0, 0, 1);
  }
  lean.normalize();
  const dir = tangent.clone().addScaledVector(lean, 0.78).normalize();
  const group = B.build();
  const head = addCutRoseHead(group, mats, q, { pos: top, dir, baseScale: 1 });
  return pack(group, [head], mats, sm, 4.2, 0.32, preset);
}
export function buildSprayRose(L, r, accent, q = 1) {
  const preset = presetOf(accent, '#e8879a');
  const B = new Builder();
  const sm = greenStem(0x5a7640);
  const lm = leafMat(0x466236, 0.45);
  const stemLen = Math.max(16, L * 0.7);
  const curve = naturalCurve(stemLen, r, { bend: 0.03, wobble: 0.012 });
  B.add(taperTube(curve, (t) => 0.3 - 0.12 * t, seg(q, 28, 40), seg(q, 6, 7), { color: stemColor }), sm);
  roseLeafFan(B, curve, sm, lm, r, q, seg(q, 1, 2));
  const inner = petalMaterial(preset.color, { roughness: 0.5, sheen: 0.34 });
  const mats = [inner];
  if (preset.color2) mats.push(petalMaterial(preset.color2, { roughness: 0.54, sheen: 0.36 }));
  const nOpen = 2 + Math.floor(r() * 3);
  const nBud = 2 + Math.floor(r() * 2);
  const fork = curve.getPointAt(0.84);
  const specs = [];
  for (let i = 0; i < nOpen; i++) {
    const a = (i / nOpen) * Math.PI * 2 + r() * 0.25;
    const spread = 2.6 + r() * 1.5;
    const end = fork.clone().add(V3(Math.cos(a) * spread, 2.4 + r() * 1.2, Math.sin(a) * spread));
    specs.push({ kind: 'open', end, a });
  }
  for (let i = 0; i < nBud; i++) {
    const a = (i / nBud) * Math.PI * 2 + 0.85;
    const end = fork.clone().add(V3(Math.cos(a) * (2.5 + r() * 0.35), 7.4 + i * 2.2, Math.sin(a) * (2.5 + r() * 0.35)));
    specs.push({ kind: 'bud', end, a });
  }
  const built = [];
  for (const s of specs) {
    pedicel(B, fork, s.end, sm, q, s.kind === 'bud' ? 0.065 : 0.085, s.kind === 'bud' ? 0.18 : 0.32);
    const out = s.end.clone().sub(fork);
    out.y = 0;
    if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
    out.normalize();
    const dir = V3(0, 1, 0).addScaledVector(out, s.kind === 'bud' ? 0.1 : 0.38).normalize();
    built.push({ ...s, dir });
  }
  const group = B.build();
  const heads = [];
  const petals = seg(q, 8, 12);
  const nu = seg(q, 5, 8);
  const nv = seg(q, 5, 8);
  for (const s of built) {
    const head = addRoseHead(group, r, mats, q, {
      pos: s.end, dir: s.dir, roll: r() * 6, baseScale: s.kind === 'bud' ? 0.8 : 0.86,
      open: s.kind === 'bud' ? 0.16 : 0.6 + r() * 0.1,
      petals, kind: s.kind, nu, nv,
    });
    heads.push(head);
  }
  return pack(group, heads, mats, sm, 2.3, 0.3, preset);
}

/* ---------------- 康乃馨 ---------------- */
function carnationPetal(o) {
  const { len, wid, teeth, amp, cup, reflex, nu, nv } = o;
  const key = ['cn', len, wid, teeth, amp, cup, reflex, nu, nv].join(',');
  return gc(key, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const baseW = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.7)), 0.5);
    const rim = smooth(0.72, 1, v);
    const scallop = Math.sin(u * Math.PI * teeth);
    const w = Math.max(0.08, baseW * (1 + rim * scallop * 0.42) + rim * amp * 0.15);
    const x = s * wid * 0.5 * w;
    const y = v * len * (1 - reflex * 0.16 * smooth(0.5, 1, v)) - rim * Math.abs(scallop) * len * 0.035;
    const z = cup * s * s * wid * 0.32 * v
      - reflex * Math.pow(smooth(0.4, 1, v), 2) * len * 0.4
      + scallop * amp * wid * rim * 0.28;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.03,
    color: (u, v, back) => {
      const k = smooth(0.02, 0.55, v);
      const c = [0.9 + 0.1 * k, 0.86 + 0.14 * k, 0.86 + 0.14 * k];
      return back ? c.map((x) => x * 0.92) : c;
    },
  }));
}
export function buildCarnation(L, r, accent, q = 1) {
  const preset = presetOf(accent, '#c4233a');
  const B = new Builder();
  const sm = greenStem(0x6d8a4a, 0.62);
  const lm = leafMat(0x7d8f62, 0.7);
  const stemLen = Math.max(16, L - 5.5);
  const nodes = Math.max(3, Math.round(stemLen / 7));
  const curve = naturalCurve(stemLen, r, { bend: 0.028, wobble: 0.01 });
  B.add(taperTube(curve, (t) => {
    const f = (t * nodes) % 1;
    const bulge = Math.exp(-((f - 0.02) ** 2) / 0.0009);
    return (0.28 - 0.1 * t) * (1 + 0.28 * bulge);
  }, seg(q, 36, 64), seg(q, 6, 8), { color: stemColor }), sm);
  const leaf = leafGeo({ len: 6.5, wid: 0.72, shape: 'strap', fold: 0.18, curve: 0.18, nu: 3, nv: seg(q, 10, 14), tone: [0.82, 0.86, 0.74] });
  for (let i = 1; i < nodes; i++) {
    const t = Math.min(0.9, i / nodes);
    const p = curve.getPointAt(t);
    for (const side of [0, Math.PI]) {
      B.add(leaf, lm, matYawPitch(p, i * 1.3 + side, 0.85 + r() * 0.2, 0, 0.85));
    }
  }
  const pm = petalMaterial(preset.color, { roughness: 0.62, sheen: 0.22, emissiveIntensity: 0.03 });
  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1);
  const group = B.build();
  const head = placeHead(group, top, dir, r() * 6, 1);
  const H = new Builder();
  const calyx = gc('cnCalyx', () => new THREE.LatheGeometry(
    [[0.35, 0], [0.7, 0.25], [0.78, 0.9], [0.55, 1.45], [0.28, 1.7]].map(([x, y]) => new THREE.Vector2(x, y)), 10,
  ));
  H.add(calyx, sm);
  const tooth = leafGeo({ len: 1.5, wid: 0.55, shape: 'lance', fold: 0.2, curve: 0.15, nu: 3, nv: 6, tone: [0.7, 0.8, 0.6] });
  for (let i = 0; i < 5; i++) H.add(tooth, lm, matYawPitch(V3(0, 1.35, 0), i * 1.2566, 0.45, 0));
  const bract = leafGeo({ len: 1.3, wid: 0.85, shape: 'lance', fold: 0.1, curve: 0.3, nu: 4, nv: 6, tone: [0.68, 0.76, 0.58] });
  for (let i = 0; i < 4; i++) H.add(bract, lm, matYawPitch(V3(0, 0.2, 0), i * 1.57 + 0.4, 1.7, 0, 1));
  const layers = q < 0.75
    ? [[6, 3.1, 2.15, 1.2, 1.0, 7, 0.16], [5, 2.3, 1.8, 0.75, 1.25, 6, 0.12], [5, 1.6, 1.4, 0.35, 1.45, 5, 0.08]]
    : [[8, 3.6, 2.55, 1.38, 0.9, 9, 0.28], [7, 3.0, 2.15, 1.0, 1.15, 8, 0.18], [6, 2.25, 1.8, 0.62, 1.38, 7, 0.12], [5, 1.55, 1.35, 0.3, 1.55, 6, 0.08]];
  layers.forEach(([n, len, wid, pitch, y, teeth, amp], li) => {
    const nu = teeth * 2;
    const nv = seg(q, 5, 7);
    const g = carnationPetal({ len, wid, teeth, amp, cup: 0.35 + li * 0.08, reflex: Math.max(0, 0.85 - li * 0.22), nu, nv });
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2 + li * 0.35 + (r() - 0.5) * 0.08;
      H.add(g, pm, matYawPitch(V3(-Math.sin(yaw) * 0.15, y, -Math.cos(yaw) * 0.15), yaw, pitch + (r() - 0.5) * 0.08, (r() - 0.5) * 0.1));
    }
  });
  commit(H, head);
  finishHead(head, 'open');
  return pack(group, [head], [pm], sm, 4, 0.28, preset);
}

/* ---------------- 雏菊 ---------------- */
function daisyDisc() {
  return gc('daisyDiscDome', () => {
    const H = 0.78;
    const R = 0.56;
    const steps = 12;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const dome = Math.sin(Math.pow(t, 0.7) * Math.PI);
      const rad = (i === 0 || i === steps) ? 0.001 : R * dome;
      pts.push(new THREE.Vector2(rad, t * H));
    }
    const g = new THREE.LatheGeometry(pts, 18);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = clamp01(y / H);
      const n = 0.94 + 0.06 * Math.sin(p.getX(i) * 22 + y * 9) * Math.sin(p.getZ(i) * 19);
      col.set([1 * n, (0.78 - k * 0.06) * n, (0.08 + k * 0.06) * n], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}
function addDaisyHead(parent, pos, face, pm, disc, sm, lm, q) {
  const head = placeBasis(parent, pos, face, V3(0, 1, 0), 1);
  const H = new Builder();
  H.add(sphereGeo(0.22, 8, 6), sm, new THREE.Matrix4().makeTranslation(0, -0.02, 0));
  const phyl = leafGeo({ len: 0.85, wid: 0.28, shape: 'lance', fold: 0.1, curve: 0.3, nu: 3, nv: 5, tone: [0.7, 0.8, 0.58] });
  const nPh = seg(q, 8, 10);
  for (let i = 0; i < nPh; i++) H.add(phyl, lm, matYawPitch(V3(0, 0.02, 0), (i / nPh) * Math.PI * 2, 1.65, 0));
  const rows = q < 0.75 ? [[16, 1.7, 0.48, 1.08]] : [[20, 1.78, 0.5, 1.1], [14, 1.38, 0.38, 1.0]];
  for (const [nP, len, wid, pitch] of rows) {
    const g = petalGeo({
      len, wid, shape: 'strap', cup: 0.12, reflex: 0.08, notch: 0.28,
      base: [1, 1, 0.98], tip: [1, 1, 1], nu: seg(q, 4, 5), nv: seg(q, 6, 8), thick: 0.03,
      key: 'daisyRay3' + len + 'x' + wid + 'q' + (q < 0.75 ? 0 : 1),
    });
    for (let i = 0; i < nP; i++) {
      const yaw = (i / nP) * Math.PI * 2 + (len < 1.5 ? 0.15 : 0);
      H.add(g, pm, matYawPitch(V3(-Math.sin(yaw) * 0.3, 0.06, -Math.cos(yaw) * 0.3), yaw, pitch, 0));
    }
  }
  H.add(daisyDisc(), disc, new THREE.Matrix4().makeTranslation(0, 0.12, 0));
  commit(H, head);
  finishHead(head, 'open');
  return head;
}
export function buildDaisy(L, r, accent, q = 1) {
  const preset = presetOf(accent, '#ffffff');
  const B = new Builder();
  const sm = greenStem(0x5f7a3c, 0.55);
  const lm = leafMat(0x4e6a34, 0.6);
  const stemLen = Math.max(12, L - 3.2);
  const curve = naturalCurve(stemLen, r, { bend: 0.085, wobble: 0.012 });
  B.add(taperTube(curve, (t) => 0.2 - 0.08 * t, seg(q, 24, 36), 6, { color: stemColor }), sm);
  const basal = leafGeo({ len: 5.5, wid: 2.1, shape: 'obovate', serr: 0.12, teeth: 6, fold: 0.12, curve: 0.2, nu: 6, nv: seg(q, 8, 12), tone: [0.8, 0.88, 0.72] });
  for (let i = 0; i < seg(q, 2, 3); i++) {
    B.add(basal, lm, matYawPitch(curve.getPointAt(0.12 + i * 0.08), i * 2.2 + r(), 1.15, 0, 0.8 + r() * 0.2));
  }
  const pm = petalMaterial(preset.color, { roughness: 0.48, sheen: 0.42, emissiveIntensity: 0.05 });
  const disc = fixedMat('disc', 0xffffff, 0.62);
  const top = curve.getPointAt(1);
  const tangent = curve.getTangentAt(1);
  const lean = top.clone();
  lean.y = 0;
  if (lean.lengthSq() < 0.04) {
    lean.set(tangent.x, 0, tangent.z);
    if (lean.lengthSq() < 1e-4) lean.set(0, 0, 1);
  }
  lean.normalize();
  const side = V3(-lean.z, 0, lean.x);
  const nHead = 2 + Math.floor(r() * 2);
  const fork = curve.getPointAt(0.88);
  const specs = [];
  for (let i = 0; i < nHead; i++) {
    const k = i - (nHead - 1) / 2;
    const lift = (Math.abs(k) < 0.2 ? 3.6 : 2.15);
    const end = fork.clone().addScaledVector(side, k * 2.35).addScaledVector(lean, 0.7).add(V3(0, lift, 0));
    pedicel(B, curve.getPointAt(0.84), end, sm, q, 0.085, 0.45);
    const face = lean.clone().multiplyScalar(0.92).addScaledVector(side, k * 0.2).add(V3(0, 0.58, 0)).normalize();
    specs.push({ end, face });
  }
  const group = B.build();
  const heads = specs.map((s) => addDaisyHead(group, s.end, s.face, pm, disc, sm, lm, q));
  return pack(group, heads, [pm], sm, 1.9, 0.2, preset);
}

/* ---------------- 鹤望兰 ---------------- */
function spatheGeo(q) {
  return gc('spatheBeak' + seg(q, 0, 1), () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const belly = Math.sin(Math.PI * Math.pow(Math.min(v, 0.999), 0.5)) * (1 - Math.pow(v, 2.15));
    const halfW = 0.28 + 2.85 * belly;
    const x = s * halfW;
    const y = v * 14.8;
    const depth = 0.4 + 2.25 * belly;
    const z = (s * s - 1) * depth * 0.9 + Math.pow(v, 1.35) * 1.7;
    out.set(x, y, z);
  }, seg(q, 8, 12), seg(q, 14, 20), {
    thickness: 0.11,
    color: (u, v, back) => {
      const edge = smooth(0.62, 0.94, Math.abs(u - 0.5) * 2) * smooth(0.06, 0.28, v);
      const body = back ? [0.32, 0.62, 0.28] : [0.42, 0.92, 0.32];
      const rim = [0.82, 0.14, 0.4];
      return [0, 1, 2].map((i) => body[i] * (1 - edge) + rim[i] * edge);
    },
  }));
}
function arrowPetal(q) {
  return gc('bopArrowSlim' + seg(q, 0, 1), () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    let w;
    if (v < 0.58) w = 0.16 + 0.06 * Math.sin(v * 14);
    else w = Math.sin(Math.PI * Math.pow((v - 0.58) / 0.42, 0.75));
    const x = s * 0.48 * Math.max(0.08, w);
    const y = v * 8.4;
    const z = -Math.abs(s) * 0.08 * w;
    out.set(x, y, z);
  }, seg(q, 4, 6), seg(q, 10, 14), {
    thickness: 0.045,
    color: (u, v, back) => {
      const c = [0.78, 0.86, 1];
      return back ? c.map((x) => x * 0.8) : c;
    },
  }));
}
export function buildBird(L, r, accent, q = 1) {
  const preset = presetOf(accent, '#2450c8');
  const B = new Builder();
  const sm = greenStem(0x6a7d48, 0.48);
  const lm = leafMat(0x3f6a34, 0.4);
  const stemLen = Math.max(28, L - 8);
  const curve = naturalCurve(stemLen, r, { bend: 0.012, wobble: 0.004 });
  B.add(taperTube(curve, (t) => 0.48 - 0.16 * t, seg(q, 24, 40), seg(q, 7, 9), { color: (t) => [0.9 - 0.08 * t, 0.95, 0.88] }), sm);
  const sheath = leafGeo({ len: 9, wid: 2.4, shape: 'lance', fold: 0.35, curve: 0.05, nu: 5, nv: seg(q, 8, 12), tone: [0.7, 0.82, 0.6] });
  B.add(sheath, lm, matYawPitch(curve.getPointAt(0.55), r() * 0.5, 0.35, 0, 1));
  const top = curve.getPointAt(1);
  const lean = top.clone();
  lean.y = 0;
  if (lean.lengthSq() < 1e-4) lean.set(0.15, 0, 1);
  lean.normalize();
  const side = V3(-lean.z, 0, lean.x);
  // 佛焰苞与直立的茎约成 90°，略抬尖，侧面能看见船形
  const forward = side.multiplyScalar(0.9).addScaledVector(lean, 0.22).setY(0.1).normalize();
  const group = B.build();
  const head = placeBasis(group, top, forward, V3(0, 1, 0), 1);
  const H = new Builder();
  H.add(spatheGeo(q), fixedMat('bract', 0xffffff, 0.48, { emissive: 0x1c3d16, emissiveIntensity: 0.22 }));
  const orange = fixedMat('sepal', 0xff6410, 0.38, { emissive: 0x6a2406, emissiveIntensity: 0.14 });
  const orangeGeo = petalGeo({
    len: 8.2, wid: 1.7, shape: 'point', cup: 0.22, reflex: 0.04, curl: 0.02,
    base: [1, 0.82, 0.62], tip: [1, 0.96, 0.88], nu: seg(q, 5, 7), nv: seg(q, 8, 12),
    key: 'bopSepFan' + seg(q, 0, 1),
  });
  for (let i = 0; i < 3; i++) {
    const spread = (i - 1) * 0.48;
    const dir = V3(Math.sin(spread) * 0.72, 0.16, 0.78 + (i === 1 ? 0.12 : 0)).normalize();
    H.add(orangeGeo, orange, matAlong(V3(spread * 0.15, 3.6, 0.55), dir, spread * 0.2, 1));
  }
  const pm = petalMaterial(preset.color, { roughness: 0.32, sheen: 0.55, emissiveIntensity: 0.06 });
  const arrow = arrowPetal(q);
  H.add(arrow, pm, matAlong(V3(-0.2, 4.6, 1.35), V3(-0.12, 0.28, 0.95).normalize(), 0.15, 1));
  H.add(arrow, pm, matAlong(V3(0.28, 5.1, 1.2), V3(0.2, 0.48, 0.85).normalize(), -0.35, 0.92));
  const anther = fixedMat('stamen', 0x1a1a1a, 0.4);
  H.add(sphereGeo(1, 6, 5), anther, matAlong(V3(0.05, 6.4, 2.1), V3(0, 0.2, 1).normalize(), 0, V3(0.07, 0.22, 0.07)));
  commit(H, head);
  finishHead(head, 'open');
  return pack(group, [head], [pm], sm, 7.5, 0.48, preset);
}

/* ---------------- 马蹄莲 ---------------- */
function callaSpathe(q) {
  const nu = seg(q, 20, 32);
  const nv = seg(q, 16, 26);
  return gc('callaScoop' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    // u=0.5 是背后的脊，尖端从这里向上卷；左右边缘转到 -Z，喇叭口朝镜头
    const ang = (u - 0.5) * Math.PI * 1.28;
    const spine = Math.cos(ang);
    const side = Math.sin(ang);
    const flare = 0.5 + Math.pow(v, 0.66) * 3.7;
    const open = 1 + 0.45 * Math.max(0, -spine) * smooth(0.15, 0.75, v);
    let x = side * flare * open;
    let z = spine * flare * 0.7;
    let y = 0.3 + v * 4.4;
    const tip = Math.pow(Math.max(0, spine), 1.7) * Math.pow(smooth(0.4, 1, v), 1.25);
    y += tip * 4.8;
    z += tip * 1.9;
    const lip = smooth(0.2, 0.9, v) * smooth(-0.15, 0.8, -spine);
    z -= lip * 2.05;
    y += lip * 0.15;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.22,
    color: (u, v, back) => {
      const throat = 1 - smooth(0.0, 0.46, v);
      const body = back ? 0.52 : 0.94;
      let light = body + throat * (1 - body) * (back ? 0.4 : 1);
      light -= smooth(0.7, 1, v) * (back ? 0.1 : 0.08);
      const rim = smooth(0.62, 0.96, Math.abs(u - 0.5) * 2) * smooth(0.28, 0.8, v);
      light = Math.min(1, light + rim * (back ? 0.04 : 0.1));
      const rib = Math.pow(Math.max(0, Math.cos(u * Math.PI * 2)), 10);
      if (!back) light = Math.min(1, light + rib * 0.025 * (1 - throat * 0.5));
      const c = Math.max(0, light);
      return [c, c, Math.min(1, c * (0.985 + throat * 0.015))];
    },
  }));
}
function callaSpadix(q) {
  const len = 6.8;
  return gc('callaSpadix2' + seg(q, 0, 1), () => {
    const steps = seg(q, 12, 16);
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const belly = Math.sin(Math.PI * Math.pow(t, 0.55));
      const ring = 1 + 0.2 * Math.sin(t * Math.PI * 8);
      const rad = (0.11 + 0.4 * belly * (1 - 0.22 * Math.pow(t, 2))) * ring;
      pts.push(new THREE.Vector2(Math.max(0.04, rad), t * len));
    }
    const g = new THREE.LatheGeometry(pts, seg(q, 12, 20));
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const ang = Math.atan2(z, x);
      const n = Math.sin(ang * 4 + y * 2.2);
      const f = 1 + n * 0.16;
      const bow = (y / len) * 0.45;
      p.setXYZ(i, x * f, y, z * f - bow);
      const k = 0.92 + 0.08 * (0.5 + 0.5 * n);
      col.set([1 * k, 0.86 * k, 0.32 * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}
export function buildCalla(L, r, accent, q = 1) {
  const preset = presetOf(accent, '#f6f3ee');
  const B = new Builder();
  const sm = greenStem(0x6d9a46, 0.34);
  const stemLen = Math.max(22, L - 7);
  const curve = naturalCurve(stemLen, r, { bend: 0.055, wobble: 0.008 });
  B.add(taperTube(curve, (t) => 0.46 - 0.14 * t, seg(q, 26, 42), seg(q, 8, 10), { color: stemColor }), sm);
  const top = curve.getPointAt(1);
  const tangent = curve.getTangentAt(1);
  const lean = top.clone();
  lean.y = 0;
  if (lean.lengthSq() < 0.16) {
    lean.set(tangent.x, 0, tangent.z);
    if (lean.lengthSq() < 1e-4) lean.set(0, 0, 1);
  }
  lean.normalize();
  // 花轴基本朝上。局部 +Z 背对镜头，局部 -Z（喇叭口）水平朝向茎的弯曲，转茎后正对相机
  const forward = V3(0, 1, 0).addScaledVector(lean, 0.18).normalize();
  const upHint = lean.clone().multiplyScalar(-1);
  const pm = petalMaterial(preset.color, { roughness: 0.26, sheen: 0.92, sheenRoughness: 0.32, emissiveIntensity: 0.05 });
  const group = B.build();
  const head = placeBasis(group, top, forward, upHint, 1);
  const H = new Builder();
  H.add(callaSpathe(q), pm);
  const spadix = fixedMat('spadix', 0xffd24a, 0.38, { emissive: 0xe0a020, emissiveIntensity: 0.5 });
  H.add(callaSpadix(q), spadix, new THREE.Matrix4().makeTranslation(0, 0.55, -0.45));
  commit(H, head);
  finishHead(head, 'open');
  return pack(group, [head], [pm], sm, 4.2, 0.46, preset);
}

/* ---------------- 注册与构建 ---------------- */
export const ROSE_PALETTE = [
  { id: 'red', name: '红色', color: '#9e1b2c' },
  { id: 'pink', name: '粉色', color: '#e8879a' },
  { id: 'champagne', name: '香槟', color: '#f3c9c0' },
  { id: 'white', name: '白色', color: '#f7f4ef' },
  { id: 'yellow', name: '黄色', color: '#e6b85c' },
  { id: 'orange', name: '橙色', color: '#d96a3a' },
  { id: 'purple', name: '紫色', color: '#8a5aa0' },
  { id: 'bicolour', name: '双色', color: '#c8334a', color2: '#f1e7d2' },
];
const ROSE_COLORS = ROSE_PALETTE.filter((p) => !p.color2).map((p) => p.color);

function presetOf(accent, fallback) {
  if (accent && typeof accent === 'object' && accent.color) return accent;
  if (typeof accent === 'string') {
    const hit = ROSE_PALETTE.find((p) => p.id === accent);
    if (hit) return hit;
    return { id: 'solid', color: toHex(accent) };
  }
  return { id: 'solid', color: toHex(fallback) };
}
function pack(group, heads, mats, stemMat, headR, stemR, preset = null) {
  const accent = [...new Set(mats)];
  return { group, heads, accent, stemMat, headR, stemR, preset };
}

export const FLOWERS = {
  lily: { name: '百合', en: 'Lily', cat: 'main', defLen: 48, colors: ['#f2c84a', '#f4b6c8', '#f7f5f2'], colorNames: ['黄色', '粉色', '白色'], build: buildLily },
  mrose: { name: '多色玫瑰', en: 'Market rose', cat: 'main', defLen: 32, colors: ROSE_COLORS, colorNames: ROSE_PALETTE.filter((p) => !p.color2).map((p) => p.name), palette: ROSE_PALETTE, build: buildMarketRose },
  carnation: { name: '康乃馨', en: 'Carnation', cat: 'main', defLen: 40, colors: ['#c4233a', '#f2a0b5', '#f6f3ee', '#f0d15a', '#e87830', '#a56cb0'], colorNames: ['红色', '粉色', '白色', '黄色', '橙色', '紫色'], build: buildCarnation },
  daisy: { name: '雏菊', en: 'Daisy', cat: 'filler', defLen: 24, colors: ['#ffffff', '#f7c4d4'], colorNames: ['白色', '粉色'], build: buildDaisy },
  sprayrose: { name: '多头玫瑰', en: 'Spray rose', cat: 'main', defLen: 38, colors: ROSE_COLORS, colorNames: ROSE_PALETTE.filter((p) => !p.color2).map((p) => p.name), palette: ROSE_PALETTE, build: buildSprayRose },
  bird: { name: '鹤望兰', en: 'Bird of paradise', cat: 'line', defLen: 68, colors: ['#2450c8', '#148a78', '#7a3cae'], colorNames: ['蓝色', '青色', '紫色'], build: buildBird },
  calla: {
    name: '马蹄莲', en: 'Calla lily', cat: 'main', defLen: 52,
    colors: ['#f6f3ee', '#f2d056', '#f0a0c0', '#8e5aaf', '#7a1e3a'],
    colorNames: ['白色', '黄色', '粉色', '紫色', '酒红'],
    build: buildCalla,
  },
};

let QUALITY = 1;
export function setFlowerQuality(q) {
  const ch = q !== QUALITY;
  QUALITY = q;
  return ch;
}
export const QUALITY_TYPES = new Set(Object.keys(FLOWERS));

function resolveAccent(def, color) {
  if (def.palette) {
    if (color && typeof color === 'object' && color.color) return color;
    if (typeof color === 'string') {
      const hit = def.palette.find((p) => p.id === color || p.color.toLowerCase() === color.toLowerCase());
      if (hit) return hit;
    }
    if (color == null || color === '') return def.palette[0];
    return { id: 'custom', name: '自定义', color: toHex(color) };
  }
  if (color && typeof color === 'object' && color.color) return color;
  return { id: 'solid', name: '', color: toHex(color || def.colors[0]) };
}

/** 与 buildPlant(type, length, seed, color) 相同；画质走 setFlowerQuality */
export function buildFlower(type, length, seed, color) {
  const def = FLOWERS[type];
  if (!def) throw new Error('未知花材: ' + type);
  const preset = resolveAccent(def, color);
  const built = def.build(length, rng((seed ?? 1) >>> 0), preset, QUALITY);
  const g = built.group;
  const accent = built.accent;
  g.userData = {
    head: new THREE.Vector3(),
    headR: built.headR,
    headR0: built.headR,
    stemR: built.stemR,
    stemMat: built.stemMat,
    accent,
    heads: built.heads,
    headScale: 1,
    headColor: toHex(preset.color),
    preset: preset.color2 ? preset.id : null,
    type,
    length,
    seed: (seed ?? 1) >>> 0,
    height: 0,
    bbox: null,
  };
  claim(g);
  syncHeadPoint(g);
  measurePlant(g);
  return g;
}

export function flowerCatalog() {
  return Object.entries(FLOWERS).map(([id, d]) => ({
    id,
    name: d.name,
    en: d.en,
    cat: d.cat,
    defLen: d.defLen,
    colors: [...d.colors],
    colorNames: d.colorNames ? [...d.colorNames] : d.colors.map(() => ''),
    palette: d.palette ? d.palette.map((p) => ({ ...p })) : null,
  }));
}

export function toHex(color) {
  return '#' + new THREE.Color(color).getHexString();
}

function syncHeadPoint(group) {
  const heads = group.userData.heads;
  if (!heads?.length) return;
  group.updateWorldMatrix(true, true);
  const acc = new THREE.Vector3();
  let n = 0;
  let best = null;
  let bestY = -Infinity;
  for (const h of heads) {
    const c = (h.userData.localCenter || new THREE.Vector3(0, 1, 0)).clone();
    h.localToWorld(c);
    group.worldToLocal(c);
    if (h.userData.kind !== 'bud') { acc.add(c); n++; }
    if (c.y > bestY) { bestY = c.y; best = c.clone(); }
  }
  if (!group.userData.head) group.userData.head = new THREE.Vector3();
  if (n) group.userData.head.copy(acc.multiplyScalar(1 / n));
  else if (best) group.userData.head.copy(best);
}

const _measureM = new THREE.Matrix4();
const _measureB = new THREE.Box3();
/** 茎局部坐标系里的包围盒（厘米）。移动或旋转整枝不会改变 height。 */
export function measurePlant(group) {
  group.updateWorldMatrix(true, true);
  const inv = _measureM.copy(group.matrixWorld).invert();
  const box = new THREE.Box3();
  group.traverse((o) => {
    const geo = o.geometry;
    if (!geo?.attributes?.position) return;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (o.isInstancedMesh) {
      const inst = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, inst);
        inst.premultiply(o.matrixWorld).premultiply(inv);
        _measureB.copy(geo.boundingBox).applyMatrix4(inst);
        box.union(_measureB);
      }
    } else {
      const m = o.matrixWorld.clone().premultiply(inv);
      _measureB.copy(geo.boundingBox).applyMatrix4(m);
      box.union(_measureB);
    }
  });
  const round = (n) => Math.round(n * 1000) / 1000;
  if (box.isEmpty()) {
    group.userData.bbox = { min: [0, 0, 0], max: [0, 0, 0] };
    group.userData.height = 0;
    return box;
  }
  group.userData.bbox = {
    min: [round(box.min.x), round(box.min.y), round(box.min.z)],
    max: [round(box.max.x), round(box.max.y), round(box.max.z)],
  };
  group.userData.height = round(box.max.y - box.min.y);
  return box;
}

export function setHeadScale(group, s) {
  if (!group?.userData) throw new Error('setHeadScale: 不是花枝');
  let scale = Number(s);
  if (!Number.isFinite(scale)) scale = 1;
  scale = Math.min(HEAD_SCALE_MAX, Math.max(HEAD_SCALE_MIN, scale));
  if (Array.isArray(group.userData.heads) && group.userData.heads.length) {
    for (const h of group.userData.heads) {
      h.scale.setScalar((h.userData.baseScale ?? 1) * scale);
    }
    if (group.userData.headR0 != null) group.userData.headR = group.userData.headR0 * scale;
    syncHeadPoint(group);
  } else {
    adaptLegacyPlant(group);
    applyLegacyScale(group, scale);
  }
  group.userData.headScale = scale;
  measurePlant(group);
  return scale;
}

export function setHeadColor(group, color) {
  if (!group?.userData) throw new Error('setHeadColor: 不是花枝');
  const hex = toHex(color);
  for (const m of group.userData.accent || []) {
    if (m?.userData?.role && m.userData.role !== 'petal') continue;
    paintPetal(m, hex);
  }
  group.userData.headColor = hex;
  group.userData.preset = null;
  return hex;
}

export function serializeStem(group) {
  const u = group?.userData || {};
  const bbox = u.bbox && Array.isArray(u.bbox.min) && Array.isArray(u.bbox.max)
    ? { min: [...u.bbox.min], max: [...u.bbox.max] }
    : null;
  return {
    type: typeof u.type === 'string' ? u.type : null,
    headScale: typeof u.headScale === 'number' ? u.headScale : 1,
    headColor: typeof u.headColor === 'string' ? u.headColor : null,
    preset: typeof u.preset === 'string' ? u.preset : null,
    petalColors: (u.accent || []).map((m) => toHex(m.color)),
    height: typeof u.height === 'number' ? u.height : null,
    bbox,
  };
}

export function applyStemState(group, state) {
  if (!state || typeof state !== 'object') return group;
  const accents = group.userData?.accent || [];
  if (Array.isArray(state.petalColors) && state.petalColors.length && accents.length) {
    state.petalColors.forEach((hex, i) => {
      if (accents[i] && hex) paintPetal(accents[i], hex);
    });
    group.userData.headColor = state.headColor ? toHex(state.headColor) : toHex(state.petalColors[0]);
    group.userData.preset = typeof state.preset === 'string' ? state.preset : null;
  } else if (state.headColor) {
    setHeadColor(group, state.headColor);
  }
  if (state.headScale != null) setHeadScale(group, state.headScale);
  return group;
}

export function disposeFlower(group) {
  if (!group) return;
  const seen = new Set();
  group.traverse((o) => {
    if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose();
    if (o.geometry && ownedGeo.has(o.geometry)) {
      o.geometry.dispose();
      ownedGeo.delete(o.geometry);
    }
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      if (!m || seen.has(m) || !m.userData?.owned) continue;
      seen.add(m);
      m.dispose();
      m.userData.disposed = true;
    }
  });
  group.userData.disposed = true;
}

export function countTriangles(root) {
  let n = 0;
  root.traverse((o) => {
    const g = o.geometry;
    if (!g) return;
    const c = o.isInstancedMesh ? o.count : 1;
    if (g.index) n += (g.index.count / 3) * c;
    else if (g.attributes.position) n += (g.attributes.position.count / 3) * c;
  });
  return Math.round(n);
}

/* ---------------- 旧花材适配 ----------------
 * plants.js 把花瓣烤进网格。这里按连通块把花瓣分成花头，
 * 绕每朵花与茎的连接处缩放。只动 accent 材质上的顶点，茎网格原样保留。
 * 实例化的小花（绣球、满天星）整团绕 userData.head 缩放。
 */
const LEGACY_GAP = 0.2;

function componentsOf(geometry) {
  const n = geometry.attributes.position.count;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (a) => {
    let r = a;
    while (parent[r] !== r) r = parent[r];
    let x = a;
    while (parent[x] !== r) { const next = parent[x]; parent[x] = r; x = next; }
    return r;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const idx = geometry.index;
  if (idx) {
    const a = idx.array;
    for (let i = 0; i < a.length; i += 3) { union(a[i], a[i + 1]); union(a[i], a[i + 2]); }
  } else {
    for (let i = 0; i < n; i += 3) { union(i, i + 1); union(i, i + 2); }
  }
  const map = new Map();
  const compIndex = new Int32Array(n);
  let ccount = 0;
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let id = map.get(r);
    if (id === undefined) { id = ccount++; map.set(r, id); }
    compIndex[i] = id;
  }
  return { compIndex, ccount };
}

function clusterAccentGeometry(geometry, stemSamples) {
  const pos = geometry.attributes.position;
  const n = pos.count;
  const arr = pos.array;
  const { compIndex, ccount } = componentsOf(geometry);
  const assign = new Int32Array(n);
  if (ccount > 900 || ccount < 1) {
    const c = new THREE.Vector3();
    for (let i = 0; i < n; i++) c.add(V3(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]));
    c.multiplyScalar(1 / Math.max(1, n));
    return { assign, clusters: [{ centroid: c, attachment: nearestAttachment(arr, assign, 0, stemSamples, c), n }] };
  }
  const min = Array.from({ length: ccount }, () => V3(Infinity, Infinity, Infinity));
  const max = Array.from({ length: ccount }, () => V3(-Infinity, -Infinity, -Infinity));
  for (let i = 0; i < n; i++) {
    const c = compIndex[i];
    const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
    const a = min[c], b = max[c];
    if (x < a.x) a.x = x; if (y < a.y) a.y = y; if (z < a.z) a.z = z;
    if (x > b.x) b.x = x; if (y > b.y) b.y = y; if (z > b.z) b.z = z;
  }
  const parent = new Int32Array(ccount);
  for (let i = 0; i < ccount; i++) parent[i] = i;
  const find = (a) => {
    let r = a;
    while (parent[r] !== r) r = parent[r];
    let x = a;
    while (parent[x] !== r) { const next = parent[x]; parent[x] = r; x = next; }
    return r;
  };
  const gap = (i, j) => {
    const dx = Math.max(0, Math.max(min[i].x - max[j].x, min[j].x - max[i].x));
    const dy = Math.max(0, Math.max(min[i].y - max[j].y, min[j].y - max[i].y));
    const dz = Math.max(0, Math.max(min[i].z - max[j].z, min[j].z - max[i].z));
    return Math.hypot(dx, dy, dz);
  };
  for (let i = 0; i < ccount; i++) for (let j = i + 1; j < ccount; j++) {
    if (gap(i, j) <= LEGACY_GAP) {
      const a = find(i), b = find(j);
      if (a !== b) parent[b] = a;
    }
  }
  const rootId = new Map();
  const clusters = [];
  const compCluster = new Int32Array(ccount);
  for (let i = 0; i < ccount; i++) {
    const r = find(i);
    let id = rootId.get(r);
    if (id === undefined) {
      id = clusters.length;
      rootId.set(r, id);
      clusters.push({ sx: 0, sy: 0, sz: 0, n: 0 });
    }
    compCluster[i] = id;
  }
  for (let i = 0; i < n; i++) {
    const id = compCluster[compIndex[i]];
    assign[i] = id;
    const cl = clusters[id];
    cl.sx += arr[i * 3]; cl.sy += arr[i * 3 + 1]; cl.sz += arr[i * 3 + 2]; cl.n++;
  }
  for (let id = 0; id < clusters.length; id++) {
    const cl = clusters[id];
    cl.centroid = V3(cl.sx / cl.n, cl.sy / cl.n, cl.sz / cl.n);
    cl.attachment = nearestAttachment(arr, assign, id, stemSamples, cl.centroid);
  }
  return { assign, clusters };
}

function nearestAttachment(arr, assign, id, stemSamples, centroid) {
  const n = assign.length;
  const step = Math.max(1, Math.floor(n / 280));
  const best = [];
  for (let i = 0; i < n; i += step) {
    if (assign[i] !== id) continue;
    const p = V3(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]);
    let d = centroid.distanceToSquared(p);
    if (stemSamples.length) {
      d = Infinity;
      for (let s = 0; s < stemSamples.length; s++) {
        const dd = p.distanceToSquared(stemSamples[s]);
        if (dd < d) d = dd;
      }
    }
    best.push({ p, d });
  }
  if (!best.length) return centroid.clone();
  best.sort((a, b) => a.d - b.d);
  const k = Math.max(1, Math.min(6, best.length));
  const a = new THREE.Vector3();
  for (let i = 0; i < k; i++) a.add(best[i].p);
  return a.multiplyScalar(1 / k);
}

function sampleStem(group) {
  const stemMat = group.userData.stemMat;
  const out = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material !== stemMat) return;
    const a = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(a.count / 90));
    for (let i = 0; i < a.count; i += step) out.push(V3(a.getX(i), a.getY(i), a.getZ(i)));
  });
  return out;
}

export function adaptLegacyPlant(group) {
  if (!group?.userData) return group;
  if (Array.isArray(group.userData.heads) && group.userData.heads.length) return group;
  if (group.userData._legacy) return group;
  const accents = new Set(group.userData.accent || []);
  const stemSamples = sampleStem(group);
  const parts = [];
  const clusters = [];
  group.traverse((o) => {
    if (!accents.has(o.material)) return;
    if (o.isInstancedMesh) {
      const matrices = [];
      const m = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); matrices.push(m.clone()); }
      parts.push({
        kind: 'inst', mesh: o, matrices,
        attachment: (group.userData.head || new THREE.Vector3()).clone(),
      });
    } else if (o.isMesh && o.geometry?.attributes?.position) {
      const clustered = clusterAccentGeometry(o.geometry, stemSamples);
      const base = clusters.length;
      const assign = clustered.assign;
      for (let i = 0; i < assign.length; i++) assign[i] += base;
      clusters.push(...clustered.clusters);
      parts.push({
        kind: 'mesh', mesh: o,
        orig: new Float32Array(o.geometry.attributes.position.array),
        assign,
      });
      ownedGeo.add(o.geometry);
    }
  });
  let primary = 0;
  const head0 = group.userData.head?.clone?.() || new THREE.Vector3();
  if (clusters.length) {
    let best = Infinity;
    clusters.forEach((cl, i) => {
      const d = cl.centroid.distanceToSquared(head0);
      if (d < best) { best = d; primary = i; }
    });
  }
  group.userData._legacy = { parts, clusters, primary };
  group.userData._head0 = head0.clone();
  if (group.userData.headScale == null) group.userData.headScale = 1;
  if (group.userData.headR0 == null) group.userData.headR0 = group.userData.headR ?? 1;
  if (!group.userData.headColor && group.userData.accent?.[0]?.color) {
    group.userData.headColor = toHex(group.userData.accent[0].color);
  }
  group.userData.legacyClusters = clusters.length;
  group.traverse((o) => {
    if (o.geometry && !o.isInstancedMesh) ownedGeo.add(o.geometry);
  });
  if (group.userData.headScale == null) group.userData.headScale = 1;
  measurePlant(group);
  return group;
}

function applyLegacyScale(group, scale) {
  const rec = group.userData._legacy;
  if (!rec) return;
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const m = new THREE.Matrix4();
  for (const part of rec.parts) {
    if (part.kind === 'mesh') {
      const arr = part.mesh.geometry.attributes.position.array;
      const orig = part.orig;
      const assign = part.assign;
      if (scale === 1) arr.set(orig);
      else {
        for (let i = 0; i < assign.length; i++) {
          const a = rec.clusters[assign[i]].attachment;
          const i3 = i * 3;
          arr[i3] = a.x + (orig[i3] - a.x) * scale;
          arr[i3 + 1] = a.y + (orig[i3 + 1] - a.y) * scale;
          arr[i3 + 2] = a.z + (orig[i3 + 2] - a.z) * scale;
        }
      }
      part.mesh.geometry.attributes.position.needsUpdate = true;
      part.mesh.geometry.boundingBox = null;
      part.mesh.geometry.boundingSphere = null;
      part.mesh.geometry.computeBoundingBox();
      part.mesh.geometry.computeBoundingSphere();
    } else if (part.kind === 'inst') {
      const a = part.attachment;
      for (let i = 0; i < part.matrices.length; i++) {
        if (scale === 1) part.mesh.setMatrixAt(i, part.matrices[i]);
        else {
          part.matrices[i].decompose(v, q, sc);
          v.sub(a).multiplyScalar(scale).add(a);
          sc.multiplyScalar(scale);
          part.mesh.setMatrixAt(i, m.compose(v, q, sc));
        }
      }
      part.mesh.instanceMatrix.needsUpdate = true;
      if (typeof part.mesh.computeBoundingSphere === 'function') part.mesh.computeBoundingSphere();
    }
  }
  if (group.userData.headR0 != null) group.userData.headR = group.userData.headR0 * scale;
  if (rec.clusters.length && group.userData._head0 && group.userData.head) {
    const a = rec.clusters[rec.primary].attachment;
    group.userData.head.copy(group.userData._head0).sub(a).multiplyScalar(scale).add(a);
  }
}

export const buildRose = buildMarketRose;
export const buildCarnationFlower = buildCarnation;
export const buildBirdOfParadise = buildBird;
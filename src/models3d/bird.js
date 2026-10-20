// 真 3D 鹤望兰（Strelitzia reginae 切花）。单位厘米。
// 茎粗而直；茎顶一枚横伸的船形绿苞，唇缘紫红；苞上立橙色萼片，
// 两枚蓝色花瓣并成箭头（鸟喙），侧面看成鸟头。换色只改蓝色花瓣。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, rng, smooth, V3 } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const cache = new Map();
const geo = (key, fn) => cache.get(key) || (cache.set(key, fn()), cache.get(key));
const seg = (scale, base, min = 4) => Math.max(min, Math.round(base * scale));

const bractMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.62,
  sheen: 0.1,
  sheenRoughness: 0.62,
  sheenColor: new THREE.Color(0xc5d4b4),
  emissive: new THREE.Color(0x14340f),
  emissiveIntensity: 0.02,
});
bractMat.userData.role = 'bract';
bractMat.userData.shared = true;
applyOrganMaps(bractMat, 'leaf', 0.55);

const sepalMat = new THREE.MeshPhysicalMaterial({
  color: 0xff7424,
  vertexColors: true,
  roughness: 0.52,
  sheen: 0.16,
  sheenRoughness: 0.55,
  sheenColor: new THREE.Color(0xffc8a4),
  emissive: new THREE.Color(0xc24a0c),
  emissiveIntensity: 0.03,
});
sepalMat.userData.role = 'sepal';
sepalMat.userData.shared = true;
applyOrganMaps(sepalMat, 'petal', 0.38);
addBacklight(sepalMat, 0.16);
addPaleMix(sepalMat);

const stamenMat = new THREE.MeshStandardMaterial({
  color: 0x161820,
  roughness: 0.48,
  metalness: 0.04,
});
stamenMat.userData.role = 'stamen';
stamenMat.userData.shared = true;

const stemMat = new THREE.MeshStandardMaterial({
  color: 0x3d6b34,
  vertexColors: true,
  roughness: 0.42,
});
stemMat.userData.role = 'stem';
stemMat.userData.shared = true;

// 颈弯：茎端切线先微微前倾，再沿圆弧转到约 85°（相对直立茎），苞身随之近乎横伸。
const NECK_LEAN = 0.22;
const NECK_ARC = 1.26;
const NECK_R = 3.35;
const NECK_V = 0.32;
const BEAK_LEN = 11.4;

function spatheSpine(v) {
  const phiEnd = NECK_LEAN + NECK_ARC;
  const yNeck = NECK_R * (Math.cos(NECK_LEAN) - Math.cos(phiEnd));
  const zNeck = NECK_R * (Math.sin(phiEnd) - Math.sin(NECK_LEAN));
  const tyE = Math.sin(phiEnd);
  const tzE = Math.cos(phiEnd);
  // 管口沿茎的切线退回一点，套住茎端，不留直角缝。
  const sleeve = 0.9;
  const y0 = -Math.sin(NECK_LEAN) * sleeve;
  const z0 = -Math.cos(NECK_LEAN) * sleeve;
  if (v <= NECK_V) {
    const phi = NECK_LEAN + (v / NECK_V) * NECK_ARC;
    return {
      y: y0 + NECK_R * (Math.cos(NECK_LEAN) - Math.cos(phi)),
      z: z0 + NECK_R * (Math.sin(phi) - Math.sin(NECK_LEAN)),
      ty: Math.sin(phi),
      tz: Math.cos(phi),
    };
  }
  const t = (v - NECK_V) / (1 - NECK_V);
  return {
    y: y0 + yNeck + tyE * BEAK_LEN * t,
    z: z0 + zNeck + tzE * BEAK_LEN * t,
    ty: tyE,
    tz: tzE,
  };
}

/** 船形佛焰苞。局部 +Y 向前，+Z 朝上。根部是圆管，沿圆弧长成船，尾端收尖。 */
function spatheGeo(ps) {
  const nu = seg(ps, 24, 8);
  const nv = seg(ps, 48, 16);
  return geo('bird-spathe10-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const sp = spatheSpine(v);
    const open = smooth(NECK_V, NECK_V + 0.22, v);
    const tipT = smooth(0.7, 1, v);
    const shrink = 1 - Math.pow(tipT, 1.35);
    const radW = (0.68 + open * 1.28) * shrink + 0.012;
    const radD = (0.7 + open * 1.62) * shrink + 0.012;
    const angSpan = Math.PI * (0.97 - 0.34 * open);
    const ang = Math.abs(s) * angSpan;
    const body = open * (1 - tipT);
    const rip = Math.sin(v * Math.PI * 2.5 + s * 0.9) * 0.2 * body + Math.sin(v * Math.PI * 6.5 + s * 2.1) * 0.045 * body;
    const keel = Math.sin(v * Math.PI * 2.4) * 0.07 * open * shrink;
    const x = Math.sign(s) * Math.sin(ang) * radW + Math.sin(s * Math.PI * 2) * 0.04 * open * shrink;
    const nOff = -Math.cos(ang) * radD + rip + keel * (1 - Math.abs(s));
    out.set(x, sp.y - sp.tz * nOff, sp.z + sp.ty * nOff);
  }, nu, nv, {
    thickness: 0.34,
    color: (u, v, back) => {
      const edge = Math.abs(u - 0.5) * 2;
      const rim = smooth(0.38, 0.82, edge);
      const stemG = [0.16, 0.34, 0.13];
      const leaf = back ? [0.14, 0.34, 0.11] : [0.28, 0.58, 0.18];
      const keelDark = Math.exp(-(((u - 0.5) * 3.2) ** 2)) * 0.2;
      const grown = smooth(0.1, 0.4, v);
      const shade = 0.72 + 0.28 * smooth(0.15, 0.65, v) - keelDark;
      const vein = 1 - 0.1 * Math.pow(Math.max(0, Math.cos((u - 0.5) * Math.PI * 6 + v * 4)), 4);
      const body = [0, 1, 2].map((i) => (stemG[i] * (1 - grown) + leaf[i] * grown) * shade * vein);
      const wine = [0.86, 0.05, 0.3];
      const elbow = smooth(0.05, 0.22, v) * (1 - smooth(0.36, 0.55, v));
      let k = rim * (0.35 + 0.65 * smooth(0.22, 0.7, v)) + elbow * (0.4 + 0.45 * rim);
      k = Math.min(1, k);
      if (back) k *= 0.72;
      return [0, 1, 2].map((i) => body[i] * (1 - k) + wine[i] * k);
    },
  }));
}

/** 橙色萼片：有厚度的披针片，中脉一道凹槽，边缘略卷。材质色保持 #ff7424，深浅靠顶点色。 */
function sepalGeo(ps) {
  const nu = seg(ps, 22, 7);
  const nv = seg(ps, 40, 12);
  return geo('bird-sepal7-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const edge = Math.abs(s);
    const body = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(v, 0.78) / 0.78, 0.78)), 0.7);
    const q = Math.max(0, (v - 0.68) / 0.32);
    const round = Math.sqrt(Math.max(0, 1 - q * q));
    const w = body * (v < 0.68 ? 1 : round);
    const x = s * 1.55 * w;
    const y = v * 10.6 - s * s * smooth(0.7, 1, v) * 0.36;
    const groove = Math.exp(-s * s * 14) * 0.58 * (0.5 + w);
    const crease = (Math.exp(-((s - 0.46) ** 2) * 22) + Math.exp(-((s + 0.46) ** 2) * 22)) * 0.1 * w;
    const curl = Math.pow(edge, 1.7) * 0.72 * (0.3 + 0.7 * (1 - v));
    const reflex = Math.pow(Math.max(0, v - 0.64) / 0.36, 1.35) * 0.5;
    const z = -groove + crease - curl - reflex;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.16,
    color: (u, v, back) => {
      const s = (u - 0.5) * 2;
      const edge = Math.abs(s);
      const along = smooth(0.12, 0.78, v);
      const tip = smooth(0.78, 1, v);
      const mid = Math.exp(-s * s * 11);
      let speck = 1;
      const flecks = [[-0.28, 0.34, 0.1], [0.22, 0.48, 0.08], [-0.06, 0.62, 0.06], [0.36, 0.26, 0.07], [0.08, 0.8, 0.055], [-0.4, 0.55, 0.06]];
      for (const [fs, fv, fr] of flecks) {
        const dd = ((s - fs) / fr) ** 2 + ((v - fv) / (fr * 1.7)) ** 2;
        if (dd < 1) speck -= 0.16 * (1 - dd);
      }
      let r = (0.42 + 0.58 * along - tip * 0.06 - mid * 0.1) * speck;
      let g = (0.12 + 0.82 * along + tip * 0.16 - mid * 0.28) * speck;
      let b = (0.06 + 0.22 * along + tip * 0.08) * speck;
      if (back) { r *= 0.68; g *= 0.6; b *= 0.52; }
      return paleColor([r, g, Math.min(1, b)], smooth(0.62, 0.96, edge) * (back ? 0.12 : 0.28));
    },
  }));
}

/**
 * 成对箭头花瓣。宽在 X（侧面看见整片），比萼片短而窄，带一点弧，边缘提白。
 * 不是细棍，也不是鼓起的团。
 */
function arrowGeo(ps) {
  const nu = seg(ps, 16, 6);
  const nv = seg(ps, 36, 12);
  const len = 6.9;
  return geo('bird-arrow10-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const edge = Math.abs(s);
    let half;
    if (v < 0.24) half = 0.08 + 0.38 * (v / 0.24);
    else half = Math.max(0.03, 0.46 * Math.pow(1 - (v - 0.24) / 0.76, 0.72));
    const bow = Math.sin(v * Math.PI) * 0.1;
    const trough = edge * edge * 0.22 * half;
    const camber = Math.sin(v * Math.PI) * 0.18;
    const x = s * half + bow;
    const y = v * len;
    const z = -trough + camber;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.11,
    color: (u, v, back) => {
      const edge = Math.abs(u - 0.5) * 2;
      const mid = Math.exp(-(((u - 0.5) * 3.6) ** 2));
      let k = 0.62 + 0.34 * smooth(0.12, 0.7, v) - mid * 0.14;
      if (back) k *= 0.78;
      const pale = smooth(0.22, 0.78, edge) * (back ? 0.4 : 0.92);
      return paleColor([k, k * 0.96, Math.min(1, k + 0.04)], pale);
    },
  }));
}

function antherGeo(ps) {
  const n = seg(ps, 7, 5);
  return geo('bird-anther-' + n, () => new THREE.CylinderGeometry(0.07, 0.085, 1.15, n));
}

function petalMaterial(hex) {
  const c = new THREE.Color(hex);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.44,
    sheen: 0.32,
    sheenRoughness: 0.48,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.55),
    emissive: c.clone(),
    emissiveIntensity: 0.03,
  });
  m.userData.role = 'petal';
  m.userData.owned = true;
  applyOrganMaps(m, 'petal', 0.26);
  addBacklight(m, 0.26);
  addPaleMix(m);
  return m;
}

function colorHex(color) {
  if (color && typeof color === 'object' && color.color) return color.color;
  if (typeof color === 'string') return color;
  return '#2450c8';
}

/** 局部 +Y 沿 dir，局部 +Z 尽量沿 up。用来把萼片正面、箭头侧影对准该看到的方向。 */
function matBasis(pos, dir, up, scale = 1) {
  const y = dir.clone().normalize();
  const x = new THREE.Vector3().crossVectors(up, y);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const sc = typeof scale === 'number' ? V3(scale, scale, scale) : scale;
  return new THREE.Matrix4().compose(pos, q, sc);
}

/**
 * 一朵从苞片背侧开口探出的花。
 * 萼片向后上方呈扇形（冠羽），长短错落；两片蓝色花瓣合成细长箭头，从萼片中间向前上方斜伸。
 * 局部坐标：+Y 喙尖（水平向前），+Z 朝上，-Y 朝茎（向后）。
 */
function addBloom(H, parts, o) {
  const x0 = o.x || 0;
  const sc = o.scale;
  const open = o.openness;
  let sepals = 0;
  let petals = 0;
  let stamens = 0;
  const fans = [
    { yaw: -1.28, back: 0.98, up: 0.58, len: 0.62, y: -1.25, z: -0.2 },
    { yaw: -0.58, back: 0.62, up: 1.02, len: 0.96, y: -0.2, z: 0.15 },
    { yaw: 0.06, back: 0.3, up: 1.16, len: 0.8, y: 0.65, z: 0.4 },
    { yaw: 0.66, back: 0.5, up: 0.96, len: 1.14, y: 0.15, z: 0.1 },
    { yaw: 1.22, back: 1.02, up: 0.54, len: 0.68, y: -0.95, z: -0.28 },
  ];
  const nSep = open > 0.85 ? 5 : 3;
  for (let i = 0; i < nSep; i++) {
    const f = fans[i];
    const yaw = f.yaw * (0.62 + 0.38 * open) * o.spread;
    const dir = V3(Math.sin(yaw) * 0.85, -f.back * open, f.up).normalize();
    const face = V3(Math.cos(yaw * 0.7), Math.sin(yaw) * 0.12, 0.08);
    const pos = V3(x0 + Math.sin(yaw) * 0.42 * sc, o.y + f.y * sc, o.z + (f.z || 0) * sc);
    H.add(parts.sepal, sepalMat, matBasis(pos, dir, face, V3(sc * 0.9, sc * f.len, sc)));
    sepals++;
  }
  if (open > 0.45) {
    const pair = [
      { x: -0.14, yaw: -0.042, len: 1, up: 0.6 },
      { x: 0.15, yaw: 0.048, len: 0.93, up: 0.7 },
    ];
    for (const p of pair) {
      const dir = V3(Math.sin(p.yaw), 0.92, p.up).normalize();
      H.add(parts.arrow, parts.petal, matBasis(
        V3(x0 + p.x * sc, o.y + 0.55 * sc, o.z + 1.15 * sc),
        dir,
        V3(1, 0, 0),
        V3(sc, sc * p.len, sc),
      ));
      petals++;
    }
  }
  const nAn = o.anthers || 0;
  for (let i = 0; i < nAn; i++) {
    const t = (i + 0.5) / nAn;
    H.add(parts.anther, stamenMat, matAlong(
      V3(x0 + (i - (nAn - 1) / 2) * 0.1 * sc, o.y + (0.35 + t * 0.7) * sc, o.z + (0.55 + t * 0.35) * sc),
      V3(0, 0.75, 0.66).normalize(),
      i * 0.15,
      sc * 0.62,
    ));
    stamens++;
  }
  return { sepals, petals, stamens };
}

function ridgeStem(geometry) {
  const p = geometry.attributes.position;
  const nrm = geometry.attributes.normal;
  const col = geometry.attributes.color;
  const ribs = 7;
  const amp = 0.028;
  for (let i = 0; i < p.count; i++) {
    const nx = nrm.getX(i);
    const ny = nrm.getY(i);
    const nz = nrm.getZ(i);
    if (Math.hypot(nx, nz) < 0.35) continue;
    const ang = Math.atan2(nx, nz);
    const y = p.getY(i);
    const w = Math.sin(ang * ribs + y * 0.05);
    const d = amp * w;
    p.setXYZ(i, p.getX(i) + nx * d, p.getY(i) + ny * d * 0.2, p.getZ(i) + nz * d);
    if (col && w > 0.72) {
      col.setXYZ(i, col.getX(i) * 0.9, col.getY(i) * 0.92, col.getZ(i) * 0.9);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

function placeBasis(parent, pos, forward, upHint) {
  const y = forward.clone().normalize();
  const z = upHint.clone().sub(y.clone().multiplyScalar(upHint.dot(y)));
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  const g = new THREE.Group();
  g.name = 'flowerHead';
  g.userData.role = 'head';
  g.userData.baseScale = 1;
  g.userData.attachment = [pos.x, pos.y, pos.z];
  g.position.copy(pos);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  parent.add(g);
  return g;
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
  head.userData.localCenter = box.isEmpty() ? new THREE.Vector3(0, 8, 3) : box.getCenter(new THREE.Vector3());
  const sz = box.isEmpty() ? new THREE.Vector3(6, 16, 10) : box.getSize(new THREE.Vector3());
  head.userData.localRadius = 0.5 * Math.max(sz.x, sz.y, sz.z);
}

function commit(builder, parent) {
  const tmp = builder.build();
  while (tmp.children.length) parent.add(tmp.children[0]);
}

/**
 * @param {number} length 茎长（厘米）
 * @param {() => number} random
 * @param {string} hex 蓝色花瓣颜色
 * @param {import('../model-detail.js').ModelDetail} detail
 */
function buildBird(length, random, hex, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(24, length);
  const lean = (random() - 0.5) * 0.35;
  const yaw = (random() - 0.5) * 0.16;
  const spread = 0.94 + random() * 0.1;
  const dirx = Math.sin(yaw);
  const dirz = Math.cos(yaw);
  const fwd = 0.7;
  const stem = new THREE.CatmullRomCurve3([
    V3(0, -0.45, 0),
    V3(lean * 0.12, L * 0.42, lean * 0.04),
    V3(lean * 0.28, L * 0.78, lean * 0.08),
    V3(lean * 0.4 + dirx * fwd * 0.22, L - 3.1, lean * 0.1 + dirz * fwd * 0.22),
    V3(lean * 0.5 + dirx * fwd, L - 0.15, lean * 0.12 + dirz * fwd),
  ]);
  const stemGeo = ridgeStem(taperTube(
    stem,
    (t) => 0.64 - 0.16 * t,
    seg(ps, 46, 16),
    seg(ps, 10, 6),
    {
      color: (t) => {
        if (t < 0.015) return [0.78, 0.84, 0.66];
        const k = 0.84 + 0.14 * Math.sin(t * Math.PI);
        return [0.9 * k, k, 0.84 * k];
      },
    },
  ));
  const root = new Builder();
  root.add(stemGeo, stemMat);
  const group = root.build();
  const top = stem.getPointAt(1);
  // 喙从微微前倾的茎端以圆弧转出，约与茎呈 85°，不做成直角接头。
  const forward = V3(dirx, 0, dirz).normalize();
  const head = placeBasis(group, top, forward, V3(0, 1, 0));
  const petal = petalMaterial(hex);
  const parts = {
    sepal: sepalGeo(ps),
    arrow: arrowGeo(ps),
    anther: antherGeo(ps),
    petal,
  };
  const H = new Builder();
  H.add(spatheGeo(ps), bractMat);
  const mouth = spatheSpine(0.5);
  const primary = addBloom(H, parts, {
    x: 0,
    y: mouth.y - mouth.tz * 0.2,
    z: mouth.z + mouth.ty * 0.45,
    scale: 1,
    openness: 1,
    spread,
    anthers: ps > 0.7 && ls > 0.6 ? 3 : 2,
  });
  commit(H, head);
  finishHead(head);
  const center = head.userData.localCenter.clone();
  head.localToWorld(center);
  group.worldToLocal(center);
  return {
    group,
    heads: [head],
    accent: [petal],
    stemMat,
    head: center,
    headR: head.userData.localRadius,
    stemR: 0.64,
    smallMats: [stamenMat],
    stats: {
      spathe: 1,
      sepals: primary.sepals,
      petals: primary.petals,
      stamens: primary.stamens,
      tier: detail?.tier || 'high',
    },
  };
}

export const BIRD = {
  bird: {
    name: '鹤望兰',
    tag: '精细建模',
    en: 'Bird of paradise',
    cat: 'line',
    defLen: 68,
    colors: ['#2450c8', '#148a78', '#7a3cae'],
    colorNames: ['蓝色', '青色', '紫色'],
    note: '鹤望兰切花：粗直的茎，顶端横伸一枚船形绿苞（紫红边），苞上立橙色萼片和箭头状花瓣，侧面像鸟头。换色只改花瓣（蓝 / 青 / 紫），萼片、苞片和茎不变。',
  },
};

export function buildBirdPlant(type, length, seed, color, detail) {
  const built = buildBird(length || BIRD.bird.defLen, rng((seed || 1) >>> 0), colorHex(color || BIRD.bird.colors[0]), detail);
  const g = built.group;
  g.userData = {
    head: built.head,
    headR: built.headR,
    headR0: built.headR,
    stemR: built.stemR,
    stemMat: built.stemMat,
    accent: built.accent,
    heads: built.heads,
    headScale: 1,
    headColor: '#' + new THREE.Color(colorHex(color || BIRD.bird.colors[0])).getHexString(),
    type,
    length: length || BIRD.bird.defLen,
    seed: (seed || 1) >>> 0,
    stats: built.stats,
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && built.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}

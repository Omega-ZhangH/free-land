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
  roughness: 0.46,
  sheen: 0.28,
  sheenRoughness: 0.5,
  sheenColor: new THREE.Color(0xd5e4c4),
  emissive: new THREE.Color(0x14340f),
  emissiveIntensity: 0.05,
});
bractMat.userData.role = 'bract';
bractMat.userData.shared = true;
applyOrganMaps(bractMat, 'leaf', 0.32);

const sheathMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.5,
});
sheathMat.userData.role = 'sheath';
sheathMat.userData.shared = true;
applyOrganMaps(sheathMat, 'leaf', 0.25);

const sepalMat = new THREE.MeshPhysicalMaterial({
  color: 0xff7424,
  vertexColors: true,
  roughness: 0.4,
  sheen: 0.32,
  sheenRoughness: 0.48,
  sheenColor: new THREE.Color(0xffc8a4),
  emissive: new THREE.Color(0xc24a0c),
  emissiveIntensity: 0.1,
});
sepalMat.userData.role = 'sepal';
sepalMat.userData.shared = true;
applyOrganMaps(sepalMat, 'petal', 0.22);
addBacklight(sepalMat, 0.2);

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

/** 船形佛焰苞：局部 +Y 沿水平喙尖，+Z 朝上（背侧开口）。船体基本水平，尖端略上翘，唇缘紫红。 */
function spatheGeo(ps) {
  const nu = seg(ps, 24, 8);
  const nv = seg(ps, 44, 14);
  const len = 16.8;
  return geo('bird-spathe5-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const open = Math.sin(Math.PI * Math.min(v, 0.999));
    const pointed = Math.pow(1 - v, 0.42);
    const base = smooth(0.02, 0.16, v);
    const belly = open * Math.pow(pointed, 0.55) * (0.42 + 0.58 * base);
    const halfW = 0.18 + 2.15 * belly;
    const depth = 0.06 + 1.85 * belly;
    const bowl = Math.pow(Math.max(0, 1 - s * s), 0.78);
    const lip = smooth(0.72, 1, Math.abs(s));
    const tipUp = Math.pow(v, 2.6) * 0.65;
    const x = s * halfW * (1 + lip * 0.05);
    const y = v * len;
    const z = 0.22 + tipUp - bowl * depth + lip * 0.12;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.14,
    color: (u, v, back) => {
      const edge = Math.abs(u - 0.5) * 2;
      const rim = smooth(0.72, 0.98, edge);
      const along = smooth(0.05, 0.32, v) * (1 - smooth(0.88, 1, v) * 0.25);
      const beak = smooth(0.78, 1, v) * 0.45;
      let k = Math.min(1, rim * (0.4 + 0.6 * along) + beak * (1 - rim * 0.45));
      if (back) k *= 0.75;
      const vein = 1 - 0.05 * Math.pow(Math.max(0, Math.cos((u - 0.5) * Math.PI * 2)), 6) * (back ? 0.4 : 1);
      const shade = (0.92 + 0.08 * smooth(0.2, 0.75, v)) * vein;
      const body = back
        ? [0.24 * shade, 0.46 * shade, 0.16 * shade]
        : [0.46 * shade, 0.78 * shade, 0.28 * shade];
      const wine = [0.72, 0.1, 0.36];
      return [0, 1, 2].map((i) => body[i] * (1 - k) + wine[i] * k);
    },
  }));
}

/** 茎和苞片交接的短鞘：沿局部 -Z（顺着直立的茎）包一小段，拐角留在外面。 */
function sheathGeo(ps) {
  const nu = seg(ps, 16, 6);
  const nv = seg(ps, 10, 4);
  return geo('bird-sheath5-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const ang = Math.PI * 0.35 + u * Math.PI * 1.7;
    const flare = 1 + 0.55 * (1 - v);
    const r = 0.72 * flare;
    out.set(Math.cos(ang) * r, Math.sin(ang) * r * 0.55 + 0.15 * (1 - v), 0.05 - v * 3.1);
  }, nu, nv, {
    thickness: 0.08,
    color: (u, v, back) => {
      const k = back ? 0.85 : 1;
      const fade = 0.78 + 0.22 * (1 - v);
      return [0.3 * k * fade, 0.55 * k * fade, 0.22 * k * fade];
    },
  }));
}

/** 橙色萼片：局部 +Y 为尖，披针形，中脉一条浅脊。 */
function sepalGeo(ps) {
  const nu = seg(ps, 14, 5);
  const nv = seg(ps, 26, 8);
  return geo('bird-sepal5-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const body = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(v, 0.82) / 0.82, 0.85)), 0.8);
    const q = Math.max(0, (v - 0.72) / 0.28);
    const round = Math.sqrt(Math.max(0, 1 - q * q));
    const w = body * (v < 0.72 ? 1 : round);
    const x = s * 1.35 * w;
    const y = v * 10.6 - s * s * smooth(0.75, 1, v) * 0.2;
    const cup = -s * s * 0.22 * w;
    const vein = Math.exp(-s * s * 18) * 0.04 * (0.3 + w);
    const reflex = Math.pow(Math.max(0, v - 0.7) / 0.3, 1.6) * 0.28;
    const z = cup + vein - reflex;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.05,
    color: (u, v, back) => {
      const vein = Math.exp(-(((u - 0.5) * 6.5) ** 2));
      const base = 1 - smooth(0, 0.42, v);
      const tip = smooth(0.72, 1, v);
      let r = 1 - tip * 0.06;
      let g = 0.58 + base * 0.4 - vein * 0.1;
      let b = 0.5 + base * 0.28;
      if (back) { r *= 0.84; g *= 0.78; b *= 0.72; }
      return [r, g, b];
    },
  }));
}

/**
 * 细长箭头花瓣。两片合在一起：局部 +Y 指向锐尖，宽画在 X
 * （matBasis 把 X 放进侧面，侧面才看得到整支）。比萼片短、窄，不要鼓成团。
 * 只在爪根提一点白，箭身保持所选的蓝 / 青 / 紫。
 */
function arrowGeo(ps) {
  const nu = seg(ps, 10, 4);
  const nv = seg(ps, 28, 10);
  const len = 6.7;
  return geo('bird-arrow8-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    let half;
    if (v < 0.16) half = 0.03 + 0.16 * (v / 0.16);
    else half = Math.max(0.012, 0.19 * (1 - (v - 0.16) / 0.84));
    const x = s * half;
    const y = v * len;
    const z = -Math.abs(s) * 0.015 * half;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.04,
    color: (u, v, back) => {
      const mid = Math.exp(-(((u - 0.5) * 5) ** 2));
      const claw = 1 - smooth(0.02, 0.16, v);
      let k = 0.94 + 0.06 * smooth(0.2, 0.85, v) - mid * 0.06;
      if (back) k *= 0.86;
      return paleColor([k, k, Math.min(1, k + 0.02)], claw * (back ? 0.08 : 0.16));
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
    roughness: 0.36,
    sheen: 0.48,
    sheenRoughness: 0.4,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.4),
    emissive: c.clone(),
    emissiveIntensity: 0.08,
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
    { yaw: -1.12, back: 0.82, up: 0.78, len: 0.72, y: -0.7 },
    { yaw: -0.52, back: 0.58, up: 1.02, len: 0.98, y: 0.15 },
    { yaw: -0.02, back: 0.36, up: 1.12, len: 0.86, y: 0.55 },
    { yaw: 0.5, back: 0.52, up: 0.98, len: 1.12, y: 0.25 },
    { yaw: 1.08, back: 0.88, up: 0.74, len: 0.66, y: -0.45 },
  ];
  const nSep = open > 0.85 ? 5 : 3;
  for (let i = 0; i < nSep; i++) {
    const f = fans[i];
    const yaw = f.yaw * (0.55 + 0.45 * open) * o.spread;
    const dir = V3(Math.sin(yaw) * 0.72, -f.back * open, f.up).normalize();
    const face = V3(Math.cos(yaw * 0.55), Math.sin(yaw) * 0.08, 0.04);
    const pos = V3(x0 + Math.sin(yaw) * 0.12 * sc, o.y + f.y * sc, o.z);
    H.add(parts.sepal, sepalMat, matBasis(pos, dir, face, V3(sc * 0.92, sc * f.len, sc)));
    sepals++;
  }
  if (open > 0.45) {
    // 两片贴在一起，都指向前上方，宽面留在侧面，所以是细箭头而不是团块。
    const pair = [
      { x: -0.015, yaw: -0.015, len: 1, up: 0.68 },
      { x: 0.015, yaw: 0.02, len: 0.97, up: 0.66 },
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
  const stem = new THREE.CatmullRomCurve3([
    V3(0, -0.45, 0),
    V3(lean * 0.15, L * 0.34, lean * 0.05),
    V3(lean * 0.55, L * 0.68, lean * 0.12),
    V3(lean, L - 1.1, lean * 0.2),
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
  // 喙水平横伸，和直立的茎成拐角，不往下垂。
  const forward = V3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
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
  H.add(sheathGeo(ps), sheathMat);
  // 一朵从船的中后段、背侧开口里冒出来：冠羽在后上方，箭头伸向前上方。
  const primary = addBloom(H, parts, {
    x: 0, y: 6.4, z: 0.85, scale: 1, openness: 1, spread,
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

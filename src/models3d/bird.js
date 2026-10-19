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

/** 船形佛焰苞：局部 +Y 指向喙尖，+Z 朝上（开口）。厚约 1.6 mm，唇缘紫红。 */
function spatheGeo(ps) {
  const nu = seg(ps, 22, 8);
  const nv = seg(ps, 40, 12);
  const len = 17.6;
  return geo('bird-spathe-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const open = Math.sin(Math.PI * Math.pow(Math.min(v, 0.999), 0.45));
    const tip = Math.pow(1 - v, 0.62);
    const base = smooth(0, 0.1, v);
    const belly = open * tip * (0.28 + 0.72 * base);
    const halfW = 0.38 * (1 - smooth(0.02, 0.16, v)) + 0.04 + 2.35 * belly;
    const depth = 0.12 + 3.25 * belly;
    const bowl = Math.pow(Math.max(0, 1 - Math.abs(s)), 0.55);
    const rimZ = 0.05 + Math.sin(Math.PI * Math.pow(v, 0.8)) * 0.35 + Math.pow(v, 1.75) * 3.4;
    const lip = smooth(0.8, 1, Math.abs(s));
    let x = s * halfW * (1 + lip * 0.08);
    let z = rimZ - bowl * depth + lip * 0.28 * (0.25 + belly);
    const y = -0.35 + v * len;
    x += 0.05 * Math.sin(v * Math.PI) * s * Math.abs(s);
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.16,
    color: (u, v, back) => {
      const edge = Math.abs(u - 0.5) * 2;
      const rim = smooth(0.74, 0.98, edge);
      const along = smooth(0.06, 0.28, v) * (1 - smooth(0.9, 1, v) * 0.35);
      const beak = smooth(0.8, 1, v) * 0.5;
      let k = Math.min(1, rim * (0.35 + 0.65 * along) + beak * (1 - rim * 0.5));
      if (back) k *= 0.78;
      const vein = 1 - 0.06 * Math.pow(Math.max(0, Math.cos((u - 0.5) * Math.PI * 2)), 6) * (back ? 0.4 : 1);
      const shade = (0.9 + 0.1 * smooth(0.15, 0.7, v)) * vein;
      const body = back
        ? [0.26 * shade, 0.48 * shade, 0.18 * shade]
        : [0.48 * shade, 0.8 * shade, 0.3 * shade];
      const wine = [0.72, 0.1, 0.36];
      return [0, 1, 2].map((i) => body[i] * (1 - k) + wine[i] * k);
    },
  }));
}

/** 苞片基部抱茎的短鞘，顺着局部 -Z（世界向下，沿茎）包一圈。 */
function sheathGeo(ps) {
  const nu = seg(ps, 16, 6);
  const nv = seg(ps, 10, 4);
  return geo('bird-sheath-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const ang = Math.PI * 0.55 + u * Math.PI * 1.55;
    const flare = 1 + 0.42 * (1 - v);
    const r = 0.82 * flare;
    out.set(Math.cos(ang) * r, Math.sin(ang) * r * 0.92, 0.15 - v * 4.6);
  }, nu, nv, {
    thickness: 0.08,
    color: (u, v, back) => {
      const k = back ? 0.85 : 1;
      const fade = 0.75 + 0.25 * (1 - v);
      return [0.32 * k * fade, 0.58 * k * fade, 0.24 * k * fade];
    },
  }));
}

/** 橙色萼片：局部 +Y 为尖，披针形，中脉一条浅脊。 */
function sepalGeo(ps) {
  const nu = seg(ps, 14, 5);
  const nv = seg(ps, 26, 8);
  return geo('bird-sepal3-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    const body = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(v, 0.86) / 0.86, 0.7)), 0.72);
    const q = Math.max(0, (v - 0.78) / 0.22);
    const round = Math.sqrt(Math.max(0, 1 - q * q));
    const w = body * (v < 0.78 ? 1 : round);
    const x = s * 1.05 * w;
    const y = v * 10.4 - s * s * smooth(0.7, 1, v) * 0.35;
    const cup = -s * s * 0.48 * w;
    const vein = Math.exp(-s * s * 16) * 0.06 * (0.3 + w);
    const reflex = Math.pow(Math.max(0, v - 0.55) / 0.45, 1.5) * 0.85;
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
 * 箭头状花瓣。局部 +Y 指向尖端，轮廓画在 YZ（侧面能看见整支箭头），
 * X 只留厚度。爪部偏白，端部饱和，换色后仍是蓝 / 青 / 紫。
 */
function arrowGeo(ps) {
  const nu = seg(ps, 12, 5);
  const nv = seg(ps, 24, 8);
  return geo('bird-arrow3-' + nu + 'x' + nv, () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    let half;
    if (v < 0.24) half = 0.16 + 0.28 * (v / 0.24);
    else {
      const t = (v - 0.24) / 0.76;
      const shoulder = Math.sin(Math.PI * Math.pow(t, 0.62));
      const tip = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.55) / 0.45, 2)));
      half = shoulder * (t < 0.55 ? 1 : tip) * 1.05;
    }
    const y = v * 7.2 - s * s * smooth(0.65, 1, v) * 0.25;
    const z = s * half;
    const x = -Math.abs(s) * 0.06 * half;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.07,
    color: (u, v, back) => {
      const mid = Math.exp(-(((u - 0.5) * 4.2) ** 2));
      const claw = 1 - smooth(0.26, 0.58, v);
      let k = 0.8 + 0.2 * smooth(0.35, 0.9, v) - mid * 0.1;
      if (back) k *= 0.82;
      return paleColor([k, k, Math.min(1, k + 0.03)], claw * (back ? 0.28 : 0.48));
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

/** 一朵从苞片里探出的花。openness 1 全开（萼片直立、箭头前伸），越小越收成苞。 */
function addBloom(H, parts, o) {
  const x0 = o.x || 0;
  const sc = o.scale;
  const open = o.openness;
  let sepals = 0;
  let petals = 0;
  let stamens = 0;
  // 三片萼片绕竖直轴转开：正侧面看得到中间那片的脸，正面看得到左右两片张开。
  const angs = [-1.05, 0.05, 1.05];
  for (let i = 0; i < 3; i++) {
    const ang = angs[i] * (0.35 + 0.65 * open) * o.spread;
    const dir = V3(Math.sin(ang) * 0.28 * open, 0.16 + 0.55 * (1 - open), 0.96).normalize();
    const face = V3(Math.cos(ang), Math.sin(ang) * 0.15, 0);
    const pos = V3(x0 + Math.sin(ang) * 0.15 * sc, o.y + (i === 1 ? 0.35 : 0) * sc, o.z);
    H.add(parts.sepal, sepalMat, matBasis(pos, dir, face, sc * (i === 1 ? 1.06 : 0.92)));
    sepals++;
  }
  if (open > 0.4) {
    const pitch = 0.22 + 0.08 * (1 - open);
    const dir = V3(0, 0.97, pitch).normalize();
    H.add(parts.arrow, parts.petal, matBasis(
      V3(x0 - 0.16 * sc, o.y + 0.55 * sc, o.z + 1.05 * sc),
      dir, V3(0, -pitch, 0.97), sc,
    ));
    H.add(parts.arrow, parts.petal, matBasis(
      V3(x0 + 0.16 * sc, o.y + 0.55 * sc, o.z + 1.05 * sc),
      dir, V3(0, -pitch, 0.97), sc * 0.96,
    ));
    petals += 2;
    if (open > 0.55) {
      // 第三片正面朝前：正面镜头看见蓝色箭头，侧面仍由前两片的侧影担当鸟喙。
      H.add(parts.arrow, parts.petal, matBasis(
        V3(x0, o.y + 0.85 * sc, o.z + 1.25 * sc),
        V3(0, 0.2, 1).normalize(),
        V3(1, 0, 0),
        sc * 0.72,
      ));
      petals++;
    }
  }
  const nAn = o.anthers || 0;
  for (let i = 0; i < nAn; i++) {
    const t = (i + 0.5) / nAn;
    H.add(parts.anther, stamenMat, matAlong(
      V3(x0 + (i - (nAn - 1) / 2) * 0.11 * sc, o.y + (1.35 + t * 3.8) * sc, o.z + (1.02 + t * 0.85) * sc),
      V3(0, 0.96, 0.2).normalize(),
      i * 0.2,
      sc * (0.82 + 0.2 * Math.sin(t * Math.PI)),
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
  const lean = (random() - 0.5) * 0.45;
  const yaw = (random() - 0.5) * 0.32;
  const spread = 0.92 + random() * 0.16;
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
  const forward = V3(Math.sin(yaw), 0.2, Math.cos(yaw)).normalize();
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
  const primary = addBloom(H, parts, {
    x: 0, y: 6.15, z: 0.28, scale: 1, openness: 1, spread, anthers: ps > 0.7 ? 4 : 3,
  });
  let secondary = { sepals: 0, petals: 0, stamens: 0 };
  if (ls >= 0.7) {
    secondary = addBloom(H, parts, {
      x: 0.28, y: 3.55, z: 0.22, scale: 0.6, openness: 0.72, spread: spread * 0.85, anthers: 2,
    });
  }
  let bud = { sepals: 0, petals: 0, stamens: 0 };
  if (ls >= 0.95) {
    bud = addBloom(H, parts, {
      x: -0.15, y: 9.4, z: 0.15, scale: 0.36, openness: 0.28, spread: 0.7, anthers: 0,
    });
  }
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
      sepals: primary.sepals + secondary.sepals + bud.sepals,
      petals: primary.petals + secondary.petals + bud.petals,
      stamens: primary.stamens + secondary.stamens,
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

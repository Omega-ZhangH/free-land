// 场景 A 木展台、场景 B 中式几架。单位厘米。台面在局部 y = topY，底面贴地 y = 0。
// 贴图运行时程序化生成（值噪声木纹），不使用参考照片。

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const STAGE_A = Object.freeze({
  id: 'wood_plinth',
  width: 40,
  depth: 40,
  height: 75,
  /** 正面（+Z，朝向镜头的侧面）方形空格。cx/cy 是空格中心，cy 从地面起算。 */
  opening: Object.freeze({ size: 16, cx: -2, cy: 28, depth: 15 }),
});

export const STAGE_B = Object.freeze({
  id: 'chinese_ming_table',
  topW: 34,
  topD: 34,
  topT: 2.6,
  height: 52,
  leg: 2.7,
  legTop: 2.25,
  inset: 1.35,
  apronH: 9.2,
  apronT: 1.45,
  archRise: 6.8,
});

/** 左前侧光的暖灰白棚 / 上侧光的深灰偏青棚。下午是验收用的基准，晨光与夜灯只做轻微偏移。 */
export const PHOTO_LIGHTS = Object.freeze({
  wood_plinth: Object.freeze({
    bg: 0xe6e1d8,
    hemiSky: 0xf4f0e8, hemiGround: 0xc9c1b4, hemi: 0.5,
    key: 0xfff3e4, keyI: 2.25, elev: 34, az: -56,
    fill: 0xf7f2ea, fillI: 0.46, fillElev: 12, fillAz: 148,
    rim: 0xfffaf4, rimI: 0.16, rimElev: 20, rimAz: 190,
    env: 0.4, exp: 1.02, shadow: 0.38, shadowRadius: 8,
  }),
  chinese_ming_table: Object.freeze({
    bg: 0x2c3436,
    hemiSky: 0x3a464a, hemiGround: 0x121618, hemi: 0.1,
    key: 0xfff7f0, keyI: 4.4, elev: 64, az: -34,
    fill: 0x7d9094, fillI: 0.045, fillElev: 8, fillAz: 164,
    rim: 0xfff3e6, rimI: 1.45, rimElev: 26, rimAz: 172,
    env: 0.14, exp: 1.05, shadow: 0.72, shadowRadius: 2.6,
  }),
});

export const PHOTO_TIME = Object.freeze({
  morning: Object.freeze({ key: 0.94, fill: 1.18, exp: 0.98, bg: 1.03 }),
  afternoon: Object.freeze({ key: 1, fill: 1, exp: 1, bg: 1 }),
  night: Object.freeze({ key: 0.8, fill: 0.42, exp: 0.9, bg: 0.76 }),
});

const CYC = Object.freeze({
  wood_plinth: Object.freeze({ wall: 0xe4dfd6, floor: 0xddd8cf, shade: 0xb7b1a6, mood: 'warm' }),
  chinese_ming_table: Object.freeze({ wall: 0x31393b, floor: 0x262c2e, shade: 0x101416, mood: 'dark' }),
});

/** 壸门下沿：两端落在牙板底，正中拱起 archRise。 */
export function humenY(t, archRise) {
  const u = Math.min(1, Math.max(0, t));
  if (u <= 0 || u >= 1) return 0;
  const s = Math.sin(Math.PI * u);
  return archRise * Math.pow(Math.max(0, s), 0.55);
}

/** 方柱各块的轴对齐范围。空格中心不落在任何一块里。 */
export function woodColumnAabbs(spec = STAGE_A) {
  const { width: W, depth: D, height: H, opening: o } = spec;
  const x0 = -W / 2, x1 = W / 2, z0 = -D / 2, z1 = D / 2;
  const hx0 = o.cx - o.size / 2, hx1 = o.cx + o.size / 2;
  const hy0 = o.cy - o.size / 2, hy1 = o.cy + o.size / 2;
  const zHole = z1 - o.depth;
  const cap = 0.45;
  return [
    { role: 'back', min: [x0, 0, z0], max: [x1, H - cap, zHole] },
    { role: 'left', min: [x0, 0, zHole], max: [hx0, H - cap, z1] },
    { role: 'right', min: [hx1, 0, zHole], max: [x1, H - cap, z1] },
    { role: 'sill', min: [hx0, 0, zHole], max: [hx1, hy0, z1] },
    { role: 'lintel', min: [hx0, hy1, zHole], max: [hx1, H - cap, z1] },
    { role: 'cap', min: [x0, H - cap, z0], max: [x1, H, z1] },
  ];
}

/** 空格腔体中心（应在所有结构块之外）。 */
export function openingProbe(spec = STAGE_A) {
  const z1 = spec.depth / 2;
  return [spec.opening.cx, spec.opening.cy, z1 - spec.opening.depth * 0.45];
}

export function aabbHasPoint(box, p, eps = 1e-4) {
  return p[0] > box.min[0] + eps && p[0] < box.max[0] - eps
    && p[1] > box.min[1] + eps && p[1] < box.max[1] - eps
    && p[2] > box.min[2] + eps && p[2] < box.max[2] - eps;
}

const PERM = new Uint8Array(512);
(() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 20261020;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 256; i++) { PERM[i] = p[i]; PERM[i + 256] = p[i]; }
})();
function fade(t) { return t * t * (3 - 2 * t); }
function noise(x, y) {
  const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255;
  const xf = x - Math.floor(x), yf = y - Math.floor(y);
  const u = fade(xf), v = fade(yf);
  const aa = PERM[PERM[xi] + yi], ba = PERM[PERM[xi + 1] + yi];
  const ab = PERM[PERM[xi] + yi + 1], bb = PERM[PERM[xi + 1] + yi + 1];
  return ((aa + (ba - aa) * u) + ((ab + (bb - ab) * u) - (aa + (ba - aa) * u)) * v) / 255;
}
function fbm(x, y, oct = 4) {
  let a = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { a += amp * noise(x * f, y * f); n += amp; amp *= 0.5; f *= 2.03; }
  return a / n;
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;

function canPaint() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function paintOak(mode, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const warp = fbm(u * 2.1 + 0.4, v * 1.3 + 1.2, 3);
      let shade, h;
      if (mode === 'top') {
        const fiber = fbm(u * 1.6 + warp, v * 8.5, 5);
        const ribbon = fbm(u * 0.7 + 2, v * 2.2, 3);
        shade = clamp01(0.58 + fiber * 0.26 + ribbon * 0.1);
        h = (fiber - 0.48) * 0.32;
      } else {
        const fiber = fbm(u * 8.2, v * 2.6 + warp * 0.8, 5);
        const streak = Math.sin((u * 22 + warp * 3.5) * Math.PI);
        const pore = fbm(u * 16, v * 4.2, 2);
        shade = clamp01(0.4 + fiber * 0.36 + streak * 0.05 + (pore - 0.5) * 0.07);
        h = (1 - fiber) * 0.5 + Math.abs(streak) * 0.06;
      }
      const i = (y * size + x) * 4;
      data[i] = lerp(0.42, 0.79, shade) * 255;
      data[i + 1] = lerp(0.3, 0.58, shade) * 255;
      data[i + 2] = lerp(0.16, 0.34, shade) * 255;
      data[i + 3] = 255;
      height[y * size + x] = h;
    }
  }
  ctx.putImageData(img, 0, 0);
  const nData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x + size - 1) % size, xp = (x + 1) % size;
      const ym = (y + size - 1) % size, yp = (y + 1) % size;
      const dx = (height[y * size + xm] - height[y * size + xp]) * 1.6;
      const dy = (height[ym * size + x] - height[yp * size + x]) * 1.6;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      nData[i] = (dx / len * 0.5 + 0.5) * 255;
      nData[i + 1] = (dy / len * 0.5 + 0.5) * 255;
      nData[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      nData[i + 3] = 255;
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;
  const normal = new THREE.DataTexture(nData, size, size, THREE.RGBAFormat);
  normal.colorSpace = THREE.LinearSRGBColorSpace;
  normal.wrapS = normal.wrapT = THREE.ClampToEdgeWrapping;
  normal.needsUpdate = true;
  return { map, normal };
}

function oakMaterial(mode, quality, tint) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: tint || (mode === 'top' ? 0xfff8ee : 0xfff4e6),
    roughness: mode === 'top' ? 0.58 : 0.68,
    metalness: 0,
    clearcoat: mode === 'top' ? 0.06 : 0.03,
    clearcoatRoughness: 0.65,
    envMapIntensity: 0.14,
  });
  if (canPaint()) {
    const tex = paintOak(mode, quality === 'low' ? 384 : 512);
    mat.map = tex.map;
    mat.normalMap = tex.normal;
    mat.normalScale = new THREE.Vector2(mode === 'top' ? 0.35 : 0.5, mode === 'top' ? 0.35 : 0.5);
    mat.userData.ownedTextures = [tex.map, tex.normal];
  } else {
    mat.color.set(mode === 'top' ? 0xc6a36a : 0xb4895c);
  }
  return mat;
}

function shadow(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function boxBetween(min, max, material, name) {
  const w = max[0] - min[0], h = max[1] - min[1], d = max[2] - min[2];
  const geo = new THREE.BoxGeometry(Math.max(w, 0.04), Math.max(h, 0.04), Math.max(d, 0.04));
  geo.translate(min[0] + w / 2, min[1] + h / 2, min[2] + d / 2);
  const mesh = shadow(new THREE.Mesh(geo, material));
  mesh.name = name;
  return mesh;
}

function softDecal(radius, opacity, y) {
  if (!canPaint()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 122);
  grd.addColorStop(0, `rgba(48,36,24,${opacity})`);
  grd.addColorStop(0.42, `rgba(48,36,24,${(opacity * 0.38).toFixed(3)})`);
  grd.addColorStop(1, 'rgba(48,36,24,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 40),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = 2;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.name = 'photo-contact';
  mesh.material.userData.ownedTextures = [map];
  return mesh;
}

export function buildWoodColumn(spec = STAGE_A, quality = 'high') {
  const group = new THREE.Group();
  group.name = 'plinth-wood_plinth';
  const side = oakMaterial('side', quality);
  const top = oakMaterial('top', quality);
  const interior = oakMaterial('side', quality, 0x8a6848);
  for (const part of woodColumnAabbs(spec)) {
    const mat = part.role === 'cap' ? top : side;
    group.add(boxBetween(part.min, part.max, mat, `wood-${part.role}`));
  }
  const o = spec.opening;
  const zHole = spec.depth / 2 - o.depth;
  const pad = 0.35;
  group.add(boxBetween(
    [o.cx - o.size / 2 + pad, o.cy - o.size / 2 + pad, zHole + 0.08],
    [o.cx + o.size / 2 - pad, o.cy + o.size / 2 - pad, zHole + 0.42],
    interior,
    'wood-hole-back',
  ));
  const decal = softDecal(9.5, 0.22, spec.height + 0.035);
  if (decal) group.add(decal);
  return { group, topY: spec.height, halfW: spec.width / 2, halfD: spec.depth / 2 };
}

function taperedLeg(bottom, top, h) {
  const geo = new THREE.BoxGeometry(bottom, h, bottom);
  const pos = geo.attributes.position;
  const s = top / bottom;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * s);
      pos.setZ(i, pos.getZ(i) * s);
    }
  }
  geo.translate(0, h / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

function apronGeometry(span, apronH, archRise, apronT) {
  const shape = new THREE.Shape();
  shape.moveTo(-span / 2, apronH);
  shape.lineTo(-span / 2, 0);
  const steps = 32;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    shape.lineTo(-span / 2 + span * t, humenY(t, archRise));
  }
  shape.lineTo(span / 2, 0);
  shape.lineTo(span / 2, apronH);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: apronT,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.07,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -apronT / 2);
  return geo;
}

export function buildMingTable(spec = STAGE_B) {
  const group = new THREE.Group();
  group.name = 'plinth-chinese_ming_table';
  const legMat = new THREE.MeshPhysicalMaterial({
    color: 0x14110e, roughness: 0.38, metalness: 0.05,
    clearcoat: 0.5, clearcoatRoughness: 0.28, envMapIntensity: 0.42,
  });
  const topMat = legMat.clone();
  topMat.color.set(0x1c1713);
  topMat.roughness = 0.3;
  topMat.clearcoat = 0.62;
  const { topW, topD, topT, height, leg, legTop, inset, apronH, apronT, archRise } = spec;
  const topGeo = new RoundedBoxGeometry(topW, topT, topD, 3, 0.18);
  topGeo.translate(0, height - topT / 2, 0);
  const top = shadow(new THREE.Mesh(topGeo, topMat));
  top.name = 'ming-top';
  group.add(top);

  const hx = topW / 2 - inset - leg / 2;
  const hz = topD / 2 - inset - leg / 2;
  const legH = height - topT;
  const legGeo = taperedLeg(leg, legTop, legH);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mesh = shadow(new THREE.Mesh(legGeo, legMat));
      mesh.position.set(sx * hx, 0, sz * hz);
      mesh.name = 'ming-leg';
      group.add(mesh);
    }
  }

  const span = hx * 2 + leg * 0.35;
  const apronGeo = apronGeometry(span, apronH, archRise, apronT);
  apronGeo.translate(0, height - topT - apronH, 0);
  const places = [
    [0, hz, 0],
    [0, -hz, Math.PI],
    [-hx, 0, Math.PI / 2],
    [hx, 0, -Math.PI / 2],
  ];
  for (const [x, z, rot] of places) {
    const mesh = shadow(new THREE.Mesh(apronGeo, legMat));
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rot;
    mesh.name = 'ming-apron';
    group.add(mesh);
  }
  const decal = softDecal(8.2, 0.32, height + 0.03);
  if (decal) group.add(decal);
  return { group, topY: height, halfW: topW / 2, halfD: topD / 2 };
}

export function buildCyclorama(id) {
  const look = CYC[id] || CYC.wood_plinth;
  const W = 540, cols = 60, rows = 44;
  const coveR = 56, floorLen = 210, wallH = 250, zFront = 180;
  const zCove0 = zFront - floorLen;
  const arc = coveR * Math.PI / 2;
  const total = floorLen + arc + wallH;
  const n = (rows + 1) * (cols + 1);
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const wallC = new THREE.Color(look.wall);
  const floorC = new THREE.Color(look.floor);
  const shadeC = new THREE.Color(look.shade);
  let p = 0, c = 0;
  for (let j = 0; j <= rows; j++) {
    const dist = (j / rows) * total;
    let y, z;
    if (dist <= floorLen) {
      y = -0.15;
      z = zFront - dist;
    } else if (dist <= floorLen + arc) {
      const a = (dist - floorLen) / coveR;
      y = -0.15 + coveR * (1 - Math.cos(a));
      z = zCove0 - coveR * Math.sin(a);
    } else {
      y = -0.15 + coveR + ((dist - floorLen - arc) / wallH) * wallH;
      z = zCove0 - coveR;
    }
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const x = (u - 0.5) * W;
      positions[p++] = x;
      positions[p++] = y;
      positions[p++] = z;
      const edge = Math.abs(u - 0.5) * 2;
      const side = u - 0.5;
      const up = Math.min(1, Math.max(0, (y + 0.15) / 36));
      const col = floorC.clone().lerp(wallC, up);
      let light;
      if (look.mood === 'dark') {
        const lx = u - 0.3;
        const ly = (y - 78) / 190;
        const wash = Math.exp(-(lx * lx * 2.2 + ly * ly * 1.5));
        light = 0.48 + wash * 0.9;
        light *= 1 - edge * edge * 0.38;
        light *= 1 - Math.max(0, side) * 0.28;
      } else {
        const wx = u - 0.44;
        const wy = (y - 62) / 140;
        const blob = Math.exp(-(wx * wx * 2.6 + wy * wy * 2.1));
        light = 1.03 - Math.max(0, side) * 0.18 - edge * edge * 0.1 - blob * 0.16;
      }
      col.lerp(shadeC, Math.max(0, 1 - light) * (look.mood === 'dark' ? 0.72 : 0.45));
      col.multiplyScalar(Math.max(0.28, Math.min(1.2, light)));
      colors[c++] = col.r;
      colors[c++] = col.g;
      colors[c++] = col.b;
    }
  }
  const indices = [];
  const stride = cols + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * stride + i;
      indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) {
    for (let k = 0; k < indices.length; k += 3) {
      const tmp = indices[k + 1];
      indices[k + 1] = indices[k + 2];
      indices[k + 2] = tmp;
    }
    geo.setIndex(indices);
    geo.computeVertexNormals();
  }
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.98,
    metalness: 0,
    envMapIntensity: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = `photo-cyclorama-${id}`;
  return mesh;
}

/** 环境贴图用的房间（调用方负责 PMREM 和释放）。 */
export function buildEnvScene(id) {
  const env = new THREE.Scene();
  const geo = new THREE.BoxGeometry();
  const dark = id === 'chinese_ming_table';
  const room = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: dark ? 0x242c2e : 0xe7e2da,
    roughness: 1,
    metalness: 0,
    side: THREE.BackSide,
  }));
  room.scale.set(30, 18, 30);
  room.position.y = 6;
  env.add(room);
  const panel = (color, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    env.add(m);
  };
  if (dark) panel(0xfff1e0, -11, 12, 4, 0.35, 5.5, 3.2);
  else {
    panel(0xfff6ea, -12, 8, 3, 0.3, 8, 6);
    panel(0xf3eee6, 6, 10, 12, 8, 3, 0.25);
  }
  return env;
}

export function buildPhotoStage(id, quality = 'high') {
  const key = id === 'chinese_ming_table' ? 'chinese_ming_table' : 'wood_plinth';
  const stand = key === 'chinese_ming_table' ? buildMingTable(STAGE_B) : buildWoodColumn(STAGE_A, quality);
  const cyc = buildCyclorama(key);
  return { id: key, stand, cyc, topY: stand.topY, halfW: stand.halfW, halfD: stand.halfD };
}

function disposeObject3D(root) {
  if (!root) return;
  const mats = new Set();
  const geos = new Set();
  const textures = new Set();
  root.traverse(o => {
    if (o.geometry) geos.add(o.geometry);
    for (const t of o.userData?.ownedTextures || []) textures.add(t);
    for (const m of [].concat(o.material || [])) if (m) mats.add(m);
  });
  for (const g of geos) g.dispose?.();
  for (const m of mats) {
    for (const t of m.userData?.ownedTextures || []) textures.add(t);
    m.dispose?.();
  }
  for (const t of textures) t.dispose?.();
}

export function disposePhotoStage(built) {
  if (!built) return;
  disposeObject3D(built.stand?.group);
  disposeObject3D(built.cyc);
  built.stand?.group?.removeFromParent();
  built.cyc?.removeFromParent();
}

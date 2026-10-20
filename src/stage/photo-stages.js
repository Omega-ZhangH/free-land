// 场景 A 木展台、场景 B 中式几架。单位厘米。台面在局部 y = topY，底面贴地 y = 0。
// 贴图运行时程序化生成（值噪声木纹），不使用参考照片。

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// 两个错开的方盒：下方大开口方格（板厚可见），上方实心盒居中给花器。总高 / 总宽约 1.36。
export const STAGE_A = Object.freeze({
  id: 'wood_plinth',
  width: 50,
  depth: 46,
  height: 68,
  // 下方方盒偏左、偏前；上方实心盒落在它后右，前面露出一圈端面。总高 / 总宽 = 1.36。
  lower: Object.freeze({ w: 50, d: 46, h: 50, t: 4.2, ox: -6, oz: 7 }),
  upper: Object.freeze({ w: 38, d: 34, h: 18, ox: -1, oz: 2 }),
});

// 矮宽小几：高 / 台面宽 = 42 / 48 = 0.875。
export const STAGE_B = Object.freeze({
  id: 'chinese_ming_table',
  topW: 48,
  topD: 40,
  topT: 2.3,
  height: 42,
  leg: 3.6,
  legTop: 3.05,
  inset: 2.1,
  apronH: 8.2,
  apronT: 1.7,
  archRise: 5.4,
});

/** 左前侧光的暖灰白棚 / 上侧光的深灰偏青棚。下午是验收用的基准，晨光与夜灯只做轻微偏移。 */
export const PHOTO_LIGHTS = Object.freeze({
  wood_plinth: Object.freeze({
    bg: 0xe6e8ea,
    hemiSky: 0xf3f4f6, hemiGround: 0xd4d6d8, hemi: 0.62,
    key: 0xfff7f1, keyI: 1.85, elev: 24, az: -46,
    fill: 0xeef1f3, fillI: 0.62, fillElev: 10, fillAz: 140,
    rim: 0xf7f8f8, rimI: 0.08, rimElev: 16, rimAz: 188,
    env: 0.18, exp: 1.0, shadow: 0.22, shadowRadius: 14,
  }),
  chinese_ming_table: Object.freeze({
    bg: 0x59666a,
    hemiSky: 0x738084, hemiGround: 0x3e4a4e, hemi: 0.26,
    key: 0xfff6ee, keyI: 2.35, elev: 52, az: -38,
    fill: 0xa8b8ba, fillI: 0.2, fillElev: 14, fillAz: 148,
    rim: 0xfff1e4, rimI: 0.85, rimElev: 20, rimAz: 168,
    env: 0.24, exp: 1.02, shadow: 0.42, shadowRadius: 8,
  }),
});

export const PHOTO_TIME = Object.freeze({
  morning: Object.freeze({ key: 0.94, fill: 1.18, exp: 0.98, bg: 1.03 }),
  afternoon: Object.freeze({ key: 1, fill: 1, exp: 1, bg: 1 }),
  night: Object.freeze({ key: 0.8, fill: 0.42, exp: 0.9, bg: 0.76 }),
});

const CYC = Object.freeze({
  wood_plinth: Object.freeze({ wall: 0xe7e8ea, floor: 0xe4e5e7, shade: 0xd8dadc, mood: 'cool' }),
  chinese_ming_table: Object.freeze({ wall: 0x627074, floor: 0x556266, shade: 0x3e4a4e, mood: 'dusk' }),
});

/** 壸门下沿：两端落在牙板底，正中拱起 archRise。 */
export function humenY(t, archRise) {
  const u = Math.min(1, Math.max(0, t));
  if (u <= 0 || u >= 1) return 0;
  const s = Math.sin(Math.PI * u);
  return archRise * Math.pow(Math.max(0, s), 0.55);
}

/** 下方开口方盒 + 上方实心盒。空格中心不落在任何一块里。 */
export function woodColumnAabbs(spec = STAGE_A) {
  const L = spec.lower;
  const U = spec.upper;
  const x0 = L.ox - L.w / 2, x1 = L.ox + L.w / 2;
  const z0 = L.oz - L.d / 2, z1 = L.oz + L.d / 2;
  const t = L.t;
  const gap = 0.08;
  const ux0 = U.ox - U.w / 2, ux1 = U.ox + U.w / 2;
  const uz0 = U.oz - U.d / 2, uz1 = U.oz + U.d / 2;
  const uy0 = L.h + gap, uy1 = L.h + U.h;
  return [
    { role: 'back', grain: 'side', min: [x0, 0, z0], max: [x1, L.h, z0 + t] },
    { role: 'left', grain: 'side', min: [x0, 0, z0 + t], max: [x0 + t, L.h, z1] },
    { role: 'right', grain: 'side', min: [x1 - t, 0, z0 + t], max: [x1, L.h, z1] },
    { role: 'sill', grain: 'end', min: [x0 + t, 0, z0 + t], max: [x1 - t, t, z1] },
    { role: 'lintel', grain: 'end', min: [x0 + t, L.h - t, z0 + t], max: [x1 - t, L.h, z1] },
    { role: 'upper', grain: 'side', min: [ux0, uy0, uz0], max: [ux1, uy1 - 0.45, uz1] },
    { role: 'upper-cap', grain: 'top', min: [ux0, uy1 - 0.45, uz0], max: [ux1, uy1, uz1] },
  ];
}

/** 下方方格开口的中心（应在所有结构块之外）。 */
export function openingProbe(spec = STAGE_A) {
  const L = spec.lower;
  const z1 = L.oz + L.d / 2;
  return [L.ox, L.h / 2, z1 - L.t * 0.45];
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
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;

function canPaint() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function paintGrain(mode, size, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const height = new Float32Array(size * size);
  const [lo, hi] = palette;
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      let shade;
      if (mode === 'end') {
        const r = Math.hypot(u - 0.5, v - 0.5);
        const ring = Math.sin((r * 54 + noise(u * 3.2, v * 3.2) * 0.7) * Math.PI * 2);
        shade = clamp01(0.5 + ring * 0.09 + (noise(u * 9, v * 9) - 0.5) * 0.14);
      } else if (mode === 'top') {
        const line = noise(u * 0.45, v * 26);
        const fine = Math.sin(v * 70 * Math.PI);
        shade = clamp01(0.6 + (line - 0.5) * 0.32 + fine * 0.035);
      } else {
        // 细、直的竖向纹理：主要沿 u 变化，v 只给一点点起伏
        const band = noise(u * 22, v * 0.35);
        const fine = Math.sin((u * 86) * Math.PI);
        shade = clamp01(0.52 + (band - 0.5) * 0.62 + (noise(u * 48, v * 0.2) - 0.5) * 0.22 + fine * 0.04);
      }
      const i = (y * size + x) * 4;
      data[i] = lerp(lo[0], hi[0], shade) * 255;
      data[i + 1] = lerp(lo[1], hi[1], shade) * 255;
      data[i + 2] = lerp(lo[2], hi[2], shade) * 255;
      data[i + 3] = 255;
      height[y * size + x] = (shade - 0.5) * 0.22;
    }
  }
  ctx.putImageData(img, 0, 0);
  const nData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x + size - 1) % size, xp = (x + 1) % size;
      const ym = (y + size - 1) % size, yp = (y + 1) % size;
      const dx = (height[y * size + xm] - height[y * size + xp]) * 0.7;
      const dy = (height[ym * size + x] - height[yp * size + x]) * 0.7;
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
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;
  const normal = new THREE.DataTexture(nData, size, size, THREE.RGBAFormat);
  normal.colorSpace = THREE.LinearSRGBColorSpace;
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.needsUpdate = true;
  return { map, normal };
}

const OAK_PALETTE = {
  side: [[0.74, 0.61, 0.44], [0.93, 0.82, 0.64]],
  top: [[0.76, 0.63, 0.46], [0.94, 0.84, 0.66]],
  end: [[0.64, 0.49, 0.33], [0.82, 0.66, 0.46]],
};
const DARK_PALETTE = {
  side: [[0.16, 0.11, 0.09], [0.46, 0.33, 0.24]],
  top: [[0.20, 0.14, 0.11], [0.52, 0.38, 0.28]],
};

function oakMaterial(mode, quality, tint) {
  const fallback = mode === 'end' ? 0xb69674 : mode === 'top' ? 0xd2b896 : 0xc6aa84;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: mode === 'top' ? 0.8 : mode === 'end' ? 0.88 : 0.84,
    metalness: 0,
    envMapIntensity: 0.06,
  });
  if (canPaint()) {
    const tex = paintGrain(mode, quality === 'low' ? 384 : 512, OAK_PALETTE[mode] || OAK_PALETTE.side);
    mat.map = tex.map;
    mat.normalMap = tex.normal;
    mat.normalScale = new THREE.Vector2(0.22, 0.22);
    mat.userData.ownedTextures = [tex.map, tex.normal];
    if (tint) mat.color.set(tint);
  } else {
    mat.color.set(tint || fallback);
  }
  return mat;
}

function darkWoodMaterial(mode) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: mode === 'top' ? 0.58 : 0.64,
    metalness: 0,
    envMapIntensity: 0.2,
  });
  if (canPaint()) {
    const tex = paintGrain(mode === 'top' ? 'top' : 'side', 512, DARK_PALETTE[mode] || DARK_PALETTE.side);
    mat.map = tex.map;
    mat.normalMap = tex.normal;
    mat.normalScale = new THREE.Vector2(0.32, 0.32);
    mat.userData.ownedTextures = [tex.map, tex.normal];
    const rep = mode === 'top' ? [3.1, 2.5] : [2.2, 2.6];
    for (const t of [tex.map, tex.normal]) t.repeat.set(rep[0], rep[1]);
  } else {
    mat.color.set(mode === 'top' ? 0x4a382c : 0x3a2c24);
  }
  return mat;
}

function fitGrainRepeat(mat, part) {
  if (!mat.map) return;
  const w = Math.abs(part.max[0] - part.min[0]);
  const h = Math.abs(part.max[1] - part.min[1]);
  const d = Math.abs(part.max[2] - part.min[2]);
  let rx = 1, ry = 1;
  if (part.grain === 'top') { rx = Math.max(1, w / 18); ry = Math.max(1, d / 18); }
  else if (part.grain !== 'end') { rx = Math.max(1, Math.max(w, d) / 15); ry = Math.max(1, h / 15); }
  for (const tex of [mat.map, mat.normalMap]) if (tex) tex.repeat.set(rx, ry);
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
  for (const part of woodColumnAabbs(spec)) {
    const grain = part.grain === 'top' || part.grain === 'end' ? part.grain : 'side';
    const mat = oakMaterial(grain, quality);
    fitGrainRepeat(mat, part);
    group.add(boxBetween(part.min, part.max, mat, `wood-${part.role}`));
  }
  const L = spec.lower;
  const x0 = L.ox - L.w / 2, x1 = L.ox + L.w / 2;
  const z0 = L.oz - L.d / 2;
  const t = L.t;
  const lip = 0.7;
  const interior = oakMaterial('side', quality, 0x9a7d62);
  group.add(boxBetween(
    [x0 + t + lip, t + lip, z0 + t + 0.05],
    [x1 - t - lip, L.h - t - lip, z0 + t + 0.38],
    interior,
    'wood-hole-back',
  ));
  const decal = softDecal(10, 0.1, spec.height + 0.03);
  if (decal) group.add(decal);
  const U = spec.upper;
  return { group, topY: spec.height, halfW: U.w / 2, halfD: U.d / 2 };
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
  const legMat = darkWoodMaterial('side');
  const topMat = darkWoodMaterial('top');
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
  const decal = softDecal(11, 0.22, height + 0.03);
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
      const up = Math.min(1, Math.max(0, (y + 0.15) / 48));
      const col = floorC.clone().lerp(wallC, up);
      let light;
      if (look.mood === 'dusk') {
        const lx = u - 0.34;
        const ly = (y - 96) / 210;
        const wash = Math.exp(-(lx * lx * 1.35 + ly * ly));
        light = 0.88 + wash * 0.14 - edge * edge * 0.05;
      } else {
        // 冷灰白：只有左前略亮，不在右侧画弯曲的暗块
        const left = Math.max(0, 0.4 - u);
        light = 1 + left * 0.045 - edge * edge * 0.025;
      }
      if (look.mood === 'dusk') col.lerp(shadeC, Math.max(0, 0.94 - light) * 0.28);
      col.multiplyScalar(Math.max(0.72, Math.min(1.06, light)));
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
    color: dark ? 0x3e4a4e : 0xe4e6e8,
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
  if (dark) {
    panel(0xfff1e0, -11, 12, 4, 0.35, 5.5, 3.2);
    panel(0x8aa0a4, 9, 7, 11, 5, 2.2, 0.2);
  } else {
    panel(0xf4f6f7, -12, 8, 3, 0.3, 8, 6);
    panel(0xe8eaec, 6, 10, 12, 8, 3, 0.25);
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

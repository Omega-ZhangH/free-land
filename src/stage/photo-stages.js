// 场景 A 木展台、场景 B 中式几架。单位厘米。台面在局部 y = topY，底面贴地 y = 0。
// 贴图运行时程序化生成（值噪声木纹），不使用参考照片。

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// 两个竖长方盒并排立在地上：左前较矮，底部一条横槽；右后较高，花器放在两盒交界的顶面上。
// 较高盒顶面宽 38 cm，约是梅瓶腹径（19.3 cm）的 2 倍。
export const STAGE_A = Object.freeze({
  id: 'wood_plinth',
  width: 38,
  depth: 30,
  height: 58,
  front: Object.freeze({ w: 30, d: 24, h: 42, t: 3.4, ox: -14, oz: 24.6, slotY0: 4.5, slotY1: 14.5 }),
  back: Object.freeze({ w: 38, d: 30, h: 58, ox: 6, oz: -3 }),
});

// 明式高花几 / 香几：几面 38 cm 见方，高 98 cm。梅瓶约 31 cm，瓶口约在站立时胸口（地面以上约 129 cm）。
// 细圆腿、束腰、壸门牙板、托泥，深色木纹。
export const STAGE_B = Object.freeze({
  id: 'chinese_ming_table',
  topW: 38,
  topD: 38,
  topT: 2.2,
  height: 98,
  leg: 2.05,
  legTop: 1.65,
  inset: 3.5,
  waistH: 3.6,
  apronH: 11,
  apronT: 1.5,
  archRise: 8.2,
  baseH: 3.2,
  baseT: 2.3,
  hoof: 1,
});

/** 左前侧光的暖灰白棚 / 上侧光的深灰偏青棚。下午是验收用的基准，晨光与夜灯只做轻微偏移。 */
export const PHOTO_LIGHTS = Object.freeze({
  wood_plinth: Object.freeze({
    bg: 0xe6e8ea,
    hemiSky: 0xf3f4f6, hemiGround: 0xd4d6d8, hemi: 0.62,
    key: 0xfff1e2, keyI: 1.35, elev: 62, az: -28,
    fill: 0xfff6ee, fillI: 0.72, fillElev: 8, fillAz: 6,
    rim: 0xf7f8f8, rimI: 0.03, rimElev: 16, rimAz: 188,
    env: 0.12, exp: 1.02, shadow: 0.09, shadowRadius: 7,
  }),
  chinese_ming_table: Object.freeze({
    bg: 0x6e6054,
    hemiSky: 0xe6d9cc, hemiGround: 0x8d7462, hemi: 0.76,
    // 台面抬高后，主光再立一点，瓶花影子仍落在台面里，不滑到地上。
    key: 0xfff6ec, keyI: 2.05, elev: 85, az: -30,
    fill: 0xfff3e6, fillI: 0.68, fillElev: 14, fillAz: 12,
    rim: 0xfff0dc, rimI: 0.4, rimElev: 22, rimAz: 176,
    env: 0.34, exp: 1.12, shadow: 0.5, shadowRadius: 8,
  }),
});

/** 方向光视线上的深度（光指向目标为正）。用来把桌面留在主光阴影里、把地面留在外面。 */
export function directionalViewDepth(light, target, point) {
  const dx = target.x - light.x;
  const dy = target.y - light.y;
  const dz = target.z - light.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  return ((point.x - light.x) * dx + (point.y - light.y) * dy + (point.z - light.z) * dz) / len;
}

/** 主光阴影 far 比桌面最远角多出的余量（cm）。沿同一条光线，地面还要再远大约一截几高。 */
export const MING_KEY_SHADOW_PAD = 6;

export const PHOTO_TIME = Object.freeze({
  morning: Object.freeze({ key: 0.94, fill: 1.18, exp: 0.98, bg: 1.03 }),
  afternoon: Object.freeze({ key: 1, fill: 1, exp: 1, bg: 1 }),
  night: Object.freeze({ key: 0.8, fill: 0.42, exp: 0.9, bg: 0.76 }),
});

const CYC = Object.freeze({
  wood_plinth: Object.freeze({ wall: 0xe7e8ea, floor: 0xe7e8ea, shade: 0xe7e8ea, mood: 'cool', cove: 12 }),
  chinese_ming_table: Object.freeze({ wall: 0x7d8c90, floor: 0x6c7a7e, shade: 0x526064, mood: 'dusk', cove: 36 }),
});

/** 壸门下沿：两端落在牙板底，正中是一段明显的圆弧。 */
export function humenY(t, archRise) {
  const u = Math.min(1, Math.max(0, t));
  if (u <= 0 || u >= 1) return 0;
  const x = u * 2 - 1;
  return archRise * Math.sqrt(Math.max(0, 1 - x * x));
}

function rect(ox, oz, w, d) {
  return { x0: ox - w / 2, x1: ox + w / 2, z0: oz - d / 2, z1: oz + d / 2 };
}

/** 左前矮盒（底部横槽）+ 右后高盒。横槽中心不落在任何一块里。两盒都从地面长起。 */
export function woodColumnAabbs(spec = STAGE_A) {
  const F = spec.front;
  const B = spec.back;
  const f = rect(F.ox, F.oz, F.w, F.d);
  const b = rect(B.ox, B.oz, B.w, B.d);
  const t = F.t;
  return [
    { role: 'front-left', grain: 'side', min: [f.x0, 0, f.z0], max: [f.x0 + t, F.slotY1 + 0.12, f.z1] },
    { role: 'front-right', grain: 'side', min: [f.x1 - t, 0, f.z0], max: [f.x1, F.slotY1 + 0.12, f.z1] },
    { role: 'front-sill', grain: 'end', min: [f.x0 + t, 0, f.z0], max: [f.x1 - t, F.slotY0, f.z1] },
    { role: 'front-body', grain: 'side', min: [f.x0, F.slotY1, f.z0], max: [f.x1, F.h - 0.4, f.z1] },
    { role: 'front-cap', grain: 'top', min: [f.x0, F.h - 0.4, f.z0], max: [f.x1, F.h, f.z1] },
    { role: 'back-body', grain: 'side', min: [b.x0, 0, b.z0], max: [b.x1, B.h - 0.45, b.z1] },
    { role: 'back-cap', grain: 'top', min: [b.x0, B.h - 0.45, b.z0], max: [b.x1, B.h, b.z1] },
  ];
}

/** 左前盒底部横槽的中心（应在所有结构块之外）。 */
export function openingProbe(spec = STAGE_A) {
  const F = spec.front;
  const z1 = F.oz + F.d / 2;
  return [F.ox, (F.slotY0 + F.slotY1) / 2, z1 - F.t * 0.4];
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

function paintGrain(mode, size, palette, rich = false) {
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
        const line = noise(u * (rich ? 0.55 : 0.45), v * (rich ? 14 : 26));
        const wave = rich ? Math.sin((v * 2.4 + noise(u * 1.6, v * 0.4) * 0.8) * Math.PI) : 0;
        const fine = Math.sin(v * (rich ? 46 : 70) * Math.PI);
        shade = rich
          ? clamp01(0.46 + (line - 0.5) * 0.62 + wave * 0.1 + fine * 0.05)
          : clamp01(0.6 + (line - 0.5) * 0.32 + fine * 0.035);
      } else {
        if (rich) {
          // 深色木的竖纹：长条木射线、细孔和深色生长带。橡木展台不走这条。
          const band = noise(u * 4.2, v * 0.05);
          const streak = noise(u * 16, v * 0.22);
          const pore = noise(u * 40, v * 70);
          const fine = Math.sin((u * 14 + (noise(u * 1.4, v * 0.3) - 0.5) * 0.35) * Math.PI * 2);
          shade = clamp01(0.38 + (band - 0.5) * 1.05 + (streak - 0.5) * 0.55 + fine * 0.18 + (pore - 0.5) * 0.16);
        } else {
          const band = noise(u * 8, v * 0.08);
          const fine = Math.sin(u * 64 * Math.PI);
          shade = clamp01(0.5 + (band - 0.5) * 0.8 + fine * 0.14);
        }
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
  side: [[0.58, 0.40, 0.22], [0.94, 0.76, 0.50]],
  top: [[0.62, 0.44, 0.24], [0.96, 0.80, 0.54]],
  end: [[0.50, 0.34, 0.18], [0.84, 0.64, 0.40]],
};
const DARK_PALETTE = {
  side: [[0.09, 0.06, 0.045], [0.58, 0.40, 0.27]],
  top: [[0.11, 0.07, 0.05], [0.62, 0.43, 0.29]],
};

function oakMaterial(mode, quality, tint) {
  const fallback = mode === 'end' ? 0xa67c52 : mode === 'top' ? 0xc4a06a : 0xb68b55;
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
    const tex = paintGrain(mode === 'top' ? 'top' : 'side', 512, DARK_PALETTE[mode] || DARK_PALETTE.side, true);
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
  const decal = softDecal(8, 0.16, spec.back.h + 0.03);
  if (decal) group.add(decal);
  const B = spec.back;
  return { group, topY: B.h, halfW: B.w / 2, halfD: B.d / 2 };
}

function taperedLeg(bottom, top, h, hoof = 1) {
  const geo = new THREE.BoxGeometry(bottom, h, bottom, 1, 8, 1);
  const pos = geo.attributes.position;
  const hoofH = Math.min(3.4, h * 0.14);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + h / 2;
    let s;
    if (y <= hoofH) {
      const u = hoofH > 0 ? y / hoofH : 1;
      s = hoof + (1 - hoof) * u;
    } else {
      const u = (y - hoofH) / Math.max(0.001, h - hoofH);
      s = 1 + (top / bottom - 1) * u;
    }
    pos.setX(i, pos.getX(i) * s);
    pos.setZ(i, pos.getZ(i) * s);
  }
  geo.translate(0, h / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

function apronGeometry(span, apronH, archRise, apronT) {
  const shape = new THREE.Shape();
  shape.moveTo(-span / 2, apronH);
  shape.lineTo(-span / 2, 0);
  const steps = 28;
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
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -apronT / 2);
  return geo;
}

function roundLeg(bottom, top, h) {
  const geo = new THREE.CylinderGeometry(top / 2, bottom / 2, h, 10);
  geo.translate(0, h / 2, 0);
  return geo;
}

function addBox(parent, w, h, d, x, y, z, mat, name, casts = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.name = name;
  mesh.castShadow = casts;
  mesh.receiveShadow = casts;
  parent.add(mesh);
  return mesh;
}

function addFrame(parent, w, d, y, h, t, mat, name, casts = false) {
  const cy = y + h / 2;
  addBox(parent, w, h, t, 0, cy, d / 2 - t / 2, mat, name, casts);
  addBox(parent, w, h, t, 0, cy, -d / 2 + t / 2, mat, name, casts);
  addBox(parent, t, h, Math.max(0.4, d - t * 2), -w / 2 + t / 2, cy, 0, mat, name, casts);
  addBox(parent, t, h, Math.max(0.4, d - t * 2), w / 2 - t / 2, cy, 0, mat, name, casts);
}

export function buildMingTable(spec = STAGE_B) {
  const group = new THREE.Group();
  group.name = 'plinth-chinese_ming_table';
  const legMat = darkWoodMaterial('side');
  const topMat = darkWoodMaterial('top');
  const { topW, topD, topT, height, leg, legTop, inset, waistH, apronH, apronT, archRise, baseH, baseT } = spec;
  const topGeo = new RoundedBoxGeometry(topW, topT, topD, 2, 0.16);
  topGeo.translate(0, height - topT / 2, 0);
  const top = shadow(new THREE.Mesh(topGeo, topMat));
  top.name = 'ming-top';
  group.add(top);

  const waistW = topW - 3.2;
  const waistD = topD - 2.8;
  addFrame(group, waistW, waistD, height - topT - waistH, waistH, 1.7, legMat, 'ming-waist', true);

  const hx = topW / 2 - inset - leg / 2;
  const hz = topD / 2 - inset - leg / 2;
  const apronY = height - topT - waistH - apronH;
  const apronGeo = apronGeometry(hx * 2 + leg * 0.2, apronH, archRise, apronT);
  apronGeo.translate(0, apronY, 0);
  const sideGeo = apronGeometry(hz * 2 + leg * 0.2, apronH, archRise, apronT);
  sideGeo.translate(0, apronY, 0);
  const apronPlaces = [
    [0, hz, 0, apronGeo],
    [0, -hz, Math.PI, apronGeo],
    [-hx, 0, Math.PI / 2, sideGeo],
    [hx, 0, -Math.PI / 2, sideGeo],
  ];
  for (const [x, z, rot, geo] of apronPlaces) {
    const mesh = shadow(new THREE.Mesh(geo, legMat));
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rot;
    mesh.name = 'ming-apron';
    group.add(mesh);
  }

  const legH = apronY - baseH;
  const legGeo = roundLeg(leg, legTop, legH);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mesh = shadow(new THREE.Mesh(legGeo, legMat));
      mesh.position.set(sx * hx, baseH, sz * hz);
      mesh.name = 'ming-leg';
      group.add(mesh);
    }
  }

  const baseW = (hx + leg * 0.72) * 2;
  const baseD = (hz + leg * 0.72) * 2;
  addFrame(group, baseW, baseD, 0, baseH, baseT, legMat, 'ming-base', true);

  const decal = softDecal(10, 0.2, height + 0.03);
  if (decal) group.add(decal);
  return { group, topY: height, halfW: topW / 2, halfD: topD / 2 };
}

function paintFloorBoards() {
  if (!canPaint()) return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const boards = 8;
  for (let i = 0; i < boards; i++) {
    const y0 = Math.round(i * size / boards);
    const h = Math.round(size / boards) - 2;
    const tone = 58 + (i % 3) * 10;
    ctx.fillStyle = `rgb(${tone + 36}, ${tone + 14}, ${tone - 6})`;
    ctx.fillRect(0, y0, size, h);
    ctx.strokeStyle = 'rgba(72,42,22,0.22)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 5; k++) {
      const y = y0 + 6 + k * (h / 5);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + 2, size * 0.7, y - 2, size, y + 1);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 4);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function paintScroll() {
  if (!canPaint()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#efe4d0';
  ctx.fillRect(0, 0, 160, 420);
  ctx.strokeStyle = '#3a342c';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(18, 250);
  ctx.quadraticCurveTo(48, 150, 78, 230);
  ctx.quadraticCurveTo(108, 176, 142, 248);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(70,62,52,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(22, 278);
  ctx.quadraticCurveTo(80, 250, 138, 286);
  ctx.stroke();
  ctx.fillStyle = '#7a2e28';
  ctx.fillRect(112, 300, 16, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function floorMat() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  const tex = paintFloorBoards();
  if (tex) {
    mat.map = tex;
    mat.userData.ownedTextures = [tex];
  } else mat.color.set(0x8d6a46);
  return mat;
}

function paintPlaster() {
  if (!canPaint()) return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d5c6b0';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 46; i++) {
    const y = (i * 97) % size;
    const x = (i * 53) % size;
    ctx.strokeStyle = i % 2 ? 'rgba(120,100,78,0.16)' : 'rgba(255,248,236,0.2)';
    ctx.lineWidth = 6 + (i % 4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 80, y + 18, x + 160, y - 12, Math.min(size, x + 240), y + 8);
    ctx.stroke();
  }
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      if (((x * 13 + y * 7) % 29) > 2) continue;
      const g = 186 + ((x + y) % 18);
      ctx.fillStyle = `rgba(${g},${g - 16},${g - 36},0.35)`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 6);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function plaster(color) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0 });
  const tex = color === 0xffffff ? paintPlaster() : null;
  if (tex) {
    mat.map = tex;
    mat.userData.ownedTextures = [tex];
  }
  return mat;
}

function paintLatticeShadow() {
  if (!canPaint()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.translate(70, 40);
  ctx.transform(1, 0.18, -0.42, 1, 0, 0);
  ctx.fillStyle = 'rgba(42,32,24,0.9)';
  ctx.fillRect(0, 0, 360, 14);
  ctx.fillRect(0, 346, 360, 14);
  ctx.fillRect(0, 0, 14, 360);
  ctx.fillRect(346, 0, 14, 360);
  for (let i = 1; i <= 3; i++) ctx.fillRect(90 * i, 14, 9, 332);
  for (let j = 1; j <= 3; j++) ctx.fillRect(14, 86 * j, 332, 9);
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 中式室内只留四样：手抹灰泥墙、一侧木格窗和斜投在墙上的窗格影子、一幅浅色小条幅、一只绣墩。地面是深色木地板。 */
export function buildMingRoom() {
  const room = new THREE.Group();
  room.name = 'ming-room';
  const wall = plaster(0xffffff);
  const wood = darkWoodMaterial('side');
  const backZ = -178;
  const halfX = 1480;
  const wallH = 430;
  const sideFar = 1100;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(halfX * 2, sideFar - backZ + 40), floorMat());
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, (backZ + sideFar) / 2);
  floor.name = 'ming-floor';
  floor.receiveShadow = false;
  floor.castShadow = false;
  room.add(floor);

  addBox(room, halfX * 2, wallH, 8, 0, wallH / 2, backZ, wall, 'ming-wall');
  addBox(room, 8, wallH, sideFar - backZ, -halfX, wallH / 2, (backZ + sideFar) / 2, wall, 'ming-wall');
  addBox(room, 8, wallH, sideFar - backZ, halfX, wallH / 2, (backZ + sideFar) / 2, wall, 'ming-wall');
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(halfX * 2, 420), plaster(0x675c52));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, wallH - 2, backZ + 210);
  ceil.name = 'ming-wall';
  room.add(ceil);

  const winW = 96;
  const winH = 104;
  const winX = -172;
  const winY = 146;
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(winW - 10, winH - 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff1dc,
      emissive: 0xffd9a8,
      emissiveIntensity: 0.42,
      roughness: 1,
    }),
  );
  glow.position.set(winX, winY, backZ + 5.2);
  glow.name = 'ming-window';
  room.add(glow);
  const wash = new THREE.Mesh(
    new THREE.PlaneGeometry(winW + 36, winH + 28),
    plaster(0xb3a08c),
  );
  wash.position.set(winX, winY, backZ + 4.4);
  wash.name = 'ming-window';
  room.add(wash);
  const frameT = 5.4;
  const bar = 3.1;
  const fz = backZ + 7.2;
  addBox(room, winW, frameT, 3.4, winX, winY + winH / 2 - frameT / 2, fz, wood, 'ming-window');
  addBox(room, winW, frameT, 3.4, winX, winY - winH / 2 + frameT / 2, fz, wood, 'ming-window');
  addBox(room, frameT, winH - frameT * 2, 3.4, winX - winW / 2 + frameT / 2, winY, fz, wood, 'ming-window');
  addBox(room, frameT, winH - frameT * 2, 3.4, winX + winW / 2 - frameT / 2, winY, fz, wood, 'ming-window');
  const innerW = winW - frameT * 2;
  const innerH = winH - frameT * 2;
  for (let i = 1; i <= 4; i++) {
    const x = winX - innerW / 2 + (innerW * i) / 5;
    addBox(room, bar, innerH, 2.2, x, winY, fz + 0.4, wood, 'ming-window');
  }
  for (let j = 1; j <= 3; j++) {
    const y = winY - innerH / 2 + (innerH * j) / 4;
    addBox(room, innerW, bar, 2.2, winX, y, fz + 0.4, wood, 'ming-window');
  }

  const scroll = new THREE.Group();
  scroll.name = 'ming-scroll';
  scroll.position.set(112, 150, backZ + 10);
  const silk = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 78),
    new THREE.MeshStandardMaterial({ color: 0x8a5a52, roughness: 0.84 }),
  );
  silk.position.z = -0.3;
  silk.name = 'ming-scroll';
  scroll.add(silk);
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xefe4d0, roughness: 0.9 });
  const painted = paintScroll();
  if (painted) {
    paperMat.map = painted;
    paperMat.color.set(0xffffff);
    paperMat.userData.ownedTextures = [painted];
  }
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(26, 64), paperMat);
  paper.name = 'ming-scroll';
  scroll.add(paper);
  const rollerGeo = new THREE.CylinderGeometry(1.35, 1.35, 34, 10);
  for (const y of [34, -34]) {
    const roller = new THREE.Mesh(rollerGeo, wood);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, y, 0.5);
    roller.name = 'ming-scroll';
    scroll.add(roller);
  }
  room.add(scroll);

  const shadowTex = paintLatticeShadow();
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x3a2c22,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  if (shadowTex) {
    shadowMat.map = shadowTex;
    shadowMat.color.set(0xffffff);
    shadowMat.opacity = 0.72;
    shadowMat.userData.ownedTextures = [shadowTex];
  }
  const latticeShadow = new THREE.Mesh(new THREE.PlaneGeometry(150, 118), shadowMat);
  latticeShadow.position.set(-28, 118, backZ + 6.4);
  latticeShadow.name = 'ming-window-shadow';
  latticeShadow.castShadow = false;
  latticeShadow.receiveShadow = false;
  room.add(latticeShadow);

  const stool = new THREE.Group();
  stool.name = 'ming-seat';
  stool.position.set(-228, 0, -118);
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(15, 16, 38, 16),
    wood,
  );
  drum.position.y = 19;
  drum.name = 'ming-seat';
  stool.add(drum);
  const drumTop = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 16.5, 2.2, 16), wood);
  drumTop.position.y = 39;
  drumTop.name = 'ming-seat';
  stool.add(drumTop);
  room.add(stool);
  return room;
}

export function buildCyclorama(id) {
  const look = CYC[id] || CYC.wood_plinth;
  const W = 540;
  const cols = 60;
  const rows = 44;
  const coveR = look.cove || 28, floorLen = 210, wallH = 250, zFront = 180;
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
      const up = Math.min(1, Math.max(0, (y + 0.15) / 80));
      const col = floorC.clone().lerp(wallC, up);
      let light = 1;
      if (look.mood === 'dusk') {
        const lx = u - 0.34;
        const ly = (y - 96) / 210;
        const wash = Math.exp(-(lx * lx * 1.35 + ly * ly));
        light = 0.9 + wash * 0.12 - edge * edge * 0.04;
        col.lerp(shadeC, Math.max(0, 0.94 - light) * 0.22);
      } else {
        const left = Math.max(0, 0.38 - u);
        light = 1 + left * 0.03;
      }
      col.multiplyScalar(Math.max(0.86, Math.min(1.05, light)));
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
    color: dark ? 0x6a5c50 : 0xe4e6e8,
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
    panel(0xfff1dc, 0, 11, -12, 7, 4.2, 0.25);
    panel(0x6a4e3c, -10, 6, 2, 0.4, 9, 6);
  } else {
    panel(0xf4f6f7, -12, 8, 3, 0.3, 8, 6);
    panel(0xe8eaec, 6, 10, 12, 8, 3, 0.25);
  }
  return env;
}

export function buildPhotoStage(id, quality = 'high') {
  const key = id === 'chinese_ming_table' ? 'chinese_ming_table' : 'wood_plinth';
  const stand = key === 'chinese_ming_table' ? buildMingTable(STAGE_B) : buildWoodColumn(STAGE_A, quality);
  const cyc = key === 'chinese_ming_table' ? buildMingRoom() : buildCyclorama(key);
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

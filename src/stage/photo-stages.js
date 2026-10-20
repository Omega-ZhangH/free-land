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

// 明式高香几：几面 38 cm 见方，高 98 cm。梅瓶约 31 cm，瓶口约在站立时胸口（地面以上约 129 cm）。
// 方几面、细方腿带马蹄、束腰、壸门牙板、托泥，黄花梨色。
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
  hoof: 1.2,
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
    // 只有左侧纸窗是主光。约 6500K 冷白。主光:补光:环境光 = 1:0.18:0.08。
    bg: 0x6a645b,
    hemiSky: 0xf3f6fb, hemiGround: 0xb7ad9e, hemi: 0.96,
    key: 0xf3f6fb, keyI: 12, elev: 26, az: -56,
    fill: 0xf6f1e8, fillI: 2.16, fillElev: 8, fillAz: 24,
    rim: 0xf3f6fb, rimI: 0, rimElev: 0, rimAz: 0,
    env: 0.05, exp: 1.02, shadow: 0.45, shadowRadius: 5,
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

/**
 * 方案坐标 (x 向右, y 为深度且相机在负 y, z 向上) → 仓库坐标。
 * 仓库 Y 轴向上，正面相机在 +Z，所以 (x, y, z)方案 = (x, z, −y)仓库。
 */
export function schemeToWorld(x, yDepth, zUp) {
  return [x, zUp, -yDepth];
}

/** 全画幅 36×24 mm 的竖向视场（度）。Three.js 的 camera.fov 用竖向。 */
export function fullFrameFov(mm) {
  return 2 * Math.atan((24 / 2) / mm) * (180 / Math.PI);
}

/** 方案机位换算。焦距以这里为准；交付构图见 MING_DELIVERY。 */
export const MING_SHOTS = Object.freeze([
  { name: 'front', scheme: [0, -330, 155], mm: 50 },
  { name: 'a45', scheme: [-250, -245, 165], mm: 55 },
  { name: 'a60', scheme: [-310, -180, 175], mm: 70 },
].map((shot) => Object.freeze({
  name: shot.name,
  scheme: Object.freeze(shot.scheme),
  mm: shot.mm,
  world: Object.freeze(schemeToWorld(...shot.scheme)),
  fov: fullFrameFov(shot.mm),
})));

/**
 * 交付机位。焦距仍是 50 / 55 / 70，眼高和目标改到花、花器、几面约占画面高度的一半。
 * eye / look 是世界坐标（厘米，Y 向上）。
 */
export const MING_DELIVERY = Object.freeze([
  { name: 'front', mm: 50, eye: [0, 60.6, 327], look: [0, 36, 0] },
  { name: 'a45', mm: 55, eye: [-255.6, 62.9, 250.4], look: [2, 36, 4] },
  { name: 'a60', mm: 70, eye: [-394.7, 67.1, 228.2], look: [4, 38, 2] },
].map((shot) => Object.freeze({
  name: shot.name,
  mm: shot.mm,
  eye: Object.freeze(shot.eye),
  look: Object.freeze(shot.look),
  fov: fullFrameFov(shot.mm),
})));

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
        if (rich) {
          // 贴图不重复时，外圈就是几面的真实边。边角磨浅，中间保持原木色。
          const edge = Math.min(u, 1 - u, v, 1 - v);
          const wear = edge < 0.085 ? (0.085 - edge) / 0.085 : 0;
          const scuff = noise(u * 26 + 3.1, v * 26 + 1.7);
          shade = clamp01(shade + wear * (0.3 + (scuff - 0.5) * 0.35));
        }
      } else {
        if (rich) {
          // 黄花梨的竖纹：长条木射线、细孔和深浅生长带。橡木展台不走这条。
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
const HUANG_PALETTE = {
  // 中间色落在 #B58A5A，边角磨浅会再往高处走。
  side: [[0.46, 0.30, 0.14], [0.90, 0.74, 0.52]],
  top: [[0.52, 0.36, 0.18], [0.90, 0.72, 0.52]],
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

function huanghualiMaterial(mode) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: mode === 'top' ? 0.52 : 0.62,
    metalness: 0,
    envMapIntensity: 0.26,
  });
  if (canPaint()) {
    const tex = paintGrain(mode === 'top' ? 'top' : 'side', 512, HUANG_PALETTE[mode] || HUANG_PALETTE.side, true);
    mat.map = tex.map;
    mat.normalMap = tex.normal;
    mat.normalScale = new THREE.Vector2(0.38, 0.38);
    mat.userData.ownedTextures = [tex.map, tex.normal];
    // 几面贴图铺满一整面，磨旧落在真实边角上，不在台面中间重复一圈。
    const rep = mode === 'top' ? [1, 1] : [1.15, 2.4];
    for (const t of [tex.map, tex.normal]) t.repeat.set(rep[0], rep[1]);
  } else {
    mat.color.set(mode === 'top' ? 0xb58a5a : 0xa47b4c);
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
  const legMat = huanghualiMaterial('side');
  const topMat = huanghualiMaterial('top');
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
  const legGeo = taperedLeg(leg, legTop, legH, spec.hoof > 1 ? spec.hoof : 1.2);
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
    const tone = i % 4;
    ctx.fillStyle = `rgb(${132 + tone * 4}, ${104 + tone * 3}, ${76 + tone * 2})`;
    ctx.fillRect(0, y0, size, h);
    ctx.strokeStyle = 'rgba(90,58,28,0.28)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      const y = y0 + 4 + k * (h / 6);
      const wobble = (noise(i * 1.7, k * 0.6) - 0.5) * 6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.28, y + 2 + wobble, size * 0.68, y - 2, size, y + 1);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, y0 + h, size, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function floorMat() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.03,
    envMapIntensity: 0.22,
  });
  const tex = paintFloorBoards();
  if (tex) {
    mat.map = tex;
    mat.userData.ownedTextures = [tex];
  } else mat.color.set(0x6f5840);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float far = smoothstep(180.0, 560.0, length(vRoomPos.xz));
        diffuseColor.rgb *= clamp(1.0 - far * 0.32, 0.68, 1.0);`);
  };
  mat.customProgramCacheKey = () => 'ming-floor-v3';
  return mat;
}


export function buildCyclorama(id) {
  const look = CYC[id] || CYC.wood_plinth;
  const ming = id === 'chinese_ming_table';
  // 木展台维持原宽。中式几架若单独用这面无缝墙，也要盖住 ±60°。书房场景本身不再挂这面墙。
  const W = ming ? 5600 : 540;
  const cols = ming ? 280 : 60;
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
      const uSpan = i / cols;
      const x = (uSpan - 0.5) * W;
      // 中式加宽后，明暗仍按原来 540 cm 的位置算，超出旧墙的部分沿用旧边缘的颜色。
      const u = ming ? Math.min(1, Math.max(0, x / 540 + 0.5)) : uSpan;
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

function paintPlaster() {
  if (!canPaint()) return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const n = noise(u * 5.5, v * 5.5);
      const fine = noise(u * 16 + 2.2, v * 16);
      const trowel = Math.sin((u * 2.4 + n) * Math.PI * 2) * 0.5 + 0.5;
      const shade = clamp01(1 + (n - 0.5) * 0.045 + (fine - 0.5) * 0.03 + (trowel - 0.5) * 0.028);
      const i = (y * size + x) * 4;
      data[i] = 232 * shade;
      data[i + 1] = 225 * shade;
      data[i + 2] = 213 * shade;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function plasterMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.04,
    // 手抹墙的底色。直射光再提亮中部；角落由着色器压暗，自发光一起压。
    emissive: 0xe8e1d5,
    // 直射被压低后，自发光负责把受光墙面停在色板附近。
    emissiveIntensity: 0.82,
  });
  const tex = paintPlaster();
  if (tex) {
    mat.map = tex;
    mat.userData.ownedTextures = [tex];
    tex.repeat.set(7, 3.2);
  } else mat.color.set(0xe8e1d5);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos;\nfloat flRoomShade;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ax = abs(vRoomPos.x);
        float ay = abs(vRoomPos.y - 42.0);
        float edgeX = smoothstep(72.0, 178.0, ax);
        float edgeY = smoothstep(34.0, 96.0, ay);
        float corner = smoothstep(0.18, 0.72, edgeX * edgeY);
        flRoomShade = mix(1.0, 0.78, corner);
        // 墙的底色靠自发光。直射只留一成五，主光才能把花和几面提亮而不把墙冲成白。
        diffuseColor.rgb *= flRoomShade * 0.08;`)
      .replace(
        'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
        'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance * flRoomShade;',
      );
  };
  mat.customProgramCacheKey = () => 'ming-plaster-v11';
  return mat;
}

function quietMesh(geo, mat, name) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function paintLatticeShadow() {
  if (!canPaint()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 512, 640);
  g.strokeStyle = 'rgba(22, 20, 18, 0.92)';
  g.lineWidth = 18;
  g.lineCap = 'square';
  for (let i = 0; i <= 4; i++) {
    const x = 28 + i * 114;
    g.beginPath();
    g.moveTo(x + 48, 8);
    g.lineTo(x - 18, 632);
    g.stroke();
  }
  for (let i = 0; i <= 5; i++) {
    const y = 18 + i * 118;
    g.beginPath();
    g.moveTo(8, y);
    g.lineTo(504, y + 22);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function paintScroll() {
  if (!canPaint()) return null;
  const w = 256;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = noise(x * 0.08, y * 0.04);
      const i = (y * w + x) * 4;
      data[i] = 236 + (n - 0.5) * 16;
      data[i + 1] = 230 + (n - 0.5) * 14;
      data[i + 2] = 214 + (n - 0.5) * 12;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(42, 40, 36, 0.82)';
  ctx.lineCap = 'round';
  const columns = [58, 108, 158, 206];
  for (const x0 of columns) {
    let y = 48;
    while (y < h - 56) {
      const len = 18 + noise(x0, y * 0.02) * 46;
      ctx.lineWidth = 1.4 + noise(x0 + 3, y) * 2.2;
      ctx.beginPath();
      ctx.moveTo(x0 + (noise(y, x0) - 0.5) * 6, y);
      ctx.quadraticCurveTo(
        x0 + (noise(y, 2) - 0.5) * 14,
        y + len * 0.5,
        x0 + (noise(y + 4, x0) - 0.5) * 8,
        y + len,
      );
      ctx.stroke();
      y += len + 8 + noise(x0, y) * 10;
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 闭合书房。后墙满宽满高，右侧一个门洞，书案只在门洞后面的凹室里。 */
export const MING_ROOM = Object.freeze({
  halfW: 760,
  height: 460,
  backZ: -168,
  sideZ: 860,
  doorL: 78,
  doorR: 148,
  doorH: 198,
  recess: 92,
});

function mingBackWallGeometry(halfW, height, doorL, doorR, doorH) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW, height);
  shape.lineTo(-halfW, height);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(doorL, 0);
  hole.lineTo(doorL, doorH);
  hole.lineTo(doorR, doorH);
  hole.lineTo(doorR, 0);
  hole.closePath();
  shape.holes.push(hole);
  return new THREE.ShapeGeometry(shape);
}

/** 明式书房：白灰手抹墙、左侧纸窗、右侧素条幅、门洞里半张书案。不放书架。 */
export function buildMingRoom() {
  const room = new THREE.Group();
  room.name = 'ming-room';
  const { halfW, height, backZ, sideZ, doorL, doorR, doorH, recess } = MING_ROOM;
  const plaster = plasterMaterial();
  const wood = huanghualiMaterial('side');
  const recessZ = backZ - recess;
  const doorCX = (doorL + doorR) / 2;
  const doorW = doorR - doorL;

  const back = quietMesh(mingBackWallGeometry(halfW, height, doorL, doorR, doorH), plaster, 'ming-wall');
  back.position.set(0, 0, backZ);
  room.add(back);

  const alcove = quietMesh(new THREE.PlaneGeometry(doorW, doorH), plaster, 'ming-wall-alcove');
  alcove.position.set(doorCX, doorH / 2, recessZ);
  room.add(alcove);

  const returnD = backZ - recessZ;
  const cheekGeo = new THREE.PlaneGeometry(returnD, doorH);
  const cheekL = quietMesh(cheekGeo, plaster, 'ming-wall-return');
  cheekL.position.set(doorL, doorH / 2, (backZ + recessZ) / 2);
  cheekL.rotation.y = Math.PI / 2;
  room.add(cheekL);
  const cheekR = quietMesh(cheekGeo, plaster, 'ming-wall-return');
  cheekR.position.set(doorR, doorH / 2, (backZ + recessZ) / 2);
  cheekR.rotation.y = -Math.PI / 2;
  room.add(cheekR);
  const recessCeil = quietMesh(new THREE.PlaneGeometry(doorW, returnD), plaster, 'ming-wall-return');
  recessCeil.rotation.x = Math.PI / 2;
  recessCeil.position.set(doorCX, doorH, (backZ + recessZ) / 2);
  room.add(recessCeil);

  const sideD = sideZ - backZ + 4;
  const sideGeo = new THREE.PlaneGeometry(sideD, height);
  const left = quietMesh(sideGeo, plaster, 'ming-wall-side');
  left.position.set(-halfW, height / 2, (sideZ + backZ) / 2);
  left.rotation.y = Math.PI / 2;
  room.add(left);
  const right = quietMesh(sideGeo, plaster, 'ming-wall-side');
  right.position.set(halfW, height / 2, (sideZ + backZ) / 2);
  right.rotation.y = -Math.PI / 2;
  room.add(right);

  const ceiling = quietMesh(new THREE.PlaneGeometry(halfW * 2, sideD), plaster, 'ming-ceiling');
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, height, (sideZ + backZ) / 2);
  room.add(ceiling);

  const floorW = halfW * 2;
  const floorD = sideZ - backZ;
  const floor = quietMesh(new THREE.PlaneGeometry(floorW, floorD), floorMat(), 'ming-floor');
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.06, (sideZ + backZ) / 2);
  if (floor.material.map) floor.material.map.repeat.set(floorW / 160, floorD / 18);
  room.add(floor);
  const recessFloor = quietMesh(new THREE.PlaneGeometry(doorW, returnD), floorMat(), 'ming-floor-recess');
  recessFloor.rotation.x = -Math.PI / 2;
  recessFloor.position.set(doorCX, 0.05, (backZ + recessZ) / 2);
  if (recessFloor.material.map) recessFloor.material.map.repeat.set(doorW / 80, returnD / 18);
  room.add(recessFloor);

  const jambT = 6.5;
  const jambD = 12;
  const jamb = (x) => {
    const mesh = quietMesh(new THREE.BoxGeometry(jambT, doorH, jambD), wood, 'ming-door-jamb');
    mesh.position.set(x, doorH / 2, backZ + jambD / 2 - 1);
    return mesh;
  };
  room.add(jamb(doorL - jambT / 2));
  room.add(jamb(doorR + jambT / 2));
  const lintel = quietMesh(new THREE.BoxGeometry(doorW + jambT * 2, jambT, jambD), wood, 'ming-door-jamb');
  lintel.position.set(doorCX, doorH + jambT / 2, backZ + jambD / 2 - 1);
  room.add(lintel);

  const win = new THREE.Group();
  win.name = 'ming-window';
  const winW = 76;
  const winH = 98;
  const winX = -128;
  const winY = 176;
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf6f1e6,
    roughness: 1,
    metalness: 0,
    emissive: 0xe4ddd0,
    emissiveIntensity: 0.85,
  });
  const paper = quietMesh(new THREE.PlaneGeometry(winW - 6, winH - 6), paperMat, 'ming-window-paper');
  paper.position.set(winX, winY, backZ + 0.6);
  win.add(paper);
  const barMat = new THREE.MeshStandardMaterial({ color: 0x8d6a3e, roughness: 0.72, metalness: 0 });
  const frameT = 2.4;
  const bars = [
    [winW + frameT, frameT, winX, winY + winH / 2, frameT / 2],
    [winW + frameT, frameT, winX, winY - winH / 2, frameT / 2],
    [frameT, winH, winX - winW / 2, winY, frameT / 2],
    [frameT, winH, winX + winW / 2, winY, frameT / 2],
  ];
  for (const [w, h, x, y, d] of bars) {
    const mesh = quietMesh(new THREE.BoxGeometry(w, h, d), barMat, 'ming-window-bar');
    mesh.position.set(x, y, backZ + 1.4);
    win.add(mesh);
  }
  const cols = 4;
  const rows = 5;
  const innerW = winW - 6;
  const innerH = winH - 6;
  for (let i = 1; i < cols; i++) {
    const mesh = quietMesh(new THREE.BoxGeometry(1.15, innerH, 1.1), barMat, 'ming-window-bar');
    mesh.position.set(winX - innerW / 2 + (innerW * i) / cols, winY, backZ + 1.5);
    win.add(mesh);
  }
  for (let i = 1; i < rows; i++) {
    const mesh = quietMesh(new THREE.BoxGeometry(innerW, 1.15, 1.1), barMat, 'ming-window-bar');
    mesh.position.set(winX, winY - innerH / 2 + (innerH * i) / rows, backZ + 1.5);
    win.add(mesh);
  }
  room.add(win);

  const shadowTex = paintLatticeShadow();
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x2a2622,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    toneMapped: false,
  });
  if (shadowTex) {
    shadowMat.map = shadowTex;
    shadowMat.color.set(0xffffff);
    shadowMat.userData.ownedTextures = [shadowTex];
  }
  const lattice = quietMesh(new THREE.PlaneGeometry(188, 168), shadowMat, 'ming-window-shadow');
  lattice.position.set(-140, 168, backZ + 0.85);
  lattice.renderOrder = 2;
  room.add(lattice);

  const scroll = new THREE.Group();
  scroll.name = 'ming-scroll';
  const scrollTex = paintScroll();
  const scrollMat = new THREE.MeshStandardMaterial({ color: 0xf3efe4, roughness: 0.92, metalness: 0 });
  if (scrollTex) {
    scrollMat.map = scrollTex;
    scrollMat.userData.ownedTextures = [scrollTex];
  }
  const sheet = quietMesh(new THREE.PlaneGeometry(28, 64), scrollMat, 'ming-scroll-sheet');
  sheet.position.set(52, 156, backZ + 1.45);
  scroll.add(sheet);
  const rodGeo = new THREE.CylinderGeometry(0.65, 0.65, 34, 8);
  rodGeo.rotateZ(Math.PI / 2);
  for (const dy of [33, -33]) {
    const rod = quietMesh(rodGeo, wood, 'ming-scroll-rod');
    rod.position.set(52, 156 + dy, backZ + 1.7);
    scroll.add(rod);
  }
  room.add(scroll);

  const desk = new THREE.Group();
  desk.name = 'ming-desk';
  const deskMat = huanghualiMaterial('top');
  const top = quietMesh(new THREE.BoxGeometry(58, 3.4, 46), deskMat, 'ming-desk-top');
  top.position.set(doorCX, 74, backZ - 38);
  desk.add(top);
  const legGeo = new THREE.BoxGeometry(3.2, 72, 3.2);
  const leg = quietMesh(legGeo, wood, 'ming-desk-leg');
  leg.position.set(doorL + 8, 36, backZ - 22);
  desk.add(leg);
  const cup = quietMesh(
    new THREE.CylinderGeometry(3.1, 2.7, 4.6, 12),
    new THREE.MeshStandardMaterial({ color: 0xa9c5be, roughness: 0.38, metalness: 0.02, envMapIntensity: 0.35 }),
    'ming-celadon',
  );
  cup.position.set(doorCX - 8, 78.2, backZ - 30);
  desk.add(cup);
  room.add(desk);

  return room;
}

/** 环境贴图用的房间（调用方负责 PMREM 和释放）。 */
export function buildEnvScene(id) {
  const env = new THREE.Scene();
  const geo = new THREE.BoxGeometry();
  const study = id === 'chinese_ming_table';
  const room = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: study ? 0xd4d0c8 : 0xe4e6e8,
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
  if (study) {
    panel(0xdfe8ec, -11, 11, 3, 0.45, 5.5, 3.4);
    panel(0xe7e0d4, 8, 7, 11, 5, 2.2, 0.2);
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

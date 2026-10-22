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

// 明式高香几：几面 38 cm 见方，高 98 cm。细方腿、束腰、壸门牙板、托泥，深色红木/胡桃。
export const STAGE_B = Object.freeze({
  id: 'chinese_ming_table',
  topW: 38,
  topD: 38,
  topT: 2.2,
  height: 98,
  leg: 1.7,
  legTop: 1.32,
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
    // 主光是左侧格子窗的面光（约 5500K），在展台里另加，不进这里。
    // 方向光只负责窗的方向和几面阴影。半球光的天地色很近，用来托住暗部。
    bg: 0xd2c2ae,
    hemiSky: 0xf7f0e6, hemiGround: 0xf1e7da, hemi: 0.44,
    key: 0xffe4c4, keyI: 0.46, elev: 24, az: -58,
    fill: 0xf6ecdf, fillI: 0.28, fillElev: 10, fillAz: 28,
    rim: 0xffe4c4, rimI: 0, rimElev: 0, rimAz: 0,
    env: 0.08, exp: 1.0, shadow: 0.55, shadowRadius: 7,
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
 * 交付机位。近景，眼高约 1.46 m（地面世界 y = −98，眼高世界 y = 48）。
 * 正面 38 mm，视线略俯，顶边落在墙面上，不切天花。地平线仍在下四分之一。
 * 书案在左下并被画框裁切，圈椅在中前。45° 与 60° 在房间里看向左墙，同样不切天花。
 * eye / look 是世界坐标（厘米，Y 向上）。
 */
export const MING_DELIVERY = Object.freeze([
  { name: 'front', mm: 38, eye: [40, 48, 400], look: [-100, 12, -10] },
  { name: 'a45', mm: 40, eye: [255, 48, 255], look: [-140, 12, -30] },
  { name: 'a60', mm: 42, eye: [416, 48, 240], look: [-120, -14, -40] },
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
  // 从 #B58A5A 压到红木/胡桃。中间色近 #5C3A28，边角磨亮仍比旧黄花梨深。
  side: [[0.16, 0.08, 0.05], [0.48, 0.28, 0.16]],
  top: [[0.20, 0.10, 0.06], [0.52, 0.30, 0.17]],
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
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0,
    specularIntensity: 0.05,
    envMapIntensity: 0.1,
    clearcoat: 0.1,
    clearcoatRoughness: 0.85,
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
    mat.color.set(mode === 'top' ? 0x5c3a28 : 0x4a2e1e);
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

  const foot = new THREE.Mesh(
    new THREE.CircleGeometry(15.5, 40),
    new THREE.MeshBasicMaterial({ color: 0x140e0a, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false }),
  );
  foot.rotation.x = -Math.PI / 2;
  foot.position.y = 0.2;
  foot.castShadow = false;
  foot.receiveShadow = false;
  foot.name = 'ming-foot-shadow';
  group.add(foot);
  return { group, topY: height, halfW: topW / 2, halfD: topD / 2 };
}

// 暗青灰方砖。一块贴图 = 4 × 4 块。缝约 0.45 cm，和砖心拉开的亮度很小。
const BRICK_CM = 38.3;
const BRICK_PATCH = BRICK_CM * 4;

function paintFloorBricks() {
  if (!canPaint()) return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const cell = size / 4;
  const grout = Math.max(2, Math.round(cell * (0.45 / BRICK_CM)));
  const normal = new Float32Array(size * size * 4);
  const rough = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const fy = y % cell;
    const gy = fy < grout || fy > cell - grout - 1;
    const by = Math.floor(y / cell);
    for (let x = 0; x < size; x++) {
      const fx = x % cell;
      const gx = fx < grout || fx > cell - grout - 1;
      const seam = gx || gy;
      const bx = Math.floor(x / cell);
      const brickN = noise(bx * 1.7 + 2, by * 1.3);
      const wear = noise(x * 0.018, y * 0.018);
      const pit = noise(x * 0.16 + 4, y * 0.14);
      const speck = noise(x * 0.45, y * 0.45);
      let g;
      if (seam) {
        g = 168 + (speck - 0.5) * 8;
      } else {
        const cx = fx / cell - 0.5;
        const cy = fy / cell - 0.5;
        const edge = Math.min(1, Math.hypot(cx, cy) * 2.1);
        g = 182 + (brickN - 0.5) * 26 + (wear - 0.5) * 20 + (pit - 0.5) * 12 + (speck - 0.5) * 8;
        g += (1 - edge) * 10 * (wear - 0.35);
      }
      g = Math.max(142, Math.min(208, g));
      const i = (y * size + x) * 4;
      // 乘上暗青灰之后，砖心偏冷灰，缝只暗一档，不画成黑网格。
      data[i] = g * 0.9;
      data[i + 1] = g * 0.96;
      data[i + 2] = g;
      data[i + 3] = 255;
      const rv = seam ? 250 : 232 + Math.round((pit - 0.5) * 18);
      rough.data[i] = rough.data[i + 1] = rough.data[i + 2] = rv;
      rough.data[i + 3] = 255;
      const hx = seam ? 0 : (noise(x * 0.15, y * 0.04) - 0.5);
      const hy = seam ? (gy ? (fy < grout ? 1 : -1) : 0) * 0.28 : (noise(x * 0.04, y * 0.15) - 0.5);
      const hz = 1;
      const len = Math.hypot(hx, hy, hz) || 1;
      normal[i] = hx / len * 0.5 + 0.5;
      normal[i + 1] = hy / len * 0.5 + 0.5;
      normal[i + 2] = hz / len * 0.5 + 0.5;
      normal[i + 3] = 1;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const roughMap = new THREE.CanvasTexture(rough);
  roughMap.colorSpace = THREE.NoColorSpace;
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = nCanvas.height = size;
  const nctx = nCanvas.getContext('2d');
  const nimg = nctx.createImageData(size, size);
  for (let k = 0; k < normal.length; k++) nimg.data[k] = Math.round(normal[k] * 255);
  nctx.putImageData(nimg, 0, 0);
  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  for (const tex of [map, roughMap, normalMap]) tex.needsUpdate = true;
  return { map, roughMap, normalMap };
}

function floorMat() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x6a747a,
    roughness: 0.84,
    metalness: 0,
    envMapIntensity: 0.05,
    // 近处地面落在窗光外面。用砖纹本身做暗青灰自发光，缝和砖心仍然接近。
    emissive: 0xd5dbde,
    emissiveIntensity: 0.42,
  });
  const tex = paintFloorBricks();
  if (tex) {
    mat.map = tex.map;
    mat.emissiveMap = tex.map;
    mat.roughnessMap = tex.roughMap;
    mat.normalMap = tex.normalMap;
    mat.normalScale = new THREE.Vector2(0.35, 0.35);
    mat.userData.ownedTextures = [tex.map, tex.roughMap, tex.normalMap];
  }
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

function plasterMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xdde3ea,
    roughness: 0.93,
    metalness: 0,
    envMapIntensity: 0.04,
    // 冷灰白托住照不到的墙。偏一点青，暖光打上去才不会发黄。
    emissive: 0xd2d8e0,
    emissiveIntensity: 0.3,
  });
  // 细颗粒用世界坐标，不贴重复贴图。明暗只在 ±4%（峰峰值 8%）里，没有云朵状大块。
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlasterWorld;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n\tvPlasterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPlasterWorld;
float plasterHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float plasterValue(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = plasterHash(i);
  float n100 = plasterHash(i + vec3(1.0, 0.0, 0.0));
  float n010 = plasterHash(i + vec3(0.0, 1.0, 0.0));
  float n110 = plasterHash(i + vec3(1.0, 1.0, 0.0));
  float n001 = plasterHash(i + vec3(0.0, 0.0, 1.0));
  float n101 = plasterHash(i + vec3(1.0, 0.0, 1.0));
  float n011 = plasterHash(i + vec3(0.0, 1.0, 1.0));
  float n111 = plasterHash(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z);
}
`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
	float plasterN = plasterValue(vPlasterWorld * 0.18) * 0.5 + plasterValue(vPlasterWorld * 0.46 + 11.7) * 0.5;
	float plasterGain = 1.0 + (plasterN - 0.5) * 0.22;
	diffuseColor.rgb *= plasterGain;
	totalEmissiveRadiance *= plasterGain;`,
      );
  };
  mat.customProgramCacheKey = () => 'ming-plaster-world-v2';
  return mat;
}

function quietMesh(geo, mat, name) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** 窗格光斑。格大、边虚、明暗差收着，斜投到墙和地上还能认出格子，不是硬白贴纸。 */
export function mingWindowCookie(opts = {}) {
  if (!canPaint()) return null;
  const w = 512;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.fillStyle = '#5c534a';
  g.fillRect(0, 0, w, h);
  const cols = opts.cols ?? 4;
  const rows = opts.rows ?? 5;
  const barX = opts.barX ?? 36;
  const barY = opts.barY ?? 42;
  const pad = 18;
  const cw = (w - pad * 2 - barX * (cols - 1)) / cols;
  const ch = (h - pad * 2 - barY * (rows - 1)) / rows;
  g.shadowColor = 'rgba(236, 220, 196, 0.65)';
  g.shadowBlur = 18;
  g.fillStyle = '#e7d6c0';
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      g.fillRect(pad + i * (cw + barX), pad + j * (ch + barY), cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 夹头榫腿：上端与案面外沿平齐，脚略向外撇，近地处有一点马蹄。 */
function splayedLeg(topSize, footSize, h, splayX, splayZ) {
  const geo = new THREE.BoxGeometry(1, h, 1, 1, 6, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const u = (y + h / 2) / h;
    const hoof = u < 0.07 ? 1.14 : 1;
    const s = (footSize + (topSize - footSize) * u) * hoof;
    pos.setX(i, pos.getX(i) * s + splayX * (1 - u));
    pos.setZ(i, pos.getZ(i) * s + splayZ * (1 - u));
  }
  geo.translate(0, h / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

function paintBookPage() {
  if (!canPaint()) return null;
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f3eee4';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90, 70, 48, 0.35)';
  g.lineWidth = 1;
  for (let y = 18; y < h; y += 28) {
    g.beginPath();
    g.moveTo(12, y);
    g.lineTo(w - 12, y);
    g.stroke();
  }
  g.fillStyle = '#241c16';
  const cols = 7;
  for (let c = 0; c < cols; c++) {
    const x = 26 + c * 32;
    let y = 26;
    while (y < h - 20) {
      const len = 7 + ((c * 3 + y) % 9);
      g.fillRect(x, y, 2, len);
      y += len + 3 + ((c + y) % 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 座面藤编。暗暖棕色，一格就是几股篾，本身无缝，铺在座面上不会出现墙那种大方块。 */
function paintCaneWeave() {
  if (!canPaint()) return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const pitch = 16;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x % pitch) / pitch;
      const v = (y % pitch) / pitch;
      const band = (t) => (Math.abs(t - 0.5) < 0.34 ? 1 : 0);
      const horiz = band(v);
      const vert = band(u);
      const topH = ((Math.floor(x / pitch) + Math.floor(y / pitch)) & 1) === 0;
      let shade = 0.32;
      if (horiz && vert) shade = topH ? 0.78 : 0.48;
      else if (horiz) shade = 0.7;
      else if (vert) shade = 0.6;
      shade = clamp01(shade + (noise(x * 0.37, y * 0.37) - 0.5) * 0.08);
      const i = (y * size + x) * 4;
      data[i] = Math.round(76 + shade * 74);
      data[i + 1] = Math.round(48 + shade * 50);
      data[i + 2] = Math.round(30 + shade * 28);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function brushRestGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-6.2, 0);
  shape.lineTo(-4.3, 2.15);
  shape.lineTo(-2.1, 0.65);
  shape.lineTo(0, 3.35);
  shape.lineTo(2.15, 0.85);
  shape.lineTo(4.4, 2.35);
  shape.lineTo(6.2, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.1, bevelEnabled: false, curveSegments: 2 });
  geo.translate(0, 0, -1.55);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 闭合书房。后墙满宽，没有门洞。
 * 左墙是一扇细木格窗，靠近镜头的一边被正面画框裁掉。
 * 立轴挂在左墙、窗子靠房间内侧。左前景平头案，案右圈椅。
 */
export const MING_ROOM = Object.freeze({
  halfW: 460,
  height: 340,
  backZ: -230,
  sideZ: 680,
  deskX: -160,
  deskZ: 158,
  deskL: 180,
  deskD: 56,
  deskH: 82,
  chairX: -36,
  chairZ: 112,
  scrollX: -310,
  scrollZ: -192,
  scrollY: 198,
  windowZ: -70,
  windowY: 196,
  windowW: 156,
  windowH: 236,
});

function mingBackWallGeometry(halfW, height) {
  return new THREE.PlaneGeometry(halfW * 2, height);
}

function addPingTouAn(room, wood, topMat) {
  const { deskX, deskZ, deskL, deskD, deskH } = MING_ROOM;
  const topT = 5.4;
  const desk = new THREE.Group();
  desk.name = 'ming-desk';
  const top = quietMesh(new THREE.BoxGeometry(deskL, topT, deskD), topMat, 'ming-desk-top');
  top.position.set(deskX, deskH - topT / 2, deskZ);
  desk.add(top);

  const legH = deskH - topT;
  const legTop = 5;
  const hx = deskL / 2 - legTop / 2;
  const hz = deskD / 2 - legTop / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const geo = splayedLeg(legTop, 4.1, legH, sx * 2.4, sz * 1.7);
      const leg = quietMesh(geo, wood, 'ming-desk-leg');
      leg.position.set(deskX + sx * hx, 0, deskZ + sz * hz);
      desk.add(leg);
    }
  }
  const apronH = 10.5;
  const apronT = 1.7;
  const apronY = legH - apronH / 2;
  const front = quietMesh(new THREE.BoxGeometry(hx * 2 - legTop, apronH, apronT), wood, 'ming-desk-apron');
  front.position.set(deskX, apronY, deskZ + hz - legTop / 2 - apronT / 2);
  desk.add(front);
  const back = quietMesh(new THREE.BoxGeometry(hx * 2 - legTop, apronH, apronT), wood, 'ming-desk-apron');
  back.position.set(deskX, apronY, deskZ - hz + legTop / 2 + apronT / 2);
  desk.add(back);
  const sideSpan = hz * 2 - legTop - apronT;
  for (const sx of [-1, 1]) {
    const side = quietMesh(new THREE.BoxGeometry(apronT, apronH, sideSpan), wood, 'ming-desk-apron');
    side.position.set(deskX + sx * (hx - legTop / 2 - apronT / 2), apronY, deskZ);
    desk.add(side);
  }

  const yTop = deskH;
  const potMat = new THREE.MeshPhysicalMaterial({
    color: 0x4a3428, roughness: 0.38, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.35,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0x6b4c38, roughness: 0.32, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.3,
  });
  const potX = deskX - 8;
  const potZ = deskZ + 2;
  const pot = quietMesh(new THREE.CylinderGeometry(4.6, 4.3, 14.2, 24), potMat, 'ming-desk-brushpot');
  pot.position.set(potX, yTop + 7.1, potZ);
  desk.add(pot);
  const rim = quietMesh(new THREE.TorusGeometry(4.55, 0.38, 8, 24), rimMat, 'ming-desk-brushpot');
  rim.rotation.x = Math.PI / 2;
  rim.position.set(potX, yTop + 14.1, potZ);
  desk.add(rim);
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xc4a06a, roughness: 0.48, metalness: 0, emissive: 0x6a4a28, emissiveIntensity: 0.18,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1614, roughness: 0.8, metalness: 0 });
  const sticks = [
    [0.16, 0.05, -0.7, 0.2],
    [-0.2, -0.08, 0.55, -0.15],
    [0.05, 0.18, 0.2, 0.45],
    [-0.08, 0.12, -0.15, -0.55],
    [0.28, -0.04, 0.85, 0.05],
  ];
  sticks.forEach(([rz, rx, ox, oz]) => {
    const handle = quietMesh(new THREE.CylinderGeometry(0.22, 0.32, 16.5, 7), handleMat, 'ming-desk-brushpot');
    handle.position.set(potX + ox * 1.6, yTop + 16.2, potZ + oz * 1.6);
    handle.rotation.set(rx, 0, rz);
    const hair = quietMesh(new THREE.CylinderGeometry(0.55, 0.16, 4.6, 7), hairMat, 'ming-desk-brushpot');
    hair.position.set(0, 10.2, 0);
    handle.add(hair);
    desk.add(handle);
  });

  const restMat = new THREE.MeshStandardMaterial({
    color: 0x8d8478, roughness: 0.42, metalness: 0.02, emissive: 0x4a453e, emissiveIntensity: 0.12,
  });
  const rest = quietMesh(brushRestGeometry(), restMat, 'ming-desk-rest');
  rest.position.set(deskX + 16, yTop, deskZ - 8);
  rest.rotation.y = 0.5;
  desk.add(rest);
  const laid = quietMesh(new THREE.CylinderGeometry(0.22, 0.28, 13.5, 7), handleMat, 'ming-desk-rest');
  laid.position.set(deskX + 16, yTop + 2.4, deskZ - 8);
  laid.rotation.set(0.15, 0.6, Math.PI / 2);
  const laidHair = quietMesh(new THREE.CylinderGeometry(0.42, 0.14, 3.4, 6), hairMat, 'ming-desk-rest');
  laidHair.position.set(0, 8.2, 0);
  laid.add(laidHair);
  desk.add(laid);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x7a7e84, roughness: 0.72, metalness: 0.04, emissive: 0x3a3e44, emissiveIntensity: 0.08,
  });
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.45, metalness: 0.08 });
  const stone = quietMesh(new THREE.BoxGeometry(18.5, 1.7, 12.4), stoneMat, 'ming-desk-inkstone');
  stone.position.set(deskX + 28, yTop + 0.85, deskZ + 4);
  desk.add(stone);
  const lip = quietMesh(new THREE.TorusGeometry(3.15, 0.42, 8, 20), stoneMat, 'ming-desk-inkstone');
  lip.rotation.x = Math.PI / 2;
  lip.position.set(deskX + 31, yTop + 1.85, deskZ + 2.2);
  desk.add(lip);
  const well = quietMesh(new THREE.CylinderGeometry(2.7, 2.7, 0.35, 20), wellMat, 'ming-desk-inkstone');
  well.position.set(deskX + 31, yTop + 1.72, deskZ + 2.2);
  desk.add(well);

  const pageMap = paintBookPage();
  const paper = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.9, metalness: 0 });
  if (pageMap) {
    paper.map = pageMap;
    paper.emissive = new THREE.Color(0xffffff);
    paper.emissiveMap = pageMap;
    paper.emissiveIntensity = 0.28;
    paper.userData.ownedTextures = [pageMap];
  }
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x3c4a58, roughness: 0.78, metalness: 0 });
  const threadMat = new THREE.MeshStandardMaterial({ color: 0x6a5344, roughness: 0.7, metalness: 0 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe7e0d2, roughness: 0.92, metalness: 0 });
  const pageW = 16.5;
  const pageD = 22;
  const bookX = deskX + 56;
  const bookZ = deskZ + 1;
  const cover = quietMesh(new THREE.BoxGeometry(pageW * 2 + 1.2, 0.7, pageD + 1.4), coverMat, 'ming-desk-book');
  cover.position.set(bookX, yTop + 0.4, bookZ);
  desk.add(cover);
  for (const sign of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(pageW, pageD);
    geo.translate(sign * (pageW / 2 - 0.2), 0, 0);
    const page = quietMesh(geo, paper, 'ming-desk-book');
    page.position.set(bookX, yTop + 1.15, bookZ);
    page.rotation.x = -Math.PI / 2 + 0.62;
    page.rotation.z = sign * 0.14;
    desk.add(page);
    const ink = new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.85, metalness: 0 });
    for (let c = 0; c < 5; c++) {
      const x = sign * (2.2 + c * 2.6);
      for (let k = 0; k < 5; k++) {
        const len = 2.1 + ((c + k) % 3) * 0.45;
        const stroke = quietMesh(new THREE.BoxGeometry(0.9, len, 0.16), ink, 'ming-desk-book');
        stroke.position.set(x, -7.4 + k * 3.6, 0.16);
        page.add(stroke);
      }
    }
    const edge = quietMesh(new THREE.BoxGeometry(pageW - 0.4, 0.55, pageD - 0.6), edgeMat, 'ming-desk-book');
    edge.position.set(bookX + sign * (pageW / 2 - 0.4), yTop + 0.85, bookZ);
    edge.rotation.z = sign * 0.08;
    desk.add(edge);
  }
  for (let i = 0; i < 4; i++) {
    const stitch = quietMesh(new THREE.BoxGeometry(0.35, 0.7, 0.7), threadMat, 'ming-desk-book');
    stitch.position.set(bookX, yTop + 1.35, bookZ - 7.2 + i * 4.8);
    desk.add(stitch);
  }
  room.add(desk);
}

function addQuanYi(room, wood) {
  const { chairX, chairZ } = MING_ROOM;
  const chair = new THREE.Group();
  chair.name = 'ming-chair';
  chair.position.set(chairX, 0, chairZ);
  // 面朝书案（−X）。扶手和椅背是同一条弧。
  chair.rotation.y = -Math.PI / 2;

  const cane = new THREE.MeshStandardMaterial({
    color: 0x6a4530,
    roughness: 0.9,
    metalness: 0,
    emissive: 0x3a2818,
    emissiveIntensity: 0.14,
  });
  const caneMap = paintCaneWeave();
  if (caneMap) {
    cane.color.set(0xffffff);
    cane.map = caneMap;
    caneMap.repeat.set(11, 9);
    cane.userData.ownedTextures = [caneMap];
  }
  const seat = quietMesh(new THREE.BoxGeometry(52, 3.4, 42), cane, 'ming-chair-seat');
  seat.position.set(0, 48.3, 2);
  chair.add(seat);
  const legs = [[-22, 16], [22, 16], [-22, -14], [22, -14]];
  const legGeo = new THREE.CylinderGeometry(1.55, 1.7, 46.6, 10);
  for (const [x, z] of legs) {
    const leg = quietMesh(legGeo, wood, 'ming-chair-leg');
    leg.position.set(x, 23.3, z);
    chair.add(leg);
  }
  const railY = 12;
  const railR = 1.05;
  const addRail = (a, b) => {
    const geo = new THREE.CylinderGeometry(railR, railR, a.distanceTo(b), 8);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const rail = quietMesh(geo, wood, 'ming-chair-rail');
    rail.position.copy(mid);
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    chair.add(rail);
  };
  addRail(new THREE.Vector3(-22, railY, 16), new THREE.Vector3(22, railY, 16));
  addRail(new THREE.Vector3(-22, railY, -14), new THREE.Vector3(22, railY, -14));
  addRail(new THREE.Vector3(-22, railY, 16), new THREE.Vector3(-22, railY, -14));
  addRail(new THREE.Vector3(22, railY, 16), new THREE.Vector3(22, railY, -14));

  for (const sx of [-1, 1]) {
    const post = quietMesh(new THREE.CylinderGeometry(1.45, 1.45, 18, 10), wood, 'ming-chair-post');
    post.position.set(sx * 24, 59, 18);
    chair.add(post);
  }
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-24, 68, 18),
    new THREE.Vector3(-26.5, 72, 6),
    new THREE.Vector3(-25, 84, -8),
    new THREE.Vector3(-16, 96, -18),
    new THREE.Vector3(0, 102, -21),
    new THREE.Vector3(16, 96, -18),
    new THREE.Vector3(25, 84, -8),
    new THREE.Vector3(26.5, 72, 6),
    new THREE.Vector3(24, 68, 18),
  ]);
  const hoop = quietMesh(new THREE.TubeGeometry(curve, 72, 1.55, 8, false), wood, 'ming-chair-back');
  chair.add(hoop);
  // 靠背板是一条连续的 S 形曲板。宽面在 YZ 里，正面看到的是平滑轮廓，不是一截截方盒。
  const splatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 50, -2),
    new THREE.Vector3(0, 66, -16),
    new THREE.Vector3(0, 82, -6),
    new THREE.Vector3(0, 98, -18),
  ]);
  const splatMat = wood.clone();
  splatMat.map = null;
  splatMat.normalMap = null;
  splatMat.color.set(0x6b4428);
  splatMat.emissive = new THREE.Color(0x5a3a24);
  splatMat.emissiveIntensity = 0.55;
  splatMat.roughness = 0.62;
  splatMat.side = THREE.DoubleSide;
  const splat = quietMesh(mingSplatRibbon(splatCurve, 2.9, 0.62, 56), splatMat, 'ming-chair-splat');
  chair.add(splat);
  room.add(chair);
}

/** 沿曲线挤一条扁板。宽方向锁在曲线所在的立面里，避免 Tube 在拐点把板拧转。 */
function mingSplatRibbon(curve, halfWide, halfThick, segments) {
  const pts = curve.getSpacedPoints(segments);
  const side = new THREE.Vector3(1, 0, 0);
  const positions = [];
  const indices = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const tangent = b.clone().sub(a);
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
    tangent.normalize();
    const wide = new THREE.Vector3().crossVectors(side, tangent);
    if (wide.lengthSq() < 1e-8) wide.set(0, 0, 1);
    wide.normalize();
    const p = pts[i];
    const corner = (wSign, sSign) => {
      positions.push(
        p.x + wide.x * halfWide * wSign + side.x * halfThick * sSign,
        p.y + wide.y * halfWide * wSign,
        p.z + wide.z * halfWide * wSign,
      );
    };
    corner(1, 1);
    corner(-1, 1);
    corner(-1, -1);
    corner(1, -1);
  }
  const quad = (a, b, c, d) => {
    indices.push(a, b, c, a, c, d);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const o = i * 4;
    const n = o + 4;
    quad(o, o + 1, n + 1, n);
    quad(o + 1, o + 2, n + 2, n + 1);
    quad(o + 2, o + 3, n + 3, n + 2);
    quad(o + 3, o, n, n + 3);
  }
  const last = (pts.length - 1) * 4;
  indices.push(0, 3, 2, 0, 2, 1);
  indices.push(last, last + 1, last + 2, last, last + 2, last + 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addCasement(room, wood) {
  const { halfW, windowZ, windowY, windowW, windowH } = MING_ROOM;
  const win = new THREE.Group();
  win.name = 'ming-casement';
  win.position.set(-halfW + 1.4, windowY, windowZ);
  win.rotation.y = Math.PI / 2;
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf7e7cc, roughness: 0.92, metalness: 0, emissive: 0xf3d7ae, emissiveIntensity: 0.3,
  });
  const paper = quietMesh(new THREE.PlaneGeometry(windowW, windowH), paperMat, 'ming-casement-paper');
  paper.position.z = -0.8;
  win.add(paper);
  // 外框和棂都要在斜视下还能认出。不和家具共用材质，避免把案面一起压暗。
  const barMat = wood.clone();
  barMat.color.set(0x2a1810);
  barMat.roughness = 0.78;
  const frameT = 5.2;
  const muntin = 2.7;
  const cols = 7;
  const rows = 9;
  const frame = [
    [windowW, frameT, 0, windowH / 2 - frameT / 2, frameT],
    [windowW, frameT, 0, -windowH / 2 + frameT / 2, frameT],
    [frameT, windowH, -windowW / 2 + frameT / 2, 0, frameT],
    [frameT, windowH, windowW / 2 - frameT / 2, 0, frameT],
  ];
  for (let i = 1; i < cols; i++) {
    const x = -windowW / 2 + (windowW * i) / cols;
    frame.push([muntin, windowH - frameT * 2, x, 0, muntin]);
  }
  for (let j = 1; j < rows; j++) {
    const y = -windowH / 2 + (windowH * j) / rows;
    frame.push([windowW - frameT * 2, muntin, 0, y, muntin]);
  }
  for (const [w, h, x, y, depth] of frame) {
    const bar = quietMesh(new THREE.BoxGeometry(w, h, depth), barMat, 'ming-casement-bar');
    bar.position.set(x, y, 0);
    win.add(bar);
  }
  room.add(win);
}

function addLandscape(room) {
  const { halfW, scrollZ, scrollY } = MING_ROOM;
  const silkW = 70;
  const silkH = 200;
  const hanging = new THREE.Group();
  hanging.name = 'ming-hanging';
  // 左墙，绢本朝房间。不挡后墙 x=110 / x=220 那两条射线。
  hanging.position.set(-halfW + 1.8, scrollY, scrollZ);
  hanging.rotation.y = Math.PI / 2;
  const silk = quietMesh(new THREE.PlaneGeometry(silkW, silkH), scrollMaterial(), 'ming-hanging-silk');
  hanging.add(silk);
  const rollerMat = new THREE.MeshStandardMaterial({ color: 0x24160f, roughness: 0.42, metalness: 0.04 });
  const rollerGeo = new THREE.CylinderGeometry(2.5, 2.5, silkW + 10, 16);
  rollerGeo.rotateZ(Math.PI / 2);
  const topR = quietMesh(rollerGeo, rollerMat, 'ming-hanging-roller');
  topR.position.y = silkH / 2 + 1.6;
  hanging.add(topR);
  const botR = quietMesh(rollerGeo.clone(), rollerMat, 'ming-hanging-roller');
  botR.position.y = -silkH / 2 - 1.6;
  hanging.add(botR);
  room.add(hanging);
}

/** 明式书房：米白灰泥、青灰方砖、左前景平头案、案右圈椅、后墙立轴、左墙格子窗。 */
export function buildMingRoom() {
  const room = new THREE.Group();
  room.name = 'ming-room';
  const { halfW, height, backZ, sideZ } = MING_ROOM;
  const plaster = plasterMaterial();
  const wood = huanghualiMaterial('side');
  const topMat = huanghualiMaterial('top');

  const back = quietMesh(mingBackWallGeometry(halfW, height), plaster, 'ming-wall');
  back.position.set(0, height / 2, backZ);
  room.add(back);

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

  // 天花和墙同一套灰泥，但别跟着窗光一起爆白。花必须是画面里最亮的。
  const ceilingMat = plasterMaterial();
  ceilingMat.color.multiplyScalar(0.62);
  ceilingMat.emissiveIntensity = 0.02;
  ceilingMat.roughness = 1;
  const ceiling = quietMesh(new THREE.PlaneGeometry(halfW * 2, sideD), ceilingMat, 'ming-ceiling');
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, height, (sideZ + backZ) / 2);
  room.add(ceiling);

  const floorW = halfW * 2;
  const floorD = sideZ - backZ;
  const floor = quietMesh(new THREE.PlaneGeometry(floorW, floorD), floorMat(), 'ming-floor');
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.06, (sideZ + backZ) / 2);
  const rx = floorW / BRICK_PATCH;
  const ry = floorD / BRICK_PATCH;
  for (const tex of [floor.material.map, floor.material.roughnessMap, floor.material.normalMap]) {
    if (tex) tex.repeat.set(rx, ry);
  }
  room.add(floor);

  addPingTouAn(room, wood, topMat);
  addQuanYi(room, wood);
  addCasement(room, wood);
  addLandscape(room);
  return room;
}

function scrollMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0,
    // 只抬一层暖绢色，不把墨也做成自发光，避免山头变成黑团。
    emissive: 0xf6e2b8,
    emissiveIntensity: 0.16,
  });
  if (!canPaint()) {
    mat.color.set(0xf0d7a4);
    return mat;
  }
  const w = 320;
  const h = 860;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = noise(x * 0.05, y * 0.02);
      const fiber = noise(x * 0.35, y * 0.012);
      const i = (y * w + x) * 4;
      data[i] = 236 + (n - 0.5) * 14 + (fiber - 0.5) * 8;
      data[i + 1] = 208 + (n - 0.5) * 12 + (fiber - 0.5) * 5;
      data[i + 2] = 150 + (n - 0.5) * 12;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(92, 64, 40, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 28, w - 36, h - 56);

  // 竖轴：远山淡墨、留白是云、中景只勾峰线、近处石和松（树干 + 点叶）。
  // 线要够粗，缩到墙上之后还剩得下轮廓，不能再铺成横墨。
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const peakPath = (cx, baseY, height, halfW, jag, phase) => {
    const steps = 8;
    const left = [];
    const right = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const kick = Math.sin(i * 2.5 + phase) * jag * (0.4 + 0.6 * (1 - t));
      const bump = jag * (i === 2 || i === 5 ? 0.7 : (i === 3 || i === 6 ? -0.45 : 0));
      left.push([
        cx - halfW * Math.pow(1 - t, 1.15) + kick + bump,
        baseY - height * Math.pow(t, 0.7),
      ]);
      const kick2 = Math.cos(i * 2.1 + phase) * jag * (0.35 + 0.65 * (1 - t));
      const bump2 = jag * (i === 4 || i === 7 ? 0.55 : 0);
      right.push([
        cx + halfW * 0.78 * Math.pow(1 - t, 0.92) + kick2 + bump2,
        baseY - height * Math.pow(t, 0.82),
      ]);
    }
    return { left, right };
  };
  const washPeak = (cx, baseY, height, halfW, jag, phase, rgb, alpha) => {
    const { left, right } = peakPath(cx, baseY, height, halfW, jag, phase);
    const poly = left.concat(right.slice(0, -1).reverse());
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
    ctx.clip();
    const top = baseY - height;
    const g = ctx.createLinearGradient(0, top, 0, baseY);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, top - 4, w, height + 8);
    ctx.restore();
  };
  const strokePeak = (cx, baseY, height, halfW, jag, phase, width, ink) => {
    const { left, right } = peakPath(cx, baseY, height, halfW, jag, phase);
    // 不封底，峰脚伸进云气，避免一条横墨。
    const open = left.slice(1).concat(right.slice(0, -1).reverse());
    ctx.beginPath();
    ctx.moveTo(open[0][0], open[0][1]);
    for (let i = 1; i < open.length; i++) ctx.lineTo(open[i][0], open[i][1]);
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  washPeak(80, 215, 140, 50, 11, 0.2, '112, 86, 62', 0.72);
  washPeak(175, 235, 165, 62, 13, 1.3, '100, 76, 54', 0.76);
  washPeak(255, 200, 115, 42, 9, 2.2, '124, 98, 74', 0.62);
  strokePeak(80, 205, 125, 44, 10, 0.2, 8, 'rgba(86, 64, 46, 0.9)');
  strokePeak(175, 225, 150, 54, 12, 1.3, 9, 'rgba(74, 54, 38, 0.92)');
  strokePeak(255, 192, 105, 36, 8, 2.2, 7, 'rgba(96, 74, 52, 0.82)');

  strokePeak(118, 545, 280, 58, 15, 0.4, 15, 'rgba(14, 8, 6, 0.98)');
  strokePeak(210, 520, 210, 46, 13, 1.7, 13, 'rgba(18, 10, 8, 0.96)');
  strokePeak(64, 490, 155, 30, 9, 0.9, 11, 'rgba(26, 16, 10, 0.9)');
  ctx.strokeStyle = 'rgba(20, 12, 8, 0.86)';
  ctx.lineWidth = 6;
  for (const [x, y, dx, dy] of [[96, 400, -16, -40], [124, 450, 14, -36], [150, 380, -12, -32], [196, 410, 16, -34], [228, 455, -14, -30], [78, 440, 12, -28]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }

  const rock = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = 'rgba(22, 12, 8, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(6, 3, 2, 1)';
    ctx.lineWidth = 7;
    ctx.stroke();
  };
  rock([[34, 748], [58, 704], [96, 722], [88, 778], [38, 790]]);
  rock([[148, 768], [176, 722], [208, 740], [196, 798], [152, 802]]);
  rock([[240, 752], [268, 714], [300, 756], [264, 796]]);

  const pine = (x, y, hgt, lean) => {
    ctx.strokeStyle = 'rgba(12, 6, 4, 1)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.3, y - hgt * 0.5, x + lean, y - hgt * 0.92);
    ctx.stroke();
    const limbs = 4;
    for (let i = 0; i < limbs; i++) {
      const t = 0.72 + (0.24 * i) / (limbs - 1);
      const ty = y - hgt * t;
      const side = i % 2 ? 1 : -1;
      const len = 34 - i * 5;
      const bx = x + lean * t;
      ctx.strokeStyle = 'rgba(14, 8, 6, 0.94)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(bx, ty);
      ctx.quadraticCurveTo(bx + side * len * 0.45, ty - 14, bx + side * len, ty + 6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(10, 6, 4, 0.96)';
      for (let k = 0; k < 3; k++) {
        const u = 0.55 + k * 0.32;
        const dx = side * len * u;
        const dy = -14 * u * (1 - Math.min(u, 1)) * 2.2 + 6 * u;
        const rad = k === 0 ? 10 : 8;
        ctx.beginPath();
        ctx.arc(bx + dx, ty + dy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  pine(50, 805, 230, -14);
  pine(160, 815, 200, 6);
  pine(270, 800, 215, 16);

  ctx.fillStyle = 'rgba(150, 42, 32, 0.9)';
  ctx.beginPath();
  ctx.arc(286, 58, 11, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  mat.map = tex;
  mat.userData.ownedTextures = [tex];
  return mat;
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
    room.material.color.set(0xd8dce0);
    panel(0xfff0e4, -11, 12, 2, 0.5, 6, 3.2);
    panel(0xdde3ea, 6, 8, 12, 6, 3, 0.2);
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

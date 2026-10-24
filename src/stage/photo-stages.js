// 场景 A 木展台、场景 B 中式几架。单位厘米。台面在局部 y = topY，底面贴地 y = 0。
// 贴图运行时程序化生成（值噪声木纹），不使用参考照片。

import * as THREE from 'three';
import { buildQuanYi, buildHangingScroll, buildLatticeDoors } from './ming-study.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildXinzhongshiStage, buildXinzhongshiCyclorama, disposeXinzhongshiStage } from './xinzhongshi.js';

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
  xinzhongshi: Object.freeze({
    // 一盏大柔光箱从左前上方打（主光 + 环境图里的大面光负责高光），冷色补光托出蓝灰漆面。
    bg: 0x15181c, hemiSky: 0xc4ccd6, hemiGround: 0x2a3038, hemi: 0.32,
    key: 0xfff3e6, keyI: 0.9, elev: 48, az: -40,
    fill: 0xb4c4d8, fillI: 0.35, fillElev: 18, fillAz: 120,
    rim: 0xc4d2de, rimI: 0, rimElev: 34, rimAz: 165,
    softboxI: 7, softbox: 0xfff6ec,
    env: 0.85, exp: 1.12, shadow: 0, shadowRadius: 4,
  }),
  wood_plinth: Object.freeze({
    bg: 0xe6e8ea,
    hemiSky: 0xf3f4f6, hemiGround: 0xd4d6d8, hemi: 0.62,
    key: 0xfff1e2, keyI: 1.35, elev: 62, az: -28,
    fill: 0xfff6ee, fillI: 0.72, fillElev: 8, fillAz: 6,
    rim: 0xf7f8f8, rimI: 0.03, rimElev: 16, rimAz: 188,
    env: 0.12, exp: 1.02, shadow: 0.09, shadowRadius: 7,
  }),
  chinese_ming_table: Object.freeze({
    // 明亮书房：半球光 + 窗光托起墙地天花；flowerSpot 仍作主光投花影；rim 随主光比例。
    // 不加粉色调光；山茶深红由材质保持。
    bg: 0xdcd4c8,
    hemiSky: 0xf4eee6, hemiGround: 0xeae2d6, hemi: 0.95,
    key: 0xffe8d0, keyI: 0.9, elev: 24, az: -58,
    fill: 0xfff4ea, fillI: 0.55, fillElev: 10, fillAz: 28,
    rim: 0xffeada, rimI: 0.18, rimElev: 22, rimAz: 145,
    keySpotColor: 0xfff2e0, keySpotI: 4.2, keySpotAngle: 0.28,
    keySpotElev: 45, keyAimElev: 35, keyAimAz: -30,
    rimRatio: 0.3, rimAngle: 0.35, rimPenumbra: 0.5,
    windowColor: 0xffe8c8, windowI: 1.5,
    env: 0.18, exp: 1.14, shadow: 0.5, shadowRadius: 2.2,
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
 * 交付机位。眼高约 1.0–1.1 m（地面世界 y = −98，眼高世界 y = 2–10），按概念图近乎平视。
 * 正面 38 mm，视线略俯，顶边落在墙面上，不切天花。地平线仍在下四分之一。
 * 书案在左下并被画框裁切，圈椅在中前。45° 与 60° 在房间里看向左墙，同样不切天花。
 * eye / look 是世界坐标（厘米，Y 向上）。
 */
export const MING_DELIVERY = Object.freeze([
  // 世界坐标（fit 后几架中心在原点）；眼位与改前一致，花影落在身后真墙上
  { name: 'front', mm: 38, eye: [-66, 2, 380], look: [-66, -4, -170] },
  { name: 'a45', mm: 40, eye: [260, 10, 260], look: [-150, -6, -10] },
  { name: 'a60', mm: 42, eye: [300, 10, 175], look: [-175, -10, 10] },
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
  xinzhongshi: Object.freeze({ wall: 0x34383b, floor: 0x303437, shade: 0x25282a, mood: 'dusk', cove: 28 }),
  wood_plinth: Object.freeze({ wall: 0xe7e8ea, floor: 0xe7e8ea, shade: 0xe7e8ea, mood: 'cool', cove: 12 }),
  chinese_ming_table: Object.freeze({ wall: 0xb0b8bc, floor: 0xa0a8ac, shade: 0x889094, mood: 'dusk', cove: 36 }),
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
  // 再压一档到紫檀 / 老红木：近黑的红褐，纹理只在受光面露出来。
  side: [[0.10, 0.048, 0.030], [0.42, 0.21, 0.12]],
  top: [[0.12, 0.056, 0.034], [0.46, 0.23, 0.13]],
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
    // 暗处也要看得出红木纹，不要压成一块黑。
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveMap = tex.map;
    mat.emissiveIntensity = 0.16;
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
        g = 178 + (brickN - 0.5) * 46 + (wear - 0.5) * 26 + (pit - 0.5) * 16 + (speck - 0.5) * 10;
        g += (1 - edge) * 10 * (wear - 0.35);
      }
      g = Math.max(128, Math.min(214, g));
      const i = (y * size + x) * 4;
      // 乘上暗青灰之后，砖心偏冷灰，缝只暗一档，不画成黑网格。
      const cool = seam ? 0 : (noise(bx * 3.1 + 9, by * 2.7) - 0.5) * 0.06;
      data[i] = g * (0.93 - cool);
      data[i + 1] = g * 0.965;
      data[i + 2] = g * (0.985 + cool * 0.5);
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
    color: 0x8e989e,
    roughness: 0.84,
    metalness: 0,
    envMapIntensity: 0.12,
    // 明亮室内：抬青灰自发光，砖缝仍可读，整体不再发闷。
    emissive: 0xe2e7ea,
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
    color: 0xe8edf2,
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.08,
    // 明亮粉墙：抬米灰底光，墙面整体亮起，仍让花头与花影可读。
    emissive: 0xc4bbb0,
    emissiveIntensity: 0.22,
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
	// 大块的抹灰起伏和竖向抹痕，只在 ±7% 里；墙顶略暗，像屋檐下的阴面。
	float plasterBig = plasterValue(vPlasterWorld * vec3(0.022, 0.03, 0.022) + 3.1);
	float plasterStreak = plasterValue(vPlasterWorld * vec3(0.09, 0.012, 0.09) + 7.3);
	float plasterGain = 1.0 + (plasterN - 0.5) * 0.2 + (plasterBig - 0.5) * 0.14 + (plasterStreak - 0.5) * 0.06;
	plasterGain *= mix(1.0, 0.86, smoothstep(90.0, 240.0, vPlasterWorld.y));
	diffuseColor.rgb *= vec3(0.1, 0.094, 0.084) * plasterGain;
	totalEmissiveRadiance *= plasterGain;`,
      );
  };
  mat.customProgramCacheKey = () => 'ming-plaster-world-v6';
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
  // 窗纸透进来的光边很虚：整张格子先糊开一层，墙上看是一条条柔光，不是硬格。
  g.filter = `blur(${opts.blur ?? 16}px)`;
  g.fillStyle = '#e7d6c0';
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      g.fillRect(pad + i * (cw + barX), pad + j * (ch + barY), cw, ch);
    }
  }
  g.filter = 'none';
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

function paintBlueWhite() {
  if (!canPaint()) return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#eef0ee';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(40, 70, 130, 0.8)';
  g.lineWidth = 2;
  for (const y of [10, 118]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.fillStyle = 'rgba(50, 80, 140, 0.55)';
  for (let k = 0; k < 7; k++) {
    const x = 18 + k * 36, y = 64 + Math.sin(k * 1.7) * 18;
    g.beginPath(); g.ellipse(x, y, 9, 6, k, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 26, x + 22, y - 12); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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
 * 立轴挂在后墙左侧（书案与圈椅上方）；后墙右端一根深色木柱，墙脚一圈青石。左前景平头案，案右圈椅。
 */
export const MING_ROOM = Object.freeze({
  halfW: 330,
  height: 340,
  backZ: -170,
  sideZ: 680,
  // 几架贴真后墙：缝隙 12 cm，台面半深 19 → 中心 z = backZ + gap + topD/2
  standX: 8,
  standZ: -139,
  standGap: 12,
  // 书案/圈椅在房间坐标里预偏 stand，fit 抵消后世界位与改前一致
  deskX: -178,
  deskZ: 96,
  deskL: 180,
  deskD: 56,
  deskH: 82,
  // 圈椅置于书案后侧，正对书案；留出约 10 cm 的前后间隙，且避开中央几架。
  chairX: -175,
  chairZ: 35,
  chairRot: 0,
  scrollX: -155,
  scrollZ: -168.5,
  scrollY: 216,
  scrollW: 82,
  scrollH: 232,
  postX: 215,
  windowZ: -82,
  windowY: 150,
  windowW: 150,
  windowH: 290,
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
  // 青花笔筒：白釉上一圈淡青花纹。
  const potMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.3, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.2,
  });
  const potMap = paintBlueWhite();
  if (potMap) { potMat.map = potMap; potMat.userData.ownedTextures = [potMap]; } else potMat.color.set(0xe8ecef);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xe4e8ea, roughness: 0.3, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.25,
  });
  const potX = deskX + 44;
  const potZ = deskZ - 17;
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
  rest.position.set(deskX + 56, yTop, deskZ - 18);
  rest.rotation.y = 0.5;
  desk.add(rest);
  const laid = quietMesh(new THREE.CylinderGeometry(0.22, 0.28, 13.5, 7), handleMat, 'ming-desk-rest');
  laid.position.set(deskX + 56, yTop + 2.4, deskZ - 18);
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
  stone.position.set(deskX + 60, yTop + 0.85, deskZ - 4);
  desk.add(stone);
  const lip = quietMesh(new THREE.TorusGeometry(3.15, 0.42, 8, 20), stoneMat, 'ming-desk-inkstone');
  lip.rotation.x = Math.PI / 2;
  lip.position.set(deskX + 63, yTop + 1.85, deskZ - 5.8);
  desk.add(lip);
  const well = quietMesh(new THREE.CylinderGeometry(2.7, 2.7, 0.35, 20), wellMat, 'ming-desk-inkstone');
  well.position.set(deskX + 63, yTop + 1.72, deskZ - 5.8);
  desk.add(well);

  const pageMap = paintBookPage();
  const paper = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.9, metalness: 0 });
  if (pageMap) {
    paper.map = pageMap;
    paper.emissive = new THREE.Color(0xffffff);
    paper.emissiveMap = pageMap;
    paper.emissiveIntensity = 0.12;
    paper.userData.ownedTextures = [pageMap];
  }
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x3c4a58, roughness: 0.78, metalness: 0 });
  const threadMat = new THREE.MeshStandardMaterial({ color: 0x6a5344, roughness: 0.7, metalness: 0 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe7e0d2, roughness: 0.92, metalness: 0 });
  const pageW = 13;
  const pageD = 19;
  const bookX = deskX + 30;
  const bookZ = deskZ + 9;
  const cover = quietMesh(new THREE.BoxGeometry(pageW * 2 + 1.2, 0.7, pageD + 1.4), coverMat, 'ming-desk-book');
  cover.position.set(bookX, yTop + 0.4, bookZ);
  desk.add(cover);
  for (const sign of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(pageW, pageD);
    geo.translate(sign * (pageW / 2 - 0.2), 0, 0);
    const page = quietMesh(geo, paper, 'ming-desk-book');
    page.position.set(bookX, yTop + 1.15, bookZ);
    page.rotation.x = -Math.PI / 2 + 0.1;
    page.rotation.z = sign * 0.14;
    desk.add(page);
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
  const { chairX, chairZ, chairRot } = MING_ROOM;
  const chair = buildQuanYi(wood);
  chair.position.set(chairX, 0, chairZ);
  // 面朝镜头、略转向书案。扶手和椅背是同一条弧。
  chair.rotation.y = chairRot;
  room.add(chair);
}

function addCasement(room, wood) {
  const { halfW, windowZ, windowY, windowW, windowH } = MING_ROOM;
  const win = buildLatticeDoors(windowW, windowH, wood);
  win.position.set(-halfW + 1.4, windowY, windowZ);
  win.rotation.y = Math.PI / 2;
  room.add(win);
  // 窗两侧的深色立柱，落在墙脚石上
  const postMat = new THREE.MeshStandardMaterial({ color: 0x24160f, roughness: 0.6, metalness: 0 });
  for (const dz of [-windowW / 2 - 7, windowW / 2 + 7]) {
    const post = quietMesh(new THREE.BoxGeometry(10, MING_ROOM.height, 14), postMat, 'ming-post');
    post.position.set(-halfW + 5, MING_ROOM.height / 2, windowZ + dz);
    room.add(post);
  }
}

function addLandscape(room) {
  const { scrollX, scrollZ, scrollY } = MING_ROOM;
  const hanging = buildHangingScroll(MING_ROOM.scrollW, MING_ROOM.scrollH);
  // 后墙左侧，绢本朝房间。
  hanging.position.set(scrollX, scrollY, scrollZ);
  room.add(hanging);
}

/** 后墙右端的深色木柱与墙脚一圈青石。 */
function addPostAndPlinth(room) {
  const { halfW, backZ, sideZ, height, postX } = MING_ROOM;
  const postMat = new THREE.MeshStandardMaterial({ color: 0x22150e, roughness: 0.58, metalness: 0 });
  const post = quietMesh(new THREE.BoxGeometry(22, height, 22), postMat, 'ming-post');
  post.position.set(postX, height / 2, backZ + 11);
  room.add(post);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7c8286, roughness: 0.86, metalness: 0, emissive: 0x9aa2a8, emissiveIntensity: 0.16 });
  const base = quietMesh(new THREE.BoxGeometry(30, 24, 30), stoneMat, 'ming-post-base');
  base.position.set(postX, 12, backZ + 11);
  room.add(base);
  const skirtH = 16;
  const back = quietMesh(new THREE.BoxGeometry(halfW * 2, skirtH, 3), stoneMat, 'ming-skirting');
  back.position.set(0, skirtH / 2, backZ + 1.5);
  room.add(back);
  const side = quietMesh(new THREE.BoxGeometry(3, skirtH, sideZ - backZ), stoneMat, 'ming-skirting');
  side.position.set(-halfW + 1.5, skirtH / 2, (sideZ + backZ) / 2);
  room.add(side);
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
  back.receiveShadow = true;
  back.position.set(0, height / 2, backZ);
  room.add(back);

  const sideD = sideZ - backZ + 4;
  const sideGeo = new THREE.PlaneGeometry(sideD, height);
  const left = quietMesh(sideGeo, plaster, 'ming-wall-side');
  left.receiveShadow = true;
  left.position.set(-halfW, height / 2, (sideZ + backZ) / 2);
  left.rotation.y = Math.PI / 2;
  room.add(left);
  const right = quietMesh(sideGeo, plaster, 'ming-wall-side');
  right.receiveShadow = true;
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
  addPostAndPlinth(room);
  return room;
}



/** 环境贴图用的房间（调用方负责 PMREM 和释放）。 */
export function buildEnvScene(id) {
  const env = new THREE.Scene();
  const geo = new THREE.BoxGeometry();
  const study = id === 'chinese_ming_table';
  const xin = id === 'xinzhongshi';
  const room = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: xin ? 0x303437 : (study ? 0xd4d0c8 : 0xe4e6e8),
    roughness: 1,
    metalness: 0,
    side: THREE.BackSide,
  }));
  room.scale.set(30, 18, 30);
  room.position.y = 6;
  env.add(room);
  const panel = (color, x, y, z, sx, sy, sz, hdr = 1) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    if (hdr !== 1) m.material.color.multiplyScalar(hdr);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    env.add(m);
  };
  if (xin) {
    // 冷灰蓝摄影棚：一块左前上方的大柔光箱 + 头顶一条横向长灯条（台面前沿和瓶肩的长条高光）
    // + 两侧竖灯条（几腿的竖向细高光）+ 背后低处一大片蓝灰亮墙（掠射角下台面反出蓝灰）。
    room.material.color.set(0x1b2128);
    panel(0xfff4ea, -10, 9, 10, 0.2, 9, 12, 5);   // 左前大柔光箱（主光，HDR）
    panel(0xfff4ea, -6, 9, 15, 10, 9, 0.2, 5);
    panel(0xeef3fa, 0, 14.9, 5, 26, 0.2, 1.6, 26);  // 头顶横向长灯条：台面前沿的长条高光
    panel(0xdde6f0, 0, 14.9, -2, 26, 0.2, 0.8, 8);
    panel(0x8693a3, 0, 4.5, -14.9, 30, 4, 0.2, 2.0); // 背后低处蓝灰亮墙：掠射角下台面反出蓝灰，往上渐暗
    panel(0x6a7888, 0, 8, -14.9, 30, 3, 0.2, 1.1);
    panel(0x4c5866, 0, 11, -14.9, 30, 3, 0.2, 0.55);
    panel(0xd0dae6, 11, 6, 13, 1.0, 14, 0.2, 7);  // 前方两侧竖灯条：几腿正面棱上的细高光
    panel(0xfff0e2, -12, 6, 13, 1.0, 14, 0.2, 5);
    panel(0xc8d6e6, 14.9, 6, 6, 0.2, 14, 1.0, 9);  // 右侧竖灯条（冷）：几腿的竖向细高光
    panel(0xfff0e2, -14.9, 6, 4, 0.2, 14, 1.0, 9); // 左侧竖灯条
  } else if (study) {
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
  if (id === 'xinzhongshi') {
    const stand = buildXinzhongshiStage();
    const cyc = buildXinzhongshiCyclorama();
    return { id, stand, cyc, topY: stand.topY, halfW: stand.halfW, halfD: stand.halfD };
  }
  const key = id === 'chinese_ming_table' ? 'chinese_ming_table' : 'wood_plinth';
  const stand = key === 'chinese_ming_table' ? buildMingTable(STAGE_B) : buildWoodColumn(STAGE_A, quality);
  const cyc = key === 'chinese_ming_table' ? buildMingRoom() : buildCyclorama(key);
  if (key === 'chinese_ming_table') {
    // 几架挪到真后墙旁；器皿仍在世界原点，由 stage-host.fit 把根节点 xz 抵消回来
    stand.group.position.set(MING_ROOM.standX, 0, MING_ROOM.standZ);
  }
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
  built.stand?.contact?.dispose?.();
  disposeObject3D(built.stand?.group);
  disposeObject3D(built.cyc);
  built.stand?.group?.removeFromParent();
  built.cyc?.removeFromParent();
}

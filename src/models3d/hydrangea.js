// 大花绣球（Hydrangea macrophylla）切花，真 3D。
// 花头直径 18–20 cm，外轮廓分成约 10 个鼓起的小簇。
// 小花不透明、有厚度，萼片外缘上翘，四瓣前后叠压。高档不超过 6 万面。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, rng, V3 } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';
import { barkTextures } from '../textures.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);

// 约 3/4 球。簇间要凹下去，球壳留出这截，外径才落在 18–20 cm。
const DOME_RX = 7.22;
const DOME_RY = 7.060;
const DOME_Y_MIN = -0.52;
const CENTER_LIFT = 2.55;
const SEPAL_LEN = 1.08;
// 单朵大约 2.1 cm，花心间距再收一点，邻居叠住，缝里不露背景。
const FLORET_MIN_GAP = 1.52;
const LEAF_LEN = 12;
const LEAF_HALF_W = 2.85;
const STEM_R0 = 0.33;

const geoCache = new Map();
const cached = (key, build) => geoCache.get(key) || (geoCache.set(key, build()), geoCache.get(key));

const stemMat = new THREE.MeshStandardMaterial({ color: 0x4a5536, roughness: 0.9, metalness: 0, vertexColors: true });
if (typeof document !== 'undefined') {
  const bark = barkTextures();
  // 树皮色贴图是灰的，乘上去会把褐绿压成近黑。只留法线做出木质起伏。
  stemMat.normalMap = bark.normal;
  stemMat.normalScale = new THREE.Vector2(0.55, 0.55);
}
const leafMaterial = new THREE.MeshStandardMaterial({
  name: 'hydrangea-leaf',
  color: 0x3e8a38,
  roughness: 0.22,
  metalness: 0.04,
  vertexColors: true,
});
applyOrganMaps(leafMaterial, 'leaf', 0.55);
const pedicelMat = new THREE.MeshStandardMaterial({ color: 0x5a6840, roughness: 0.86, vertexColors: true });

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** 褐绿。顶点把红抬到和绿差不多，避免乘出来像竹竿黄；蓝压低，但不要乘到发黑。 */
function stemTint(t) {
  const band = 0.5 + 0.5 * Math.sin(t * 47);
  const k = 0.9 + 0.06 * (1 - t);
  const brown = band > 0.82 ? 0.08 : 0;
  return [
    Math.min(1.4, k * (1.28 + brown)),
    Math.min(1.05, k * (0.9 - brown * 0.15)),
    Math.min(0.7, k * 0.4),
  ];
}

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

/** 拉开饱和度，色相不动。灰蓝会更接近钴蓝，粉和绿也更干净。 */
function vividColor(color, amount = 1.65) {
  const mx = Math.max(color.r, color.g, color.b);
  const mn = Math.min(color.r, color.g, color.b);
  const mid = (mx + mn) * 0.5;
  return new THREE.Color(
    clamp01(mid + (color.r - mid) * amount),
    clamp01(mid + (color.g - mid) * amount),
    clamp01(mid + (color.b - mid) * amount),
  );
}

function colorFamily(color) {
  const { r, g, b } = color;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (Math.min(r, g, b) > 0.7 && sat < 0.14) return 'white';
  if (r > Math.max(g, b) + 0.02) return 'pink';
  if (g > Math.max(r, b) + 0.02) return 'green';
  if (b > g && r >= g) return 'purple';
  return 'blue';
}

function vividAmount(family) {
  if (family === 'blue') return 2.0;
  if (family === 'purple') return 1.95;
  if (family === 'green') return 1.8;
  if (family === 'pink') return 2.35;
  return 1.1;
}

/** 蓝保持钴蓝：红明显低于绿。外缘只稍加红。粉压掉发灰的绿，收成玫红。 */
function displayCenter(base, family) {
  const center = vividColor(base, vividAmount(family));
  if (family === 'blue') {
    return new THREE.Color(
      Math.min(center.g * 0.86, center.r * 0.45 + 0.145),
      center.g * 0.8,
      Math.min(0.76, center.b * 0.9),
    );
  }
  if (family === 'pink') {
    return new THREE.Color(
      Math.min(1, center.r * 1.08),
      center.g * 0.45,
      Math.min(1, center.b * 0.72),
    );
  }
  return center;
}

function familyEdge(center, family) {
  if (family === 'white') return center.clone().lerp(new THREE.Color(0.93, 0.96, 0.94), 0.18);
  if (family === 'pink') return center.clone().lerp(new THREE.Color(1, 0.28, 0.48), 0.38);
  if (family === 'green') return center.clone().lerp(new THREE.Color(0.62, 1, 0.55), 0.26);
  if (family === 'purple') return center.clone().lerp(new THREE.Color(0.72, 0.58, 1), 0.22);
  return center.clone().lerp(new THREE.Color(0.32, 0.3, 0.95), 0.28);
}

/**
 * 花心到外缘：先把色款提纯，再只在下缘略变浅。主通道不变，所以蓝还是蓝。
 * rim 跟高度走：0 是上半球和正对镜头的赤道，1 才是底部一圈。
 */
export function hydrangeaRimColor(hex, rim) {
  const base = new THREE.Color(hex);
  const family = colorFamily(base);
  const center = displayCenter(base, family);
  const edge = familyEdge(center, family);
  const tt = smoothstep(0.48, 0.98, Math.min(1, Math.max(0, rim)));
  return center.clone().lerp(edge, tt);
}

/** 把方向收回 3/4 球里，避免松弛把花心推到切口以下。 */
function clampDome(p) {
  p.normalize();
  if (p.y > 0.992) {
    p.y = 0.992;
    p.normalize();
  }
  if (p.y < DOME_Y_MIN) {
    p.y = DOME_Y_MIN;
    const h = Math.hypot(p.x, p.z) || 1;
    const rad = Math.sqrt(Math.max(0, 1 - p.y * p.y));
    p.x = (p.x / h) * rad;
    p.z = (p.z / h) * rad;
  }
  return p;
}

/** 边缘提白：p∈[0,1] 写进 R 通道的 1–2，供花瓣着色器解码。其余分量 ≤ 1。 */
function edgePaleColor(body, pale, back) {
  const k = back ? 0.84 : 1;
  const c = [body * k, body * 0.985 * k, body * 0.95 * k].map((x) => Math.min(1, Math.max(0, x)));
  if (pale > 0) c[0] = 1 + Math.min(1, pale);
  return c;
}

/** 参数曲面绕序朝 -Y。浅碟凹面朝 +Y，翻过来才从球外看得见、也才被外面的光照亮。 */
function faceOutward(geo) {
  const arr = geo.index.array;
  for (let i = 0; i < arr.length; i += 3) {
    const tmp = arr[i + 1];
    arr[i + 1] = arr[i + 2];
    arr[i + 2] = tmp;
  }
  geo.index.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function sepalSurface(nu, nv) {
  // 近圆的椭圆瓣。根部互相盖住，外端收圆，瓣间留浅 V（深约瓣长三成）。
  return paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    const t = Math.min(1, Math.max(0, v));
    const a = 0.545;
    const b = 0.54;
    const zc = 0.58;
    // 先端停在椭圆 0.9 处，留一点宽度，低分段不会收成一根刺。
    const te = -1 + 1.9 * t;
    const z = zc + b * te;
    const vell = Math.max(0, 1 - te * te);
    const halfW = a * Math.sqrt(vell);
    const x = s * halfW;
    const along = Math.min(1, Math.max(0, (z - (zc - b)) / (2 * b)));
    const dish = -0.02 * along * along;
    const arch = 0.045 * Math.sin(Math.PI * along) * (1 - 0.55 * s * s);
    const sideUp = 0.012 * s * s * smoothstep(0.25, 0.7, along);
    // 先端收到瓣腹后面。侧面看轮廓时，露出来的是圆边，不是瓣尖。
    const tuck = -0.30 * Math.pow(smoothstep(0.5, 1, along), 1.2);
    out.set(x, dish + arch + sideUp + tuck, z);
  }, nu, nv, {
    thickness: 0,
    color: (u, v) => {
      const t = Math.min(1, Math.max(0, v));
      const across = Math.abs(u - 0.5) * 2;
      const body = 0.34 + 0.52 * Math.pow(t, 0.6) * (1 - 0.08 * across);
      // 边缘比中部亮一档，写进 R 的 1–2。
      const pale = 0.62 * Math.pow(across, 1.35) * smoothstep(0.15, 0.45, t);
      return edgePaleColor(Math.min(1, Math.max(0.22, body)), pale, false);
    },
  });
}

function sepalGeometry(nu, nv, thick) {
  const front = faceOutward(sepalSurface(nu, nv));
  if (!thick) return front;
  // 背面贴一层，萼片才有厚度，侧面也不会看成一张没背面的纸。
  const back = front.clone();
  const pos = back.attributes.position;
  const nrm = front.attributes.normal;
  const depth = 0.08;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) - nrm.getX(i) * depth,
      pos.getY(i) - nrm.getY(i) * depth,
      pos.getZ(i) - nrm.getZ(i) * depth,
    );
  }
  const arr = back.index.array;
  for (let i = 0; i < arr.length; i += 3) {
    const tmp = arr[i + 1];
    arr[i + 1] = arr[i + 2];
    arr[i + 2] = tmp;
  }
  // 背面不带亮边。轮廓上若侧到背面，看到的是暗面，不是一圈发白的假光面。
  const col = back.attributes.color;
  if (col) {
    for (let i = 0; i < col.count; i++) {
      const r = Math.min(1, col.getX(i));
      col.setXYZ(i, r * 0.76, col.getY(i) * 0.76, col.getZ(i) * 0.76);
    }
  }
  back.computeVertexNormals();
  return mergeGeometries([front, back], false);
}

/** 程序生成的脉纹和薄透感。没有 document 时（单测）就不贴。参考图不进仓库。 */
function sepalVeinMap() {
  if (typeof document === 'undefined') return null;
  return cached('sepal-vein-v1', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const g = canvas.getContext('2d');
    const wash = g.createRadialGradient(64, 78, 8, 64, 70, 78);
    wash.addColorStop(0, '#f7fbfb');
    wash.addColorStop(0.55, '#e7f0f2');
    wash.addColorStop(1, '#fbfcfc');
    g.fillStyle = wash;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(28, 64, 52, 0.9)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(64, 120);
    g.quadraticCurveTo(65, 68, 64, 14);
    g.stroke();
    g.lineWidth = 1.35;
    g.strokeStyle = 'rgba(36, 74, 58, 0.75)';
    for (let i = 0; i < 7; i++) {
      const y = 108 - i * 12;
      const spread = 8 + i * 7;
      g.beginPath();
      g.moveTo(64, y);
      g.quadraticCurveTo(64 + spread * 0.4, y - 8, 64 + spread, y - 22);
      g.moveTo(64, y);
      g.quadraticCurveTo(64 - spread * 0.4, y - 8, 64 - spread, y - 22);
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  });
}

function ensureIndex(geo) {
  if (!geo.index) {
    const n = geo.attributes.position.count;
    const idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  return geo;
}

function coloredPrimitive(geo, rgb) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(rgb, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return ensureIndex(geo);
}

function pistilParts() {
  // 点径是原来的一半。G 留得够高，乘上实例色后仍大于 1.15，着色器才认成花心。
  const eye = coloredPrimitive(new THREE.CircleGeometry(0.08, 8), [0.62, 24, 0.32]);
  const uv = eye.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.5);
  eye.rotateX(-Math.PI / 2);
  eye.translate(0, 0.18, 0);
  return [eye];
}

function floretGeometry(nu, nv, thick, withEye) {
    return cached(`floret-v48-${nu}x${nv}-${thick ? 1 : 0}-${withEye ? 1 : 0}`, () => {
    // 邻片只在基部略高，压住根部。外端分开，才看得出四瓣。
    const specs = [
      { yaw: 0, lift: 0.0, sc: 1 },
      { yaw: Math.PI / 2, lift: 0.028, sc: 0.98 },
      { yaw: Math.PI, lift: 0.008, sc: 0.99 },
      { yaw: Math.PI * 1.5, lift: 0.036, sc: 0.97 },
    ];
    const parts = [];
    for (const spec of specs) {
      const g = sepalGeometry(nu, nv, thick);
      g.applyMatrix4(new THREE.Matrix4().makeScale(spec.sc, 1, spec.sc));
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(0, spec.lift, 0));
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(spec.yaw));
      parts.push(g);
    }
    if (withEye) parts.push(...pistilParts());
    const merged = mergeGeometries(parts.map(ensureIndex), false);
    parts.forEach((g) => g.dispose());
    // 保留参数曲面自己的正反法线，不要在合并后再算一遍（正反面会互相抵消）。
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  });
}

function leafGeometry(seg) {
  const nu = Math.max(12, Math.round(16 * seg));
  const nv = Math.max(48, Math.round(64 * seg));
  return cached(`leaf-v8-${nu}x${nv}`, () => paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    const t = Math.min(1, Math.max(0, v));
    // 较长较尖的卵形：近基部宽，先端收到一个尖。
    let w = Math.sin(Math.PI * Math.pow(t, 0.82)) * Math.pow(1 - smoothstep(0.48, 1, t), 0.42);
    w *= smoothstep(0.0, 0.045, t);
    const teeth = Math.sin(t * Math.PI * 20);
    const edge = smoothstep(0.06, 0.12, t) * (1 - smoothstep(0.93, 0.99, t));
    w *= 1 + 0.055 * teeth * edge;
    const x = s * LEAF_HALF_W * w;
    const y = t * LEAF_LEN;
    const midrib = Math.exp(-((s * 7.2) ** 2)) * 0.46 * (1 - t * 0.15);
    const camber = (1 - s * s) * 0.16 * Math.sin(Math.PI * Math.pow(t, 0.8));
    const droop = 0.42 * t * t;
    out.set(x * (1 - 0.04 * t), y, camber - midrib - droop);
  }, nu, nv, {
    thickness: 0.06,
    color: (u, v, back) => {
      const rib = Math.exp(-(((u - 0.5) * 18) ** 2));
      const k = 1.02;
      if (back) return [0.72, 0.9, 0.58];
      return [k * 0.78 + rib * 0.28, k * 1.02 + rib * 0.22, k * 0.55 + rib * 0.04];
    },
  }));
}

function pedicelGeometry() {
  return cached('pedicel-v4', () => {
    const g = coloredPrimitive(new THREE.CylinderGeometry(0.04, 0.055, 1, 5, 1, true), [0.48, 0.5, 0.28]);
    g.translate(0, 0.5, 0);
    g.computeBoundingBox();
    return g;
  });
}

/**
 * 花瓣：R>1 是一点点提白。主色用材质色提饱和，外缘只在同色相里变浅。
 * 顶点色不再把整朵乘暗。背光补一层漫反射，不用 transmission。
 */
function addEdgeTranslucency(material) {
  // 不透明。alphaHash 会按透明度挖掉像素，萼片会变成贴纸，缝里透出背景。
  material.alphaHash = false;
  material.transparent = false;
  material.opacity = 1;
  material.depthWrite = true;
  material.depthTest = true;
  material.side = THREE.FrontSide;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float floretRim;\nattribute float floretHue;\nattribute float floretKind;\nattribute float floretShade;\nvarying float vFloretRim;\nvarying float vHue;\nvarying float vKind;\nvarying float vShade;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFloretRim = floretRim;\nvHue = floretHue;\nvKind = floretKind;\nvShade = floretShade;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vFloretRim;\nvarying float vHue;\nvarying float vKind;\nvarying float vShade;\nvec3 hydrangeaHsl(float h, float s, float l) {\n  float c = (1.0 - abs(2.0 * l - 1.0)) * s;\n  float hp = mod(h, 360.0) / 60.0;\n  float x = c * (1.0 - abs(mod(hp, 2.0) - 1.0));\n  vec3 rgb = hp < 1.0 ? vec3(c, x, 0.0) : hp < 2.0 ? vec3(x, c, 0.0) : hp < 3.0 ? vec3(0.0, c, x) : hp < 4.0 ? vec3(0.0, x, c) : hp < 5.0 ? vec3(x, 0.0, c) : vec3(c, 0.0, x);\n  return rgb + (l - c * 0.5);\n}',
      )
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR )
  float edgePale = clamp(max(max(vColor.r, vColor.g), vColor.b) - 1.0, 0.0, 1.0);
  vec3 src = clamp(vColor.rgb, vec3(0.0), vec3(1.0));
  vec3 d = diffuse;
  float mx = max(d.r, max(d.g, d.b));
  float mn = min(d.r, min(d.g, d.b));
  float mid = (mx + mn) * 0.5;
  float sat = mx - mn;
  float whiteW = step(0.70, mn) * step(sat, 0.14);
  float pinkW = (1.0 - whiteW) * step(0.02, d.r - max(d.g, d.b));
  float greenW = (1.0 - whiteW) * (1.0 - pinkW) * step(0.02, d.g - max(d.r, d.b));
  float purpleW = (1.0 - whiteW) * (1.0 - pinkW) * (1.0 - greenW) * step(0.0, d.b - d.g) * step(d.g, d.r + 0.001);
  float blueW = (1.0 - whiteW) * (1.0 - pinkW) * (1.0 - greenW) * (1.0 - purpleW);
  float amt = 2.0;
  amt = mix(amt, 1.1, whiteW);
  amt = mix(amt, 2.35, pinkW);
  amt = mix(amt, 1.8, greenW);
  amt = mix(amt, 1.95, purpleW);
  vec3 center = clamp(mix(vec3(mid), d, amt), 0.0, 1.0);
  center = mix(center, vec3(min(center.g * 0.86, center.r * 0.45 + 0.145), center.g * 0.8, min(0.76, center.b * 0.9)), blueW);
  center = mix(center, vec3(min(1.0, center.r * 1.08), center.g * 0.45, min(1.0, center.b * 0.72)), pinkW);
  vec3 edge = center;
  edge = mix(edge, mix(center, vec3(0.32, 0.30, 0.95), 0.28), blueW);
  edge = mix(edge, mix(center, vec3(0.72, 0.58, 1.0), 0.22), purpleW);
  edge = mix(edge, mix(center, vec3(0.62, 1.0, 0.55), 0.26), greenW);
  edge = mix(edge, mix(center, vec3(1.0, 0.28, 0.48), 0.38), pinkW);
  edge = mix(edge, mix(center, vec3(0.93, 0.96, 0.94), 0.18), whiteW);
  vec3 tinted = center * src;
  float bodyN = clamp(src.g / 0.985, 0.0, 1.0);
  float dotW = smoothstep(0.84, 0.94, edgePale);
  float eyeW = step(1.15, vColor.g);
  float rimAmt = smoothstep(0.55, 0.88, edgePale) * (1.0 - dotW) * (1.0 - eyeW);
  float heartAmt = (1.0 - smoothstep(0.0, 0.04, edgePale)) * (1.0 - dotW) * (1.0 - eyeW);
  // 粉蓝：色相 215–230，饱和度大约 0.35–0.5。少数高色相带一点紫，不要洗成灰白。
  float lit = smoothstep(0.12, 0.88, bodyN);
  float violet = smoothstep(236.0, 246.0, vHue);
  float hueSat = mix(0.62, 0.74, fract(vHue * 0.173));
  hueSat = mix(hueSat, 0.55, violet);
  float lightness = mix(0.44, 0.56, lit);
  float heartPale = (1.0 - smoothstep(0.0, 0.48, bodyN)) * (1.0 - eyeW);
  lightness = mix(lightness, max(0.36, lightness - 0.05), heartPale * 0.55);
  vec3 blueCol = hydrangeaHsl(vHue, hueSat, lightness);
  float cobalt = 1.0 - smoothstep(230.0, 240.0, vHue);
  blueCol.g = mix(blueCol.g, min(blueCol.g, blueCol.b * 0.94), cobalt * 0.22);
  blueCol *= mix(0.82, 1.0, clamp(vShade, 0.0, 1.0));
  tinted = mix(tinted, blueCol, blueW);
  vec3 blueRim = min(vec3(1.0), blueCol + vec3(0.07, 0.08, 0.05));
  tinted = mix(tinted, blueRim, blueW * rimAmt * 0.65);
  tinted = mix(tinted, vec3(0.72, 0.82, 0.97), dotW * 0.8 * (1.0 - eyeW));
  // 白：每朵花心自己偏黄绿。内层和未开的小花偏绿，散在整球，不要按视角涂成中心一块。
  float rim = clamp(vFloretRim, 0.0, 1.0);
  float seamW = (1.0 - smoothstep(0.32, 0.58, bodyN)) * (1.0 - dotW);
  float coreW = (1.0 - smoothstep(0.02, 0.22, edgePale)) * (1.0 - seamW) * (1.0 - dotW);
  float rimPale = smoothstep(0.15, 0.7, edgePale) * (1.0 - dotW);
  float young = smoothstep(0.45, 1.15, vKind);
  // 先端保持白。花心一段才进芹绿，范围停在萼片变宽之前，避免整朵发绿。
  // 约两成小花先铺淡蓝，花心的绿盖在上面。梯度用 bodyN，不跟视角。
  float floretHeart = (1.0 - smoothstep(0.42, 0.70, bodyN)) * (1.0 - eyeW) * (1.0 - young);
  float bluePick = smoothstep(0.62, 0.82, fract(vHue * 0.37));
  vec3 whiteCol = vec3(0.93, 0.95, 0.93);
  whiteCol = mix(whiteCol, vec3(0.52, 0.68, 0.98), bluePick * 0.55 * (1.0 - young));
  whiteCol = mix(whiteCol, vec3(0.58, 0.80, 0.36), floretHeart * 0.66);
  whiteCol = mix(whiteCol, vec3(0.52, 0.74, 0.34), young * 0.42);
  whiteCol = mix(whiteCol, vec3(0.42, 0.58, 0.28), smoothstep(1.45, 2.1, vKind) * 0.30);
  whiteCol = mix(whiteCol, vec3(0.58, 0.72, 0.98), rimPale * 0.18 * (1.0 - young) * (1.0 - floretHeart));
  whiteCol *= mix(0.80, 1.0, clamp(vShade, 0.0, 1.0));
  tinted = mix(tinted, whiteCol, whiteW);
  vec3 greenCol = vec3(0.40, 0.76, 0.34) * (0.76 + 0.24 * bodyN);
  greenCol = mix(greenCol, vec3(0.76, 0.94, 0.72), rimPale * 0.75);
  greenCol = mix(greenCol, vec3(0.28, 0.46, 0.24), seamW * 0.42);
  greenCol = mix(greenCol, vec3(0.68, 0.90, 0.60), dotW);
  tinted = mix(tinted, greenCol, greenW);
  tinted = mix(tinted, vec3(0.58, 0.72, 0.46), purpleW * max(coreW, dotW) * 0.30 * (1.0 - eyeW));
  // 蓝花淡蓝绿，白花淡黄绿。明度贴着花瓣，不再单独提亮。
  vec3 eyeCol = vec3(0.50, 0.64, 0.58);
  eyeCol = mix(eyeCol, vec3(0.74, 0.80, 0.52), whiteW);
  tinted = mix(tinted, eyeCol, eyeW);
  #ifdef USE_MAP
    vec3 veil = texture2D(map, vMapUv).rgb;
    float vein = clamp((0.72 - veil.g) * 3.2, 0.0, 1.0);
    tinted = mix(tinted, tinted * vec3(0.72, 0.78, 0.74), vein * 0.28 * (1.0 - eyeW));
  #endif
  float tt = smoothstep(0.48, 0.98, rim);
  vec3 edgeCol = mix(edge * src, min(vec3(1.0), blueCol + vec3(0.06, 0.07, 0.04)), blueW);
  edgeCol = mix(edgeCol, vec3(0.72, 0.84, 0.99), whiteW);
  edgeCol = mix(edgeCol, vec3(0.70, 0.90, 0.66), greenW);
  // 蓝不要按高度把底部整圈洗淡。亮边只留在每片萼片的外缘。
  float mixAmt = mix(tt, rimPale * 0.62 * (1.0 - young), whiteW);
  mixAmt = mix(mixAmt, rimPale * 0.22, blueW);
  diffuseColor.rgb = mix(tinted, edgeCol, mixAmt);
  diffuseColor.a = 1.0;
#elif defined( USE_COLOR_ALPHA )
  diffuseColor *= vColor;
#endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#if NUM_DIR_LIGHTS > 0
  float edgeLit = 0.0;
  #if defined( USE_COLOR )
    edgeLit = clamp(max(max(vColor.r, vColor.g), vColor.b) - 1.0, 0.0, 1.0);
  #endif
  float transmit = 0.0;
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * transmit * saturate(-dot(normal, directionalLights[0].direction));
  reflectedLight.indirectDiffuse += diffuseColor.rgb * transmit * 0.18;
#endif
#if defined( USE_COLOR )
  float eyeLit = step(1.15, vColor.g);
  float dotLit = smoothstep(0.84, 0.94, clamp(max(max(vColor.r, vColor.g), vColor.b) - 1.0, 0.0, 1.0));
  dotLit *= 1.0 - eyeLit;
  reflectedLight.directSpecular *= 0.0;
  reflectedLight.indirectSpecular *= 0.0;
  reflectedLight.indirectDiffuse *= mix(0.58, 1.0, dotLit);
  reflectedLight.directDiffuse *= 1.22;
#endif
#include <lights_fragment_end>
`,
      );
  };
  material.customProgramCacheKey = () => 'hydrangea-edge-v16-solid';
  material.userData.edgeTranslucent = true;
  material.userData.rimGradient = true;
  material.userData.gradientEdges = { mode: 'same-hue' };
  return material;
}

function basisAround(dir, xAxis, zAxis) {
  const helper = Math.abs(dir.dot(UP)) > 0.82 ? AXIS_X : UP;
  xAxis.crossVectors(helper, dir).normalize();
  zAxis.crossVectors(dir, xAxis).normalize();
}

/**
 * 3/4 球面上的均匀花心。黄金螺旋本来就匀，再把靠得太近的轻轻推开。
 * 返回单位方向。整圈旋转跟种子走，同一种子结果不变。
 */
function poissonDome(count, random) {
  const spin = random() * Math.PI * 2;
  const pts = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    let y = 1 - t * (1 - DOME_Y_MIN);
    y += (random() - 0.5) * 0.01;
    y = Math.min(0.985, Math.max(DOME_Y_MIN + 0.02, y));
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * GOLDEN + spin + (random() - 0.5) * 0.04;
    pts.push(clampDome(new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad)));
  }
  const minChord = FLORET_MIN_GAP / DOME_RX;
  for (let pass = 0; pass < 8; pass++) {
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const dx = pts[b].x - pts[a].x;
        const dy = pts[b].y - pts[a].y;
        const dz = pts[b].z - pts[a].z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= minChord * minChord || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const push = (minChord - d) * 0.45 / d;
        pts[a].x -= dx * push;
        pts[a].y -= dy * push;
        pts[a].z -= dz * push;
        pts[b].x += dx * push;
        pts[b].y += dy * push;
        pts[b].z += dz * push;
      }
    }
    for (const p of pts) clampDome(p);
  }
  return pts;
}

/** 里层花心错开半个步长，填在外层缺刻后面。 */
function innerDome(outer, count) {
  const ang = 0.48;
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const pts = [];
  const step = outer.length / count;
  for (let i = 0; i < count; i++) {
    const src = outer[Math.min(outer.length - 1, Math.floor(i * step + step * 0.5))];
    const p = new THREE.Vector3(src.x * c - src.z * s, src.y, src.x * s + src.z * c);
    pts.push(clampDome(p));
  }
  return pts;
}

function separateShell(pts, minD) {
  for (let a = 0; a < pts.length; a++) {
    for (let b = a + 1; b < pts.length; b++) {
      const dx = pts[b].x - pts[a].x;
      const dy = pts[b].y - pts[a].y;
      const dz = pts[b].z - pts[a].z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= minD * minD || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      const push = (minD - d) * 0.5 / d;
      pts[a].x -= dx * push;
      pts[a].y -= dy * push;
      pts[a].z -= dz * push;
      pts[b].x += dx * push;
      pts[b].y += dy * push;
      pts[b].z += dz * push;
    }
  }
}

function segmentsFor(petalScale, leafScale) {
  const ps = petalScale > 0 ? petalScale : 1;
  const ls = leafScale > 0 ? leafScale : 1;
  return {
    nu: 2,
    nv: ps >= 0.95 ? 6 : ps >= 0.75 ? 5 : 4,
    outer: ps >= 0.95 ? 188 : ps >= 0.75 ? 96 : 64,
    inner: ps >= 0.95 ? 62 : ps >= 0.75 ? 26 : 18,
    core: ps >= 0.95 ? 22 : ps >= 0.75 ? 8 : 8,
    florets: (ps >= 0.95 ? 188 : ps >= 0.75 ? 96 : 64)
      + (ps >= 0.95 ? 62 : ps >= 0.75 ? 26 : 18)
      + (ps >= 0.95 ? 22 : ps >= 0.75 ? 8 : 8),
    // 切花通常一对对生叶。高中低都是一对，只是叶面分段不同。
    leaves: 2,
  };
}

/** 叶面朝水平方向，尖端斜向外。正面镜头看见一对，侧面看见另一对。 */
function leafBasis(pos, yaw, pitch, roll) {
  const q = new THREE.Quaternion()
    .multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch))
    .multiply(new THREE.Quaternion().setFromAxisAngle(UP, roll));
  return new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1));
}

function addLeaf(B, curve, t, yaw, pitch, roll, scale, seg) {
  const p = curve.getPointAt(Math.min(0.985, Math.max(0.08, t)));
  const M = leafBasis(p, yaw, pitch, roll);
  const petLen = 1.5;
  const pet = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, petLen * 0.55, 0.03), V3(0, petLen, 0.01)]);
  B.add(taperTube(pet, (u) => 0.09 - 0.03 * u, 5, 5, { color: stemTint }), stemMat, M);
  const leafM = M.clone()
    .multiply(new THREE.Matrix4().makeTranslation(0, petLen * 0.92, 0))
    .multiply(new THREE.Matrix4().makeRotationX(0.08))
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  B.add(leafGeometry(seg), leafMaterial, leafM);
}

function buildHydrangea(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const seg = segmentsFor(ps, ls);
  const L = Math.max(8, length || 24);
  const stemLen = Math.max(12, L - 2.4);
  const B = new Builder();
  // 茎保持弯曲。花头一端只收掉大约一半倾斜：开口不要正对镜头，否则侧面会看见底洞。
  const curvePts = naturalCurve(stemLen, random, { bend: 0.2, wobble: 0.02 }).points.map((p) => p.clone());
  const prev = curvePts[curvePts.length - 2];
  const last = curvePts[curvePts.length - 1];
  // 花头一端收掉大约一半倾斜。开口不要正对镜头，侧面才看不见底洞。
  const straighten = 0.58;
  last.x = prev.x * straighten + last.x * (1 - straighten);
  last.z = prev.z * straighten + last.z * (1 - straighten);
  const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal');
  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1).normalize();
  const headX = new THREE.Vector3();
  const headZ = new THREE.Vector3();
  basisAround(dir, headX, headZ);
  const center = top.clone().addScaledVector(dir, CENTER_LIFT);
  // 主茎收到球壳下沿。分枝从切口再往下一点伸出，底口不必因此拉开。
  const shellY = DOME_Y_MIN * DOME_RY - SEPAL_LEN * 1.05;
  let tCut = 0.94;
  const rel = new THREE.Vector3();
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    rel.copy(curve.getPointAt(t)).sub(center);
    const along = rel.dot(dir);
    const radial = Math.hypot(rel.dot(headX), rel.dot(headZ));
    if (along > shellY && radial < DOME_RX * 0.72) {
      tCut = t;
      break;
    }
  }
  const stemPts = [];
  for (let i = 0; i <= 18; i++) stemPts.push(curve.getPointAt((tCut * i) / 18));
  const stemCurve = new THREE.CatmullRomCurve3(stemPts);
  const tubeSeg = Math.max(16, Math.round(26 * ps));
  B.add(taperTube(stemCurve, (t) => {
    const swell = 1 + 0.035 * Math.sin(t * Math.PI * 5.5);
    return STEM_R0 * (1 - 0.12 * t) * swell;
  }, tubeSeg, 12, { color: stemTint }), stemMat);
  const cutP = curve.getPointAt(tCut);
  const knob = coloredPrimitive(new THREE.IcosahedronGeometry(0.22, 1), [0.4, 0.44, 0.26]);
  B.add(knob, pedicelMat, new THREE.Matrix4().makeTranslation(cutP.x, cutP.y, cutP.z));
  knob.dispose();

  const accent = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.74,
    specularIntensity: 0.08,
    metalness: 0,
    // sheen 会在换色时被混进 45% 白，蓝会被洗成灰。这里关掉。
    sheen: 0,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.012,
  });
  accent.userData.role = 'petal';
  // 花瓣法线是很密的细纹。强度一大，远看就像脑纹，把一朵朵小花糊掉。
  // 细密法线会把大萼片画成脑纹。亮边和拱起已经有明暗，这里不再加皱纹。
  accent.normalMap = null;
  const veins = sepalVeinMap();
  if (veins) accent.map = veins;
  addEdgeTranslucency(accent);

  const outerNormals = poissonDome(seg.outer, random);
  const innerNormals = innerDome(outerNormals, seg.inner);
  const coreNormals = innerDome(outerNormals, seg.core);
  const phase = random() * Math.PI * 2;
  // 8–12 个小簇。簇心用黄金螺旋铺在球面上，和种子一起转。
  const CLUSTER_N = 10;
  const clusterDirs = [];
  for (let i = 0; i < CLUSTER_N; i++) {
    const t = (i + 0.5) / CLUSTER_N;
    let y = 1 - t * (1 - DOME_Y_MIN);
    y = Math.min(0.97, Math.max(DOME_Y_MIN + 0.14, y));
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * GOLDEN + phase;
    clusterDirs.push(new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad).normalize());
  }
  const clusterLift = (nl) => {
    let best = -1;
    for (const c of clusterDirs) best = Math.max(best, nl.dot(c));
    // 一圈邻居一起抬，外廓是圆包。单朵抬太高会在轮廓上侧立翘出去。
    const w = smoothstep(0.76, 0.96, best);
    return 0.85 + 1.45 * w;
  };
  const placeLayer = (normals, radiusScale, layer) => normals.map((nl) => {
    const horiz = Math.hypot(nl.x, nl.z);
    const th = Math.atan2(nl.z, nl.x);
    const rx = DOME_RX * radiusScale;
    const ry = DOME_RY * radiusScale;
    return {
      nl: nl.clone(),
      horiz,
      rx,
      ry,
      poke: false,
      inner: layer > 0,
      layer,
      scale: layer === 0 ? 1.32 : layer === 1 ? 1.18 : 1.08,
      local: new THREE.Vector3(nl.x * rx, nl.y * ry, nl.z * rx),
    };
  });
  const shells = [
    ...placeLayer(outerNormals, 1, 0),
    ...placeLayer(innerNormals, 1, 1),
    ...placeLayer(coreNormals, 1, 2),
  ];
  for (const layer of [0, 1, 2]) {
    const group = shells.filter((s) => s.layer === layer);
    const locals = group.map((s) => s.local);
    const minD = FLORET_MIN_GAP * (layer ? 0.78 : 1);
    for (let pass = 0; pass < 3; pass++) {
      separateShell(locals, minD);
      group.forEach((shell) => {
        const { local, rx, ry } = shell;
        const nx = local.x / rx;
        const ny = local.y / ry;
        const nz = local.z / rx;
        const len = Math.hypot(nx, ny, nz) || 1;
        const clamped = clampDome(new THREE.Vector3(nx / len, ny / len, nz / len));
        local.set(clamped.x * rx, clamped.y * ry, clamped.z * rx);
        shell.nl.copy(clamped);
      });
    }
  }
  // 下口只把过大的方位角缝收一点。整圈强行等高会在侧面透视里掉成台阶。
  const outerAll = shells.filter((s) => s.layer === 0);
  const rim = outerAll.filter((s) => s.nl.y < -0.38);
  if (rim.length >= 6) {
    const tooClose = (local, self) => outerAll.some((o) => o !== self && o.local.distanceTo(local) < 1.9);
    for (let pass = 0; pass < 4; pass++) {
      const ordered = rim
        .map((s) => ({ s, a: Math.atan2(s.nl.z, s.nl.x) }))
        .sort((p, q) => p.a - q.a);
      let widest = 0;
      let at = 0;
      for (let i = 0; i < ordered.length; i++) {
        const gap = (ordered[(i + 1) % ordered.length].a - ordered[i].a + Math.PI * 2) % (Math.PI * 2);
        if (gap > widest) {
          widest = gap;
          at = i;
        }
      }
      if (widest < 0.38) break;
      for (const side of [at, (at + 1) % ordered.length]) {
        const item = ordered[side];
        const nl = item.s.nl;
        const rad = Math.sqrt(Math.max(0, 1 - nl.y * nl.y));
        const dirSign = side === at ? 1 : -1;
        const na = item.a + dirSign * Math.min(0.08, widest * 0.15);
        const trial = new THREE.Vector3(Math.cos(na) * rad * item.s.rx, nl.y * item.s.ry, Math.sin(na) * rad * item.s.rx);
        if (tooClose(trial, item.s)) continue;
        nl.x = Math.cos(na) * rad;
        nl.z = Math.sin(na) * rad;
        item.s.local.copy(trial);
      }
    }
  }
  for (const shell of shells) {
    // 赤道和侧面保留簇起伏。开口那一圈收到簇的平均高度，半径不往里缩，底边才贴着同一张球面。
    const raw = clusterLift(shell.nl);
    const lowT = smoothstep(-0.15, -0.45, shell.nl.y);
    shell.lift = raw * (1 - 0.28 * lowT) + 0.1 * 0.28 * lowT;
  }
  const liftOuters = shells.filter((s) => s.layer === 0);
  for (let pass = 0; pass < 3; pass++) {
    for (const shell of liftOuters) {
      let low = Infinity;
      for (const o of liftOuters) {
        if (o === shell) continue;
        if (shell.nl.dot(o.nl) > 0.93 && o.lift < low) low = o.lift;
      }
      if (low < Infinity && shell.lift > low + 0.48) shell.lift = low + 0.48;
    }
  }
  for (const shell of shells) shell.local.addScaledVector(shell.nl, shell.lift);
  // 短侧底边若缺一截，把长侧底边镜像到球面上补上。补花贴着球面朝外，不推向镜头。
  {
    const bendH = new THREE.Vector3(top.x, 0, top.z);
    if (bendH.lengthSq() < 1e-4) bendH.set(1, 0, 0);
    bendH.normalize();
    const worldOf = (local) => new THREE.Vector3(
      headX.x * local.x + dir.x * local.y + headZ.x * local.z,
      headX.y * local.x + dir.y * local.y + headZ.y * local.z,
      headX.z * local.x + dir.z * local.y + headZ.z * local.z,
    );
    const toLocal = (w) => new THREE.Vector3(w.dot(headX), w.dot(dir), w.dot(headZ));
    const outers = shells.filter((s) => s.layer === 0);
    const info = outers.map((s) => {
      const w = worldOf(s.local);
      return { w, r: w.x * bendH.x + w.z * bendH.z };
    });
    const sideBand = DOME_RX * 0.575;
    const leftMin = Math.min(...info.filter((o) => o.r < -sideBand).map((o) => o.w.y));
    const rightMin = Math.min(...info.filter((o) => o.r > sideBand).map((o) => o.w.y));
    const shortSign = leftMin > rightMin ? -1 : 1;
    const occupied = info.map((o) => o.w.clone());
    const nearest = (p) => {
      let best = Infinity;
      for (const o of occupied) best = Math.min(best, o.distanceTo(p));
      return best;
    };
    const long = info
      .filter((o) => o.r * shortSign < -DOME_RX * 0.483 && o.w.y < -DOME_RY * 0.353)
      .sort((a, b) => a.w.y - b.w.y);
    let added = 0;
    const spawnOnDome = (w) => {
      if (added >= 6) return false;
      const raw = toLocal(w);
      const nx = raw.x / DOME_RX;
      const ny = raw.y / DOME_RY;
      const nz = raw.z / DOME_RX;
      const len = Math.hypot(nx, ny, nz) || 1;
      const nl = new THREE.Vector3(nx / len, ny / len, nz / len);
      if (nl.y > -0.2) return false;
      const lift = Math.min(clusterLift(nl), 1.05);
      const local = new THREE.Vector3(nl.x * DOME_RX, nl.y * DOME_RY, nl.z * DOME_RX).addScaledVector(nl, lift);
      const world = worldOf(local);
      if (nearest(world) < 1.75) return false;
      shells.push({
        nl,
        horiz: Math.hypot(nl.x, nl.z),
        rx: DOME_RX,
        ry: DOME_RY,
        poke: false,
        inner: false,
        layer: 0,
        scale: 1.12,
        local,
        lift,
      });
      occupied.push(world);
      added += 1;
      return true;
    };
    for (const o of long) {
      if (added >= 6) break;
      spawnOnDome(o.w.clone().addScaledVector(bendH, -2 * o.r));
    }
  }
  // 底部向花茎收拢，再往下弯一点。侧面是收圆的 3/4 球，不是一刀平切。
  for (const shell of shells) {
    const below = smoothstep(-0.04, -0.50, shell.nl.y);
    if (below <= 0) continue;
    const gather = 1 - 0.42 * below;
    shell.local.x *= gather;
    shell.local.z *= gather;
    shell.local.y -= 0.42 * below;
    const rx = shell.rx || DOME_RX;
    const ry = shell.ry || DOME_RY;
    const nx = shell.local.x / rx;
    const ny = shell.local.y / ry;
    const nz = shell.local.z / rx;
    const len = Math.hypot(nx, ny, nz) || 1;
    shell.nl.set(nx / len, ny / len, nz / len);
  }
  // 里层贴在外层下面 4 mm，缺口里看到的是暗一档的小花，不是光球壳。
  for (const shell of shells) {
    if (shell.layer === 0) continue;
    shell.local.addScaledVector(shell.nl, -0.4);
  }
  // 补花已经落位，再把外层单朵收进邻居 1.8 mm 以内。轮廓上不再有侧立翘出的尖。
  {
    const outers = shells.filter((s) => s.layer === 0);
    const refit = (shell) => {
      const rx = shell.rx || DOME_RX;
      const ry = shell.ry || DOME_RY;
      const nx = shell.local.x / rx;
      const ny = shell.local.y / ry;
      const nz = shell.local.z / rx;
      const len = Math.hypot(nx, ny, nz) || 1;
      shell.nl.set(nx / len, ny / len, nz / len);
    };
    const rad = outers.map((s) => s.local.length());
    for (let i = 0; i < outers.length; i++) {
      const neigh = [];
      for (let j = 0; j < outers.length; j++) {
        if (i === j) continue;
        if (outers[i].nl.dot(outers[j].nl) > 0.93) neigh.push(rad[j]);
      }
      if (neigh.length < 2) continue;
      neigh.sort((a, b) => a - b);
      const med = neigh[Math.floor(neigh.length / 2)];
      if (rad[i] > med + 0.22) {
        outers[i].local.multiplyScalar((med + 0.22) / rad[i]);
        refit(outers[i]);
      }
    }
    // 只加宽水平半径，底边高度不动，叶子的落点不变。花头直径回到 18 cm 以上。
    const horiz = outers.map((s) => Math.hypot(s.local.x, s.local.z)).sort((a, b) => a - b);
    const p70now = horiz[Math.floor(horiz.length * 0.7)] || DOME_RX;
    const p70target = 18.45 / 2 - SEPAL_LEN * 0.82;
    const widen = Math.min(1.08, Math.max(1, p70target / p70now));
    if (widen > 1.002) {
      for (const shell of shells) {
        shell.local.x *= widen;
        shell.local.z *= widen;
        refit(shell);
      }
    }
  }
  const protrude = CLUSTER_N;

  const outerShells = shells.filter((s) => !s.inner);
  const radii = outerShells.map((s) => Math.hypot(s.local.x, s.local.z)).sort((a, b) => a - b);
  const p50 = radii[Math.floor(radii.length * 0.5)] || DOME_RX;
  const p70 = radii[Math.floor(radii.length * 0.7)] || DOME_RX;
  const p90 = radii[Math.floor(radii.length * 0.9)] || DOME_RX;
  const headDiam = 2 * (p70 + SEPAL_LEN * 0.82);
  const outlineSpread = p50 > 0 ? (p90 - p50) / p50 : 0;

  const groups = { a: [], b: [], fill: [] };
  const pedicelMats = [];
  const tangent = new THREE.Vector3();
  let pedicelMax = 0;
  let minLocalY = 0;
  let rimMin = 1;
  let rimMax = 0;
  const outerPts = [];
  shells.forEach((shell) => {
    const { nl, local } = shell;
    const style = shell.inner ? 'b' : 'a';
    minLocalY = Math.min(minLocalY, local.y);
    const shellPos = center.clone()
      .addScaledVector(headX, local.x)
      .addScaledVector(dir, local.y)
      .addScaledVector(headZ, local.z);
    const face = headX.clone().multiplyScalar(nl.x)
      .addScaledVector(dir, nl.y)
      .addScaledVector(headZ, nl.z);
    if (face.lengthSq() < 1e-6) face.copy(dir);
    face.normalize();
    const value = 0.78 + random() * 0.4;
    const pick = random();
    // 粉蓝，成片后落在 215–230，少数再偏一点紫。凹处和靠里的小花压暗。
    const hue = pick < 0.5 ? [0.55, 0.95, 1.22] : pick < 0.78 ? [0.92, 0.78, 1.12] : [1.02, 0.68, 1.08];
    let hueDeg = 220 + pick * 8;
    if (pick > 0.94) hueDeg += (pick - 0.94) * 80;
    let shade = 1;
    if (shell.layer === 1) shade = 0.8;
    if (shell.layer === 2) shade = 0.74;
    const valley = 1 - smoothstep(1.0, 1.9, shell.lift || 0);
    shade *= 1 - 0.38 * valley;
    const depth = Math.min(0.06, (pick - 0.5) * 0.85);
    shade *= 1 - 0.22 * smoothstep(0.02, -0.28, depth);
    // 外层贴球面朝外。前后差一截，花与花才有层次，靠里的更暗。
    const stand = shell.layer === 2 ? -0.12 : shell.layer === 1 ? -0.05 : 0;
    const pos = shellPos.clone().addScaledVector(face, stand + depth);
    // 大小 ±15%。随机次数不变，叶子的种子不会被带跑。
    const s = shell.scale * (0.85 + random() * 0.30);
    // 下口的萼片缝对着开口。朝向再抖 ±20°，抖的是绕法线的转角，不把花面侧立起来。
    let roll = Math.PI / 4;
    if (nl.y < -0.05) {
      const qAlign = new THREE.Quaternion().setFromUnitVectors(UP, face);
      const ref = new THREE.Vector3(0, 0, 1).applyQuaternion(qAlign);
      const tangent = dir.clone().negate();
      tangent.addScaledVector(face, -tangent.dot(face));
      if (tangent.lengthSq() > 1e-6) {
        tangent.normalize();
        const cross = new THREE.Vector3().crossVectors(ref, tangent);
        const ang = Math.atan2(cross.dot(face), ref.dot(tangent));
        const blend = smoothstep(-0.05, -0.32, nl.y);
        const tipDown = ang + Math.PI / 4;
        roll = roll * (1 - blend) + tipDown * blend;
      }
    }
    roll += (random() - 0.5) * (40 * Math.PI / 180);
    // 渐变跟高度走。用水平半径的话，正对镜头的赤道会被涂成边缘色。
    const rim = Math.min(1, smoothstep(0.18, -0.5, nl.y));
    rimMin = Math.min(rimMin, rim);
    rimMax = Math.max(rimMax, rim);
    const c = new THREE.Color(
      Math.min(1.25, value * hue[0] * shade),
      Math.min(1.25, value * hue[1] * shade),
      Math.min(1.25, value * hue[2] * shade),
    );
    if (!shell.inner) outerPts.push(pos.clone());
    // 内层、花心，以及少数外层未开的小花。白花把它们涂绿，并散在整球上。
    const kind = shell.layer > 0 ? shell.layer : (pick > 0.88 ? 1 : 0);
    groups[style].push({
      matrix: matAlong(pos, face, roll, s),
      rim,
      color: c,
      hue: hueDeg,
      kind,
      shade,
      showEye: pick >= 0.5,
    });

    const pedLen = Math.min(0.98, Math.max(0.24, -stand * 0.9 + 0.24));
    pedicelMax = Math.max(pedicelMax, pedLen);
    // 花梗收到花球深处。露在花缝和轮廓上会变成白花里的黑点。
    pedicelMats.push(new THREE.Matrix4().makeScale(0.01, 0.01, 0.01).setPosition(center));
  });

  let minOuterGap = Infinity;
  for (let i = 0; i < outerPts.length; i++) {
    for (let j = i + 1; j < outerPts.length; j++) {
      minOuterGap = Math.min(minOuterGap, outerPts[i].distanceTo(outerPts[j]));
    }
  }

  const addFloretMesh = (items, outerTier, withEye) => {
    if (!items.length) return;
    const geo = floretGeometry(outerTier ? seg.nu : 2, outerTier ? seg.nv : 4, outerTier, withEye).clone();
    const rims = new Float32Array(items.length);
    const hues = new Float32Array(items.length);
    const kinds = new Float32Array(items.length);
    const shadeAttr = new Float32Array(items.length);
    items.forEach((item, i) => {
      rims[i] = item.rim;
      hues[i] = item.hue;
      kinds[i] = item.kind;
      shadeAttr[i] = item.shade;
    });
    geo.setAttribute('floretRim', new THREE.InstancedBufferAttribute(rims, 1));
    geo.setAttribute('floretHue', new THREE.InstancedBufferAttribute(hues, 1));
    geo.setAttribute('floretKind', new THREE.InstancedBufferAttribute(kinds, 1));
    geo.setAttribute('floretShade', new THREE.InstancedBufferAttribute(shadeAttr, 1));
    const florets = new THREE.InstancedMesh(geo, accent, items.length);
    florets.name = 'hydrangea-florets';
    items.forEach((item, i) => {
      florets.setMatrixAt(i, item.matrix);
      florets.setColorAt(i, item.color);
    });
    florets.instanceMatrix.needsUpdate = true;
    if (florets.instanceColor) florets.instanceColor.needsUpdate = true;
    florets.castShadow = true;
    florets.receiveShadow = true;
    florets.computeBoundingSphere();
    B.addObject(florets);
    floretCount += items.length;
  };
  let floretCount = 0;
  for (const style of ['a', 'b', 'fill']) {
    const items = groups[style];
    if (!items.length) continue;
    const outerTier = style === 'a';
    // 先放有花心的，包围盒测试读第一张网格。大约一半小花不带花心。
    addFloretMesh(items.filter((item) => item.showEye), outerTier, true);
    addFloretMesh(items.filter((item) => !item.showEye), outerTier, false);
  }

  const pedicels = new THREE.InstancedMesh(pedicelGeometry().clone(), pedicelMat, pedicelMats.length);
  pedicels.name = 'hydrangea-pedicels';
  pedicelMats.forEach((m, i) => pedicels.setMatrixAt(i, m));
  pedicels.instanceMatrix.needsUpdate = true;
  pedicels.castShadow = true;
  pedicels.receiveShadow = true;
  pedicels.computeBoundingSphere();
  B.addObject(pedicels);

  // 球内一层壳。十字缺口看到的是深色，不是亮背景。实例网格，避免被当成实心花核。
  {
    const geo = cached('hydrangea-kernel-v1', () => {
      const g = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, 2.4);
      g.computeVertexNormals();
      return g;
    });
    const tint = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    tint.getHSL(hsl);
    // #e6eef0 饱和度约 0.25，不能用 0.22 当白花门槛，否则会掉进下面的蓝壳。
    // 白壳用淡灰绿。环境光会把缝洗成发蓝的白，所以自发光压住反射，缝只比花瓣略暗。
    const whiteShell = hsl.l > 0.8 && hsl.s < 0.42;
    const blueShell = !whiteShell && hsl.h > 0.52 && hsl.h < 0.78;
    // 哑光，比花暗一档。不自发光、不吃环境高光，缝里才不会像半透明气球。
    const kernelCol = whiteShell
      ? new THREE.Color(0x9aa58c)
      : blueShell
        ? new THREE.Color(0x5c587f)
        : tint.clone().multiplyScalar(0.55);
    const mat = new THREE.MeshStandardMaterial({
      color: kernelCol,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0,
    });
    const kernel = new THREE.InstancedMesh(geo, mat, 1);
    kernel.name = 'hydrangea-kernel';
    const kernelR = DOME_RX * 0.72;
    kernel.setMatrixAt(0, matAlong(center, dir, 0, kernelR));
    kernel.instanceMatrix.needsUpdate = true;
    kernel.castShadow = false;
    kernel.receiveShadow = false;
    // 实例在花头上，包围球要跟着过去，否则会被视锥裁掉，缺口又透出背景。
    kernel.boundingSphere = new THREE.Sphere(center.clone(), kernelR + 0.4);
    kernel.frustumCulled = false;
    B.addObject(kernel);
  }

  // 花序分枝：从茎端散开，伸进花球底部。侧面能看见绿梗，而不是一颗球飘在茎上。
  {
    const origin = cutP.clone().addScaledVector(dir, 0.15);
    const branchN = ps >= 0.75 ? 8 : 5;
    for (let i = 0; i < branchN; i++) {
      const ang = phase + i * GOLDEN;
      const spread = 1.35 + (i % 3) * 0.55;
      const reach = 2.15 + (i % 4) * 0.38;
      const side = headX.clone().multiplyScalar(Math.cos(ang)).addScaledVector(headZ, Math.sin(ang));
      const end = origin.clone().addScaledVector(dir, reach).addScaledVector(side, spread);
      const mid = origin.clone().lerp(end, 0.45).addScaledVector(side, spread * 0.35);
      const branch = new THREE.CatmullRomCurve3([origin.clone(), mid, end]);
      const radSeg = ps >= 0.95 ? 5 : 4;
      B.add(taperTube(branch, (t) => 0.09 - 0.045 * t, 4, radSeg, { color: stemTint }), pedicelMat);
    }
  }

  const hang = SEPAL_LEN * 0.55;
  const undersideDrop = Math.max(0.9, -(CENTER_LIFT + minLocalY) + hang);
  // 叶尖向外并略向下，不要戳回花头里。pitch 大于 90°，局部 +Y 才会落到花头下方。
  const leafPlan = [{ gap: 3.4, scale: 1, pitch: 2.05 }];
  const curveLen = curve.getLength();
  const bendYaw = Math.atan2(top.z, top.x);
  // 对生叶的展开方向别正对镜头，也别完全侧对。正侧两面都能看见叶面。
  const baseYaw = bendYaw + 1.5 + (random() - 0.5) * 0.15;
  const leafGaps = [];
  const leafLens = [];
  const leafPairs = [];
  const leafAttachT = [];
  let leaves = 0;
  leafPlan.forEach((slot, pair) => {
    const dist = undersideDrop + slot.gap;
    const t = 1 - dist / curveLen;
    const yaw = baseYaw + pair * (Math.PI / 2);
    const pitch = slot.pitch + (random() - 0.5) * 0.06;
    for (const side of [0, 1]) {
      const roll = (side === 0 ? 0.12 : -0.12) + (random() - 0.5) * 0.05;
      addLeaf(B, curve, t, yaw + side * Math.PI, pitch, roll, slot.scale, ps);
      leaves++;
    }
    leafGaps.push(slot.gap);
    leafLens.push(LEAF_LEN * slot.scale);
    leafPairs.push({ gap: slot.gap, len: LEAF_LEN * slot.scale, yaw, t });
    leafAttachT.push(t);
  });

  const head = center.clone();
  return {
    B,
    head,
    headR: headDiam / 2,
    stemR: STEM_R0,
    stemMat,
    accent: [accent],
    smallMats: [pedicelMat],
    stats: {
      florets: floretCount,
      minOuterGap,
      petals: floretCount * 4,
      leaves,
      pedicels: pedicelMats.length,
      span: SEPAL_LEN * 1.9,
      pedicelMax,
      protrude,
      leafGaps,
      leafLens,
      leafPairs,
      leafAttachT,
      headDiam,
      undersideDrop,
      outlineSpread,
      rimMin,
      rimMax,
      tipOffset: Math.hypot(top.x, top.z),
      aspect: (DOME_RY * (1 - DOME_Y_MIN)) / (2 * DOME_RX),
      hollow: true,
    },
  };
}

export const HYDRANGEA = {
  hydrangea: {
    name: '绣球',
    tag: '精细建模',
    en: 'Hydrangea macrophylla · true 3D',
    cat: 'main',
    defLen: 24,
    colors: ['#8fa6d6', '#b7a6d6', '#e6eef0', '#d97fa6', '#a6c48a'],
    colorNames: ['蓝', '淡紫', '白', '粉', '绿'],
    note: '大花绣球切花：花头是大约四分之三的圆球，直径 18–20 cm。小花 180–250 朵，每朵 2.5–3 cm，四片宽圆萼片叠成浅碟，花心是深蓝或黄绿小点。蓝是天蓝到粉蓝，白偏暖。叶一对，尖卵形，中深绿。茎细，褐绿，略弯。花期与价格仍用绣球数据条目。',
  },
};

export function buildHydrangeaPlant(type, length, seed, color, detail) {
  const spec = HYDRANGEA[type] || HYDRANGEA.hydrangea;
  const built = buildHydrangea(length || spec.defLen, rng((seed || 1) >>> 0), color || spec.colors[0], detail);
  const g = built.B.build();
  g.userData = {
    head: built.head,
    headR: built.headR,
    stemR: built.stemR,
    stemMat: built.stemMat,
    accent: built.accent,
    type: 'hydrangea',
    stats: built.stats,
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false) {
    const small = new Set(built.smallMats);
    g.traverse((o) => {
      if (o.isMesh && small.has(o.material)) o.castShadow = false;
    });
  }
  return g;
}

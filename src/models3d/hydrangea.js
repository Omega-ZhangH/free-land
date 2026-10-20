// 大花绣球（Hydrangea macrophylla）切花，真 3D。v3：花市切花的扁半球，不是硬圆球。
// 花头水平直径大约 15–20 cm，竖向压扁，边缘半径参差，有些小花探出轮廓。
// 每朵四片宽圆萼片互相叠压，边缘上翻或下垂，花心一颗小蕊；小花撑离球面，不贴成一层皮。
// 颜色按所选色款从花心过渡到边缘（粉→绿、紫→蓝、蓝→青、白→淡绿、绿→蓝绿）。
// 叶只留花头下方 1–2 对对生短叶。茎加粗，褐绿，带树皮。
// 小花用 InstancedMesh，三角形随 modelDetail().petalScale / leafScale 分档。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, rng, V3 } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';
import { barkTextures } from '../textures.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);

// 扁半球壳。水平半径约 7.7 cm；竖向明显更扁。yMin 略小于 0，下缘松松包一点，不是整球。
const DOME_RX = 7.55;
const DOME_RY = 6.05;
const DOME_Y_MIN = -0.1;
const CENTER_LIFT = 0.55;
const SEPAL_LEN = 1.58;
const LEAF_LEN = 7.5;
const LEAF_HALF_W = 2.15;
const STEM_R0 = 1.18;

// 边缘目标色（sRGB）。着色器里用同一组 THREE.Color 的线性分量，避免和 JS 各写一套。
const EDGE_HEX = {
  pink: '#6e9a5e',
  purple: '#4f6ed0',
  blue: '#79c2a4',
  green: '#3d8f86',
  white: '#c6d9a4',
};
const EDGE_LINEAR = Object.fromEntries(Object.entries(EDGE_HEX).map(([k, hex]) => {
  const c = new THREE.Color(hex);
  return [k, [c.r, c.g, c.b]];
}));

const geoCache = new Map();
const cached = (key, build) => geoCache.get(key) || (geoCache.set(key, build()), geoCache.get(key));

const stemMat = new THREE.MeshStandardMaterial({ color: 0x6a7044, roughness: 0.94, metalness: 0, vertexColors: true });
if (typeof document !== 'undefined') {
  const bark = barkTextures();
  stemMat.map = bark.map;
  stemMat.normalMap = bark.normal;
  stemMat.normalScale = new THREE.Vector2(1.25, 1.25);
}
const leafMaterial = new THREE.MeshStandardMaterial({ name: 'hydrangea-leaf', color: 0x3c5a30, roughness: 0.58, vertexColors: true });
applyOrganMaps(leafMaterial, 'leaf', 0.65);
const pedicelMat = new THREE.MeshStandardMaterial({ color: 0x6a7048, roughness: 0.82, vertexColors: true });

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** 树皮：沿茎长有褐、绿两色斑，不是一根纯色管子。 */
function stemTint(t) {
  const band = 0.5 + 0.5 * Math.sin(t * 53);
  const fleck = 0.5 + 0.5 * Math.sin(t * 131 + 1.7);
  const k = 0.78 + 0.14 * (1 - t);
  const brown = band > 0.66 ? 0.18 : fleck > 0.82 ? 0.1 : 0;
  return [
    Math.min(1, k * (0.92 + brown)),
    Math.min(1, k * (1.05 - brown * 0.35)),
    Math.min(1, k * 0.58),
  ];
}

/**
 * 由材质线性色判断往哪种边缘色走。权重和着色器里的 smoothstep 阈值一致。
 * @param {THREE.Color} color
 */
export function hydrangeaEdgeWeights(color) {
  const { r, g, b } = color;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const sat = mx - mn;
  const whiteW = 1 - smoothstep(0.05, 0.18, sat);
  const pinkW = (1 - whiteW) * smoothstep(0.04, 0.18, r - Math.max(g, b));
  const greenW = (1 - whiteW) * smoothstep(0.04, 0.16, g - Math.max(r, b));
  const rb = Math.min(r, b) - g;
  const purpleW = (1 - whiteW) * (1 - pinkW) * smoothstep(0, 0.12, rb) * smoothstep(0.45, 0.72, r / Math.max(b, 0.001));
  const blueW = (1 - whiteW) * (1 - purpleW) * (1 - pinkW) * smoothstep(0.04, 0.18, b - Math.max(r, g));
  return { whiteW, pinkW, purpleW, blueW, greenW };
}

function edgeTarget(base) {
  const w = hydrangeaEdgeWeights(base);
  const names = ['pink', 'purple', 'blue', 'green', 'white'];
  const weights = [w.pinkW, w.purpleW, w.blueW, w.greenW, w.whiteW];
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum < 0.001) return base.clone();
  const edge = new THREE.Color(0, 0, 0);
  names.forEach((name, i) => {
    const e = EDGE_LINEAR[name];
    edge.r += e[0] * weights[i];
    edge.g += e[1] * weights[i];
    edge.b += e[2] * weights[i];
  });
  edge.multiplyScalar(1 / sum);
  return edge;
}

/** 花心（rim=0）保持所选颜色，边缘（rim=1）过渡到该色款的边缘色。 */
export function hydrangeaRimColor(hex, rim) {
  const base = new THREE.Color(hex);
  const edge = edgeTarget(base);
  const tt = smoothstep(0.22, 0.94, Math.min(1, Math.max(0, rim)));
  return base.clone().lerp(edge, tt * 0.92);
}

/** 倒卵圆萼片：基部就有宽度，中上部最宽，先端圆弧收回。 */
function sepalProfile(v) {
  const base = 0.42 + 0.58 * Math.sqrt(Math.min(1, v / 0.12));
  const mid = Math.sin(Math.PI * Math.pow(Math.min(1, v), 0.58));
  const body = Math.pow(Math.max(0.001, mid), 0.32);
  const tipBlend = smoothstep(0.52, 0.74, v);
  const q = Math.max(0, (v - 0.55) / 0.45);
  const roundTip = Math.sqrt(Math.max(0, 1 - q * q));
  const shaped = body * (1 - tipBlend) + roundTip * tipBlend;
  return base * (0.55 + 0.45 * shaped);
}

/** 边缘提白：p∈[0,1] 写进 R 通道的 1–2，供花瓣着色器解码。其余分量 ≤ 1。 */
function edgePaleColor(body, pale, back) {
  const k = back ? 0.84 : 1;
  const c = [body * k, body * 0.985 * k, body * 0.95 * k].map((x) => Math.min(1, Math.max(0, x)));
  if (pale > 0) c[0] = 1 + Math.min(1, pale);
  return c;
}

function sepalGeometry(nu, nv, len, halfW, curl, lift) {
  return paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    const profile = sepalProfile(v);
    const margin = s * s;
    const x = s * halfW * profile;
    // 先端中脉更长、两侧收回，轮廓是圆瓣而不是方片。
    const tip = smoothstep(0.58, 1, v);
    const z = 0.06 + v * len * (1 - 0.16 * tip * margin);
    // 中脉拱起离开切平面；边缘按 curl 上翻或下垂。一层的高度差由 lift 给出。
    const bow = 0.2 * len * Math.sin(Math.PI * Math.min(1, v)) * (1 - 0.72 * margin);
    const edgeRoll = curl * (0.2 + 0.8 * Math.pow(Math.abs(s), 1.25)) * Math.pow(v, 0.82) * len * 0.58;
    const y = lift + bow + edgeRoll;
    out.set(x * (1 - 0.05 * v * v), y, z);
  }, nu, nv, {
    thickness: 0.05,
    color: (u, v, back) => {
      const across = Math.abs(u - 0.5) * 2;
      const tip = Math.pow(v, 1.15);
      const edge = Math.min(1, Math.max(across * 0.92, tip));
      const vein = Math.exp(-(((u - 0.5) * 8) ** 2)) * (1 - v * 0.65) * 0.1;
      const body = 0.74 + 0.22 * Math.pow(v, 0.5) - vein;
      const pale = (back ? 0.45 : 0.85) * Math.pow(edge, 1.4);
      return edgePaleColor(body, pale, back);
    },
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
  const parts = [];
  const eye = coloredPrimitive(new THREE.SphereGeometry(0.1, 6, 5), [0.98, 0.86, 0.34]);
  eye.translate(0, 0.16, 0.04);
  parts.push(eye);
  for (let i = 0; i < 4; i++) {
    const anther = coloredPrimitive(new THREE.SphereGeometry(0.038, 4, 3), [0.96, 0.76, 0.26]);
    const ang = i * Math.PI * 2 / 4 + 0.4;
    anther.translate(Math.cos(ang) * 0.1, 0.2, Math.sin(ang) * 0.1);
    parts.push(anther);
  }
  return parts;
}

function floretGeometry(nu, nv, style) {
  return cached(`floret-v3-${nu}x${nv}-${style}`, () => {
    const curls = style === 'down'
      ? [-0.9, -0.55, -1.05, -0.4]
      : style === 'mix'
        ? [0.85, -0.75, 0.4, -0.95]
        : [0.8, 0.42, 0.95, 0.55];
    const lifts = [0, 0.15, 0.05, 0.2];
    const yaws = [0.14, Math.PI / 2 - 0.1, Math.PI + 0.16, Math.PI * 1.5 + 0.06];
    const parts = [];
    const specs = [
      [yaws[0], SEPAL_LEN, SEPAL_LEN * 0.86, curls[0], lifts[0]],
      [yaws[1], SEPAL_LEN * 0.94, SEPAL_LEN * 0.78, curls[1], lifts[1]],
      [yaws[2], SEPAL_LEN * 0.97, SEPAL_LEN * 0.82, curls[2], lifts[2]],
      [yaws[3], SEPAL_LEN * 0.91, SEPAL_LEN * 0.74, curls[3], lifts[3]],
    ];
    for (const [yaw, len, halfW, curl, lift] of specs) {
      const g = sepalGeometry(nu, nv, len, halfW, curl, lift);
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw));
      parts.push(g);
    }
    parts.push(...pistilParts());
    const neck = coloredPrimitive(new THREE.CylinderGeometry(0.05, 0.08, 0.22, 5, 1, true), [0.7, 0.76, 0.46]);
    neck.translate(0, -0.12, 0);
    parts.push(neck);
    const merged = mergeGeometries(parts.map(ensureIndex), false);
    parts.forEach((g) => g.dispose());
    // 保留参数曲面自己的正反法线，不要在合并后再算一遍（正反面会互相抵消）。
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  });
}

function leafGeometry(seg) {
  const nu = Math.max(5, Math.round(9 * seg));
  const nv = Math.max(7, Math.round(14 * seg));
  return cached(`leaf-v3-${nu}x${nv}`, () => paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    // 卵形、不太宽：中下部最宽，先端渐尖，基部圆，边缘有浅锯齿。
    const ovate = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, v), 0.7)), 0.85);
    const base = Math.min(1, v / 0.12);
    let w = ovate * (0.5 + 0.5 * Math.sqrt(base));
    const teeth = Math.pow(Math.abs(Math.sin(v * Math.PI * 11)), 0.55);
    w *= 1 - 0.08 * teeth * Math.min(1, v * 4) * (1 - Math.pow(v, 1.4));
    const x = s * LEAF_HALF_W * w;
    const y = v * LEAF_LEN;
    const fold = Math.abs(x) * 0.16;
    const midrib = (1 - s * s) * 0.12 * (1 - v * 0.35);
    const droop = 0.42 * v * v;
    out.set(x, y, fold - droop - midrib);
  }, nu, nv, {
    thickness: 0.05,
    color: (u, v, back) => {
      const vein = Math.exp(-(((u - 0.5) * 10) ** 2)) * 0.08;
      const k = (0.82 + 0.16 * v) - vein;
      return back ? [0.76, 0.86, 0.68] : [k * 0.88, k, k * 0.76];
    },
  }));
}

function pedicelGeometry() {
  return cached('pedicel-v3', () => {
    const g = coloredPrimitive(new THREE.CylinderGeometry(0.055, 0.09, 1, 5, 1, true), [0.88, 0.94, 0.72]);
    g.translate(0, 0.5, 0);
    g.computeBoundingBox();
    return g;
  });
}

function glslVec(rgb) {
  return `vec3(${rgb.map((n) => n.toFixed(4)).join(', ')})`;
}

/**
 * 花瓣边缘：R>1 的部分是提白量。花头渐变看 vFloretRim：花心保持材质色，边缘混向色款目标色。
 * 背光时边缘再补一层漫反射（不用 transmission，避免整朵半透明排序）。
 */
function addEdgeTranslucency(material) {
  material.alphaHash = true;
  material.transparent = false;
  material.depthWrite = true;
  const pink = glslVec(EDGE_LINEAR.pink);
  const purple = glslVec(EDGE_LINEAR.purple);
  const blue = glslVec(EDGE_LINEAR.blue);
  const green = glslVec(EDGE_LINEAR.green);
  const white = glslVec(EDGE_LINEAR.white);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float floretRim;\nvarying float vFloretRim;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFloretRim = floretRim;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vFloretRim;',
      )
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR )
  float edgePale = clamp(max(max(vColor.r, vColor.g), vColor.b) - 1.0, 0.0, 1.0);
  vec3 src = min(vColor.rgb, vec3(1.0));
  vec3 tinted = diffuse * src;
  tinted = mix(tinted, vec3(1.0), edgePale);
  float rim = clamp(vFloretRim, 0.0, 1.0);
  float tt = smoothstep(0.22, 0.94, rim);
  vec3 d = diffuse;
  float mx = max(d.r, max(d.g, d.b));
  float mn = min(d.r, min(d.g, d.b));
  float sat = mx - mn;
  float whiteW = 1.0 - smoothstep(0.05, 0.18, sat);
  float pinkW = (1.0 - whiteW) * smoothstep(0.04, 0.18, d.r - max(d.g, d.b));
  float greenW = (1.0 - whiteW) * smoothstep(0.04, 0.16, d.g - max(d.r, d.b));
  float rb = min(d.r, d.b) - d.g;
  float purpleW = (1.0 - whiteW) * (1.0 - pinkW) * smoothstep(0.0, 0.12, rb) * smoothstep(0.45, 0.72, d.r / max(d.b, 0.001));
  float blueW = (1.0 - whiteW) * (1.0 - purpleW) * (1.0 - pinkW) * smoothstep(0.04, 0.18, d.b - max(d.r, d.g));
  vec3 acc = ${pink} * pinkW + ${purple} * purpleW + ${blue} * blueW + ${green} * greenW + ${white} * whiteW;
  float wsum = pinkW + purpleW + blueW + greenW + whiteW;
  vec3 edge = wsum > 0.001 ? acc / wsum : d;
  vec3 edgeShaded = edge * mix(src, vec3(1.0), 0.4);
  diffuseColor.rgb = mix(tinted, edgeShaded, tt * 0.92);
  diffuseColor.a *= mix(1.0, 0.55, smoothstep(0.2, 1.0, edgePale));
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
  float transmit = 0.1 + 0.62 * edgeLit;
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * transmit * saturate(-dot(normal, directionalLights[0].direction));
  reflectedLight.indirectDiffuse += diffuseColor.rgb * transmit * 0.18;
#endif
#include <lights_fragment_end>`,
      );
  };
  material.customProgramCacheKey = () => 'hydrangea-edge-v3';
  material.userData.edgeTranslucent = true;
  material.userData.rimGradient = true;
  material.userData.gradientEdges = EDGE_HEX;
  return material;
}

function basisAround(dir, xAxis, zAxis) {
  const helper = Math.abs(dir.dot(UP)) > 0.82 ? AXIS_X : UP;
  xAxis.crossVectors(helper, dir).normalize();
  zAxis.crossVectors(dir, xAxis).normalize();
}

/** 扁半球上的采样。水平角和高度都带抖动，轮廓不会收成整齐的纬线。 */
function domeSamples(count, random) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    let y = 1 - t * (1 - DOME_Y_MIN);
    y += (random() - 0.5) * 0.04;
    y = Math.min(0.992, Math.max(DOME_Y_MIN + 0.01, y));
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * GOLDEN + (random() - 0.5) * 0.26;
    pts.push(new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad));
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
    nu: ps >= 0.95 ? 6 : ps >= 0.75 ? 4 : 3,
    nv: ps >= 0.95 ? 5 : ps >= 0.75 ? 4 : 3,
    florets: ps >= 0.95 ? 236 : ps >= 0.75 ? 148 : 96,
    // 叶对生。高档两对，中低档一对。都贴在花头下面，没有茎中段的散叶。
    leaves: ls >= 0.9 ? 4 : 2,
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
  const petLen = 0.85;
  const pet = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, petLen * 0.55, 0.04), V3(0, petLen, 0.02)]);
  B.add(taperTube(pet, (u) => 0.14 - 0.04 * u, 5, 5, { color: stemTint }), stemMat, M);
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
  const curve = naturalCurve(stemLen, random, { bend: 0.004, wobble: 0.002 });
  const tubeSeg = Math.max(16, Math.round(26 * ps));
  B.add(taperTube(curve, (t) => {
    const swell = 1 + 0.035 * Math.sin(t * Math.PI * 5.5);
    return (STEM_R0 - 0.22 * t) * swell;
  }, tubeSeg, 12, { color: stemTint }), stemMat);

  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1).normalize();
  const headX = new THREE.Vector3();
  const headZ = new THREE.Vector3();
  basisAround(dir, headX, headZ);
  const center = top.clone().addScaledVector(dir, CENTER_LIFT);
  const knob = coloredPrimitive(new THREE.IcosahedronGeometry(0.75, 1), [0.58, 0.58, 0.38]);
  B.add(knob, pedicelMat, new THREE.Matrix4().makeTranslation(top.x, top.y, top.z).multiply(new THREE.Matrix4().makeTranslation(dir.x * 0.15, dir.y * 0.15, dir.z * 0.15)));
  knob.dispose();

  const accent = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.52,
    metalness: 0,
    sheen: 0.42,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.035,
  });
  accent.userData.role = 'petal';
  applyOrganMaps(accent, 'petal', 0.22);
  addEdgeTranslucency(accent);

  const normals = domeSamples(seg.florets, random);
  const phase = random() * Math.PI * 2;
  const shells = normals.map((nl) => {
    const horiz = Math.hypot(nl.x, nl.z);
    const th = Math.atan2(nl.z, nl.x);
    const loosen = smoothstep(0.32, 0.82, horiz);
    const scallop = 1 + (0.07 * Math.sin(th * 3 + phase) + 0.045 * Math.sin(th * 7 + phase * 1.7)) * (0.25 + 0.75 * loosen);
    let rx = DOME_RX * scallop * (0.96 + random() * (0.05 + 0.16 * loosen));
    const ry = DOME_RY * (0.96 + random() * (0.04 + 0.08 * loosen));
    const poke = horiz > 0.58 && random() < 0.48;
    if (poke) rx *= 1.08 + random() * 0.14;
    return {
      nl,
      horiz,
      rx,
      ry,
      poke,
      local: new THREE.Vector3(nl.x * rx, nl.y * ry, nl.z * rx),
    };
  });
  const locals = shells.map((s) => s.local);
  for (let pass = 0; pass < 3; pass++) separateShell(locals, 0.78);

  const radii = shells.map((s) => Math.hypot(s.local.x, s.local.z)).sort((a, b) => a - b);
  const p50 = radii[Math.floor(radii.length * 0.5)] || DOME_RX;
  const p70 = radii[Math.floor(radii.length * 0.7)] || DOME_RX;
  const p90 = radii[Math.floor(radii.length * 0.9)] || DOME_RX;
  const headDiam = 2 * (p70 + SEPAL_LEN * 0.7);
  const outlineSpread = p50 > 0 ? (p90 - p50) / p50 : 0;

  const groups = { up: [], down: [], mix: [] };
  const pedicelMats = [];
  const tangent = new THREE.Vector3();
  let pedicelMax = 0;
  let protrude = 0;
  let minLocalY = 0;
  let rimMin = 1;
  let rimMax = 0;
  shells.forEach((shell) => {
    const { nl, horiz, poke, local } = shell;
    let style;
    if (horiz > 0.72) style = random() < 0.58 ? 'down' : random() < 0.55 ? 'mix' : 'up';
    else if (horiz < 0.38) style = random() < 0.72 ? 'up' : 'mix';
    else style = random() < 0.36 ? 'up' : random() < 0.58 ? 'down' : 'mix';
    if (poke) protrude++;
    minLocalY = Math.min(minLocalY, local.y);
    const shellPos = center.clone()
      .addScaledVector(headX, local.x)
      .addScaledVector(dir, local.y)
      .addScaledVector(headZ, local.z);
    const face = headX.clone().multiplyScalar(nl.x)
      .addScaledVector(dir, nl.y * (DOME_RX / DOME_RY))
      .addScaledVector(headZ, nl.z);
    if (face.lengthSq() < 1e-6) face.copy(dir);
    face.normalize();
    if (nl.y < 0.2) face.addScaledVector(dir, -0.65 * (0.2 - nl.y)).normalize();
    const helper = Math.abs(face.dot(dir)) > 0.92 ? headX : dir;
    tangent.crossVectors(helper, face).normalize();
    const tilt = style === 'down' ? -0.62 : style === 'up' ? 0.38 : (random() - 0.42) * 1.05;
    face.addScaledVector(dir, tilt * (0.3 + horiz));
    face.addScaledVector(tangent, (random() - 0.5) * 0.85);
    face.normalize();
    const stand = 0.18 + random() * 0.42 + (poke ? 0.2 : 0);
    const pos = shellPos.clone().addScaledVector(face, stand);
    const s = (0.78 + random() * 0.36) * (poke ? 0.94 : 1);
    const roll = random() * Math.PI * 2;
    const rim = Math.min(1, horiz / 0.7 + (poke ? 0.18 : 0));
    rimMin = Math.min(rimMin, rim);
    rimMax = Math.max(rimMax, rim);
    const c = new THREE.Color(1, 1, 1);
    c.offsetHSL((random() - 0.5) * 0.015, (random() - 0.5) * 0.03, (random() - 0.5) * 0.03);
    groups[style].push({ matrix: matAlong(pos, face, roll, s), rim, color: c });

    const pedLen = Math.min(0.98, Math.max(0.24, stand * 0.92));
    pedicelMax = Math.max(pedicelMax, pedLen);
    const pedOrigin = shellPos.clone().addScaledVector(face, 0.02);
    pedicelMats.push(matAlong(pedOrigin, face, 0, new THREE.Vector3(0.9, pedLen, 0.9)));
  });

  let floretCount = 0;
  for (const style of ['up', 'down', 'mix']) {
    const items = groups[style];
    if (!items.length) continue;
    const geo = floretGeometry(seg.nu, seg.nv, style).clone();
    const rims = new Float32Array(items.length);
    items.forEach((item, i) => { rims[i] = item.rim; });
    geo.setAttribute('floretRim', new THREE.InstancedBufferAttribute(rims, 1));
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
  }

  const pedicels = new THREE.InstancedMesh(pedicelGeometry().clone(), pedicelMat, pedicelMats.length);
  pedicels.name = 'hydrangea-pedicels';
  pedicelMats.forEach((m, i) => pedicels.setMatrixAt(i, m));
  pedicels.instanceMatrix.needsUpdate = true;
  pedicels.castShadow = true;
  pedicels.receiveShadow = true;
  pedicels.computeBoundingSphere();
  B.addObject(pedicels);

  const hang = SEPAL_LEN * 0.55;
  const undersideDrop = Math.max(0.9, -(CENTER_LIFT + minLocalY) + hang);
  const leafPlan = seg.leaves >= 4
    ? [{ gap: 0.85, scale: 0.96 }, { gap: 2.15, scale: 0.86 }]
    : [{ gap: 1.25, scale: 0.92 }];
  const curveLen = curve.getLength();
  const baseYaw = (random() - 0.5) * 0.18;
  const leafGaps = [];
  const leafLens = [];
  const leafPairs = [];
  const leafAttachT = [];
  let leaves = 0;
  leafPlan.forEach((slot, pair) => {
    const dist = undersideDrop + slot.gap;
    const t = 1 - dist / curveLen;
    const yaw = baseYaw + pair * (Math.PI / 2);
    const pitch = 1.12 + random() * 0.08;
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
      aspect: (DOME_RY - DOME_Y_MIN * DOME_RY) / (2 * DOME_RX),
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
    note: '大花绣球切花：花头是较扁、边缘松散的半球，直径大约 15–20 cm，有些小花探出轮廓。四瓣小花卷翘叠压，有的上翻有的下垂，花心一颗小蕊，不贴在球面上。颜色从中心往边缘过渡。叶 1–2 对，对生，紧贴花头下方，短而窄。茎粗，褐绿，木质。花期与价格仍用绣球数据条目。',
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

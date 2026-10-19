// 大花绣球（Hydrangea macrophylla）切花，真 3D。
// 花头是圆头，直径大约 15–20 cm（茎粗的很多倍）。底部边缘也铺满小花，向下包一点，不是平切的穹顶。
// 每朵四片带厚度、微微卷翘的瓣，有的上翻、有的下垂，花心一颗小蕊。
// 花梗是藏在小花下面的短桩。叶 1–2 对，对生，卵形锯齿，从花头下方 2–5 cm 的节上斜向外伸出。
// 茎粗，褐绿，带树皮。花瓣边缘略透光；从花心到边缘按所选颜色做轻微色相偏移（换色仍改材质色）。
// 小花用 InstancedMesh，三角形随 modelDetail().petalScale / leafScale 分档。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, rng, V3 } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';
import { barkTextures } from '../textures.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);

// 略扁的圆头。水平半径约 7.6 cm，竖向不再拉成高穹顶。
// yMin < 0：采样过赤道，底部小花向下包。视觉直径 ≈ 2 * (RX + 瓣长)。
const DOME_RX = 7.6;
const DOME_RY = 6.6;
const DOME_Y_MIN = -0.38;
const SEPAL_LEN = 1.52;
const LEAF_LEN = 13.4;
const LEAF_HALF_W = 4.7;

const geoCache = new Map();
const cached = (key, build) => geoCache.get(key) || (geoCache.set(key, build()), geoCache.get(key));

const stemMat = new THREE.MeshStandardMaterial({ color: 0x6a6244, roughness: 0.9, metalness: 0, vertexColors: true });
if (typeof document !== 'undefined') {
  const bark = barkTextures();
  stemMat.map = bark.map;
  stemMat.normalMap = bark.normal;
  stemMat.normalScale = new THREE.Vector2(0.9, 0.9);
}
const leafMaterial = new THREE.MeshStandardMaterial({ name: 'hydrangea-leaf', color: 0x3c5a30, roughness: 0.58, vertexColors: true });
applyOrganMaps(leafMaterial, 'leaf', 0.65);
const pedicelMat = new THREE.MeshStandardMaterial({ color: 0x6a6840, roughness: 0.78, vertexColors: true });

const stemTint = (t) => {
  const k = 0.7 + 0.22 * t;
  return [k * 1.08, k * 0.96, k * 0.68];
};

/** 倒卵圆形萼片轮廓：基部爪状收窄，中上部最宽，先端圆弧。返回 0–1。 */
function sepalProfile(v) {
  const claw = Math.min(1, v / 0.16);
  const blade = Math.sin(Math.PI * Math.pow(Math.min(1, v), 0.8));
  const q = Math.max(0, (v - 0.66) / 0.34);
  const round = Math.sqrt(Math.max(0, 1 - q * q));
  const tip = Math.min(1, Math.max(0, (v - 0.58) / 0.16));
  const body = Math.pow(Math.max(0, blade), 0.5);
  const shaped = body * (1 - tip) + round * tip;
  return (0.2 + 0.8 * shaped) * (0.42 + 0.58 * Math.sqrt(claw));
}

/** 边缘提白：p∈[0,1] 写进 R 通道的 1–2，供花瓣着色器解码。其余分量 ≤ 1。 */
function edgeColor(body, pale, back) {
  const k = back ? 0.84 : 1;
  const c = [body * k, body * 0.985 * k, body * 0.95 * k].map((x) => Math.min(1, Math.max(0, x)));
  if (pale > 0) c[0] = 1 + Math.min(1, pale);
  return c;
}

function sepalGeometry(nu, nv, len, halfW, curl) {
  return paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    const profile = sepalProfile(v);
    const x = s * halfW * profile;
    const z = 0.05 + v * len * (1 - 0.05 * v);
    const side = s * s;
    const lift = curl * Math.pow(v, 1.12) * len * 0.7;
    const cup = (0.14 + 0.2 * Math.abs(curl)) * side * v;
    const y = 0.02 + lift - cup;
    out.set(x * (1 - 0.06 * v * v), y, z);
  }, nu, nv, {
    thickness: 0.036,
    color: (u, v, back) => {
      const across = Math.abs(u - 0.5) * 2;
      const tip = Math.pow(v, 1.2);
      const edge = Math.min(1, Math.max(across * 0.96, tip));
      const vein = Math.exp(-(((u - 0.5) * 9) ** 2)) * (1 - v * 0.7) * 0.11;
      const body = 0.7 + 0.26 * Math.pow(v, 0.55) - vein;
      const pale = (back ? 0.5 : 0.9) * Math.pow(edge, 1.35);
      return edgeColor(body, pale, back);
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
  const eye = coloredPrimitive(new THREE.SphereGeometry(0.11, 6, 5), [0.98, 0.88, 0.38]);
  eye.translate(0, 0.1, 0);
  parts.push(eye);
  for (let i = 0; i < 5; i++) {
    const anther = coloredPrimitive(new THREE.SphereGeometry(0.04, 4, 3), [0.96, 0.78, 0.28]);
    const ang = i * Math.PI * 2 / 5;
    anther.translate(Math.cos(ang) * 0.09, 0.16, Math.sin(ang) * 0.09);
    parts.push(anther);
  }
  return parts;
}

function floretGeometry(nu, nv, style) {
  return cached(`floret-${nu}x${nv}-${style}`, () => {
    const curls = style === 'down'
      ? [-0.42, -0.55, -0.3, -0.48]
      : style === 'mix'
        ? [0.5, -0.4, 0.32, -0.52]
        : [0.48, 0.3, 0.58, 0.24];
    const parts = [];
    const specs = [
      [0, SEPAL_LEN, SEPAL_LEN * 0.5, curls[0]],
      [Math.PI / 2, SEPAL_LEN * 0.94, SEPAL_LEN * 0.46, curls[1]],
      [Math.PI, SEPAL_LEN * 0.97, SEPAL_LEN * 0.48, curls[2]],
      [Math.PI * 1.5, SEPAL_LEN * 0.91, SEPAL_LEN * 0.44, curls[3]],
    ];
    for (const [yaw, len, halfW, curl] of specs) {
      const g = sepalGeometry(nu, nv, len, halfW, curl);
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw));
      parts.push(g);
    }
    parts.push(...pistilParts());
    const neck = coloredPrimitive(new THREE.CylinderGeometry(0.045, 0.07, 0.28, 5, 1, true), [0.72, 0.78, 0.48]);
    neck.translate(0, -0.16, 0);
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
  const nu = Math.max(5, Math.round(10 * seg));
  const nv = Math.max(8, Math.round(16 * seg));
  return cached(`leaf-${nu}x${nv}`, () => paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    // 大卵形：中下部最宽，先端渐尖，基部圆，边缘有锯齿。
    const ovate = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, v), 0.62)), 0.78);
    const base = Math.min(1, v / 0.1);
    let w = ovate * (0.42 + 0.58 * Math.sqrt(base));
    const teeth = Math.pow(Math.abs(Math.sin(v * Math.PI * 13)), 0.45);
    w *= 1 - 0.11 * teeth * Math.min(1, v * 5) * (1 - Math.pow(v, 1.35));
    const x = s * LEAF_HALF_W * w;
    const y = v * LEAF_LEN;
    const fold = Math.abs(x) * 0.11;
    const midrib = (1 - s * s) * 0.18 * (1 - v * 0.3);
    const droop = 0.85 * v * v;
    out.set(x, y, fold - droop - midrib);
  }, nu, nv, {
    thickness: 0.06,
    color: (u, v, back) => {
      const vein = Math.exp(-(((u - 0.5) * 10) ** 2)) * 0.08;
      const k = (0.8 + 0.18 * v) - vein;
      return back ? [0.76, 0.86, 0.68] : [k * 0.88, k, k * 0.76];
    },
  }));
}

function pedicelGeometry() {
  return cached('pedicel', () => {
    const g = coloredPrimitive(new THREE.CylinderGeometry(0.05, 0.09, 1, 5, 1, true), [0.9, 0.96, 0.82]);
    g.translate(0, 0.5, 0);
    g.computeBoundingBox();
    return g;
  });
}

/**
 * 花瓣边缘：R>1 的部分是提白量。边缘掺白，并用 alphaHash 丢掉一部分片段，看起来略透。
 * 背光时边缘再补一层漫反射（不用 transmission，避免整朵半透明排序）。
 */
function addEdgeTranslucency(material) {
  material.alphaHash = true;
  material.transparent = false;
  material.depthWrite = true;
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
  diffuseColor.rgb *= min(vColor.rgb, vec3(1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), edgePale);
  diffuseColor.a *= mix(1.0, 0.5, smoothstep(0.2, 1.0, edgePale));
  float rim = clamp(vFloretRim, 0.0, 1.0);
  float cool = smoothstep(-0.02, 0.18, diffuse.b - diffuse.r);
  float warm = smoothstep(-0.02, 0.18, diffuse.r - diffuse.b);
  vec3 towardPurple = vec3(diffuse.r * 0.7 + 0.24, diffuse.g * 0.76, min(1.0, diffuse.b * 0.92 + 0.14));
  vec3 towardPinkGreen = vec3(diffuse.r * 0.8, min(1.0, diffuse.g * 1.02 + 0.18), diffuse.b * 0.58);
  vec3 towardPale = vec3(min(1.0, diffuse.r * 0.88 + 0.1), min(1.0, diffuse.g + 0.12), diffuse.b * 0.86);
  vec3 edgeTint = mix(towardPinkGreen, towardPurple, cool);
  edgeTint = mix(edgeTint, towardPale, 1.0 - max(cool, warm));
  diffuseColor.rgb = mix(diffuseColor.rgb, edgeTint * min(vColor.rgb, vec3(1.0)), rim * rim * 0.5);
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
  material.customProgramCacheKey = () => 'hydrangea-edge-v2';
  material.userData.edgeTranslucent = true;
  material.userData.rimGradient = true;
  return material;
}

function basisAround(dir, xAxis, zAxis) {
  const helper = Math.abs(dir.dot(UP)) > 0.82 ? AXIS_X : UP;
  xAxis.crossVectors(helper, dir).normalize();
  zAxis.crossVectors(dir, xAxis).normalize();
}

/** 单位球上的采样。yMin 为负时底部越过赤道，花头下缘包下来。 */
function domeNormals(count, yMin) {
  const frac = Math.max(0.2, (1 - yMin) / 2);
  const samples = Math.ceil(count / frac) + 6;
  const pts = [];
  for (let i = 0; i < samples && pts.length < count; i++) {
    const y = 1 - ((i + 0.5) / samples) * 2;
    if (y < yMin) continue;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * GOLDEN;
    pts.push(new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad));
  }
  return pts;
}

function segmentsFor(petalScale, leafScale) {
  const ps = petalScale > 0 ? petalScale : 1;
  const ls = leafScale > 0 ? leafScale : 1;
  return {
    nu: ps >= 0.95 ? 4 : 3,
    nv: ps >= 0.95 ? 4 : ps >= 0.75 ? 4 : 3,
    florets: ps >= 0.95 ? 230 : ps >= 0.75 ? 150 : 96,
    // 叶对生。高档两对（正面、侧面各看清一对），中低档一对。
    leaves: ls >= 0.9 ? 4 : 2,
  };
}

/** 叶面朝水平方向，尖端斜向外。正面镜头看见一对的整片叶，侧面看见另一对。 */
function leafBasis(pos, yaw, pitch, roll) {
  const q = new THREE.Quaternion()
    .multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch))
    .multiply(new THREE.Quaternion().setFromAxisAngle(UP, roll));
  return new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1));
}

function addLeaf(B, curve, t, yaw, pitch, roll, scale, seg) {
  const p = curve.getPointAt(Math.min(0.97, Math.max(0.08, t)));
  const M = leafBasis(p, yaw, pitch, roll);
  const petLen = 1.8;
  const pet = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, petLen * 0.55, 0.05), V3(0, petLen, 0.02)]);
  B.add(taperTube(pet, (u) => 0.16 - 0.05 * u, 6, 5, { color: stemTint }), stemMat, M);
  const leafM = M.clone()
    .multiply(new THREE.Matrix4().makeTranslation(0, petLen * 0.96, 0))
    .multiply(new THREE.Matrix4().makeRotationX(0.1))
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
  const tubeSeg = Math.max(16, Math.round(28 * ps));
  B.add(taperTube(curve, (t) => 0.95 - 0.16 * t, tubeSeg, 10, { color: stemTint }), stemMat);

  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1).normalize();
  const headX = new THREE.Vector3();
  const headZ = new THREE.Vector3();
  basisAround(dir, headX, headZ);
  // 圆头中心略高于茎顶，底部小花从这里向下包。
  const center = top.clone().addScaledVector(dir, 0.35);
  const knob = coloredPrimitive(new THREE.IcosahedronGeometry(0.9, 1), [0.62, 0.6, 0.4]);
  B.add(knob, pedicelMat, new THREE.Matrix4().makeTranslation(top.x, top.y, top.z).multiply(new THREE.Matrix4().makeTranslation(dir.x * 0.2, dir.y * 0.2, dir.z * 0.2)));
  knob.dispose();

  const accent = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.56,
    metalness: 0,
    sheen: 0.38,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.04,
  });
  accent.userData.role = 'petal';
  applyOrganMaps(accent, 'petal', 0.28);
  addEdgeTranslucency(accent);

  const normals = domeNormals(seg.florets, DOME_Y_MIN);
  const groups = { up: [], down: [], mix: [] };
  const pedicelMats = [];
  const tangent = new THREE.Vector3();
  let pedicelMax = 0;
  let protrude = 0;
  let minLocalY = 0;
  let maxCenterR = 0;
  normals.forEach((nl) => {
    const style = random() < 0.4 ? 'up' : random() < 0.62 ? 'down' : 'mix';
    const horiz = Math.hypot(nl.x, nl.z);
    let rx = DOME_RX * (0.97 + random() * 0.05);
    const ry = DOME_RY * (0.98 + random() * 0.04);
    const poke = nl.y > 0 && horiz > 0.58 && random() < 0.36;
    if (poke) {
      rx *= 1.045 + random() * 0.06;
      protrude++;
    }
    const localY = nl.y * ry;
    minLocalY = Math.min(minLocalY, localY);
    maxCenterR = Math.max(maxCenterR, Math.hypot(nl.x * rx, nl.z * rx));
    const pos = center.clone()
      .addScaledVector(headX, nl.x * rx)
      .addScaledVector(dir, localY)
      .addScaledVector(headZ, nl.z * rx);
    const face = headX.clone().multiplyScalar(nl.x / DOME_RX)
      .addScaledVector(dir, nl.y / DOME_RY)
      .addScaledVector(headZ, nl.z / DOME_RX);
    if (face.lengthSq() < 1e-6) face.copy(dir);
    face.normalize();
    // 下缘的小花再向下转一点，底部看起来是包住的，不是齐齐切平。
    if (nl.y < 0.22) face.addScaledVector(dir, -0.9 * (0.22 - nl.y)).normalize();
    const helper = Math.abs(face.dot(dir)) > 0.92 ? headX : dir;
    tangent.crossVectors(helper, face).normalize();
    const lift = style === 'up' ? 0.55 : style === 'down' ? -0.42 : (random() - 0.35) * 0.7;
    face.addScaledVector(dir, lift).addScaledVector(tangent, (random() - 0.5) * 0.55).normalize();
    const s = (0.82 + random() * 0.32) * (poke ? 0.92 : 1);
    const roll = random() * Math.PI * 2;
    const rim = Math.min(1, horiz / 0.78 + (poke ? 0.25 : 0));
    const c = new THREE.Color(1, 1, 1);
    c.offsetHSL((random() - 0.5) * 0.02, (random() - 0.5) * 0.04, (random() - 0.5) * 0.04);
    groups[style].push({ matrix: matAlong(pos, face, roll, s), rim, color: c });

    const pedLen = 0.22 + random() * 0.16;
    pedicelMax = Math.max(pedicelMax, pedLen);
    const pedPos = pos.clone().addScaledVector(face, -0.06);
    pedicelMats.push(matAlong(pedPos, face.clone().negate(), 0, new THREE.Vector3(0.8, pedLen, 0.8)));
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

  // 花头下缘（最低一圈小花再往下大约一片瓣）以下 2–5 cm 生叶。
  const hang = SEPAL_LEN * 0.7;
  const undersideDrop = Math.max(1.5, -(0.35 + minLocalY) + hang);
  const leafPlan = seg.leaves >= 4
    ? [{ gap: 2.7, scale: 1.02 }, { gap: 4.4, scale: 0.96 }]
    : [{ gap: 3.4, scale: 1.0 }];
  const curveLen = curve.getLength();
  const baseYaw = (random() - 0.5) * 0.18;
  const leafGaps = [];
  const leafLens = [];
  const leafPairs = [];
  let leaves = 0;
  leafPlan.forEach((slot, pair) => {
    const dist = undersideDrop + slot.gap;
    const t = 1 - dist / curveLen;
    const yaw = baseYaw + pair * (Math.PI / 2);
    const pitch = 1.02 + random() * 0.08;
    for (const side of [0, 1]) {
      const roll = (side === 0 ? 0.18 : -0.18) + (random() - 0.5) * 0.06;
      addLeaf(B, curve, t, yaw + side * Math.PI, pitch, roll, slot.scale, ps);
      leaves++;
    }
    leafGaps.push(slot.gap);
    leafLens.push(LEAF_LEN * slot.scale);
    leafPairs.push({ gap: slot.gap, len: LEAF_LEN * slot.scale, yaw });
  });

  const headDiam = 2 * (maxCenterR + SEPAL_LEN * 0.82);
  const head = center.clone();
  return {
    B,
    head,
    headR: headDiam / 2,
    stemR: 0.95,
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
      headDiam,
      undersideDrop,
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
    note: '大花绣球切花：圆头直径大约 15–20 cm，底部也有小花向下包住。四瓣小花微微卷翘，花心到边缘有一点深浅变化。叶一两对，对生，从花头下面几厘米的节上斜着伸出来。茎粗，褐绿，像木质。花期与价格仍用绣球数据条目。',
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

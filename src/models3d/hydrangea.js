// 大花绣球（Hydrangea macrophylla）切花，真 3D。
// 花头是密实半球（头径约 17 cm）：一两百朵四瓣小花铺满球面，彼此叠压，只留细缝。
// 花梗是藏在小花下面的短桩，不从一点放射成伞骨。下面是粗而直的茎，对生大卵形锯齿叶。
// 花瓣有厚度；边缘用顶点色把「提白」编进 R 通道（>1），着色器里据此变浅并做哈希透光。
// 小花用 InstancedMesh，三角形随 modelDetail().petalScale / leafScale 分档。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, matYawPitch, rng, V3 } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);

// 小花中心所在球面半径（cm）。加上萼片后，视觉头径约 17 cm（花市常见 15–20 cm）。
const DOME_R = 7.15;
const DOME_Y_MIN = -0.2;
const SEPAL_LEN = 1.58;

const geoCache = new Map();
const cached = (key, build) => geoCache.get(key) || (geoCache.set(key, build()), geoCache.get(key));

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5e7844, roughness: 0.72, vertexColors: true });
const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x3c5a30, roughness: 0.58, vertexColors: true });
applyOrganMaps(leafMaterial, 'leaf', 0.65);
const pedicelMat = new THREE.MeshStandardMaterial({ color: 0x6d8a46, roughness: 0.66, vertexColors: true });

const stemTint = (t) => {
  const k = 0.78 + 0.22 * t;
  return [k, k * 1.02, k * 0.9];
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

function sepalGeometry(nu, nv, len, halfW) {
  return paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    const profile = sepalProfile(v);
    const x = s * halfW * profile;
    const z = 0.05 + v * len;
    const cup = 0.07 * s * s * (0.25 + 0.75 * v);
    const reflex = Math.pow(Math.max(0, (v - 0.76) / 0.24), 2) * 0.06;
    const y = 0.03 - cup - reflex;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: 0.028,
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

function floretGeometry(nu, nv) {
  return cached(`floret-${nu}x${nv}`, () => {
    const parts = [];
    const specs = [
      [0, SEPAL_LEN, SEPAL_LEN * 0.5],
      [Math.PI / 2, SEPAL_LEN * 0.94, SEPAL_LEN * 0.46],
      [Math.PI, SEPAL_LEN * 0.97, SEPAL_LEN * 0.48],
      [Math.PI * 1.5, SEPAL_LEN * 0.91, SEPAL_LEN * 0.44],
    ];
    for (const [yaw, len, halfW] of specs) {
      const g = sepalGeometry(nu, nv, len, halfW);
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw));
      parts.push(g);
    }
    const eye = coloredPrimitive(new THREE.IcosahedronGeometry(0.1, 0), [0.62, 0.7, 0.38]);
    eye.translate(0, 0.07, 0);
    parts.push(eye);
    const neck = coloredPrimitive(new THREE.CylinderGeometry(0.04, 0.065, 0.38, 5, 1, true), [0.72, 0.8, 0.5]);
    neck.translate(0, -0.2, 0);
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
    const x = s * 4.7 * w;
    const y = v * 13.4;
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
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#if defined( USE_COLOR )
  float edgePale = clamp(max(max(vColor.r, vColor.g), vColor.b) - 1.0, 0.0, 1.0);
  diffuseColor.rgb *= min(vColor.rgb, vec3(1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), edgePale);
  diffuseColor.a *= mix(1.0, 0.5, smoothstep(0.2, 1.0, edgePale));
#elif defined( USE_COLOR_ALPHA )
  diffuseColor *= vColor;
#endif`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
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
  material.customProgramCacheKey = () => 'hydrangea-edge-v1';
  material.userData.edgeTranslucent = true;
  return material;
}

function basisAround(dir, xAxis, zAxis) {
  const helper = Math.abs(dir.dot(UP)) > 0.82 ? AXIS_X : UP;
  xAxis.crossVectors(helper, dir).normalize();
  zAxis.crossVectors(dir, xAxis).normalize();
}

/** 穹顶上的单位法线。yMin 接近 0：只要上半球，底面敞开。 */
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
    florets: ps >= 0.95 ? 210 : ps >= 0.75 ? 140 : 90,
    // 叶对生。高档两对，中低档一对。
    leaves: ls >= 0.9 ? 4 : 2,
  };
}

function addLeaf(B, curve, t, yaw, pitch, scale, seg, random) {
  const p = curve.getPointAt(Math.min(0.96, Math.max(0.08, t)));
  const M = matYawPitch(p, yaw, pitch, (random() - 0.5) * 0.15, 1);
  const petLen = 1.15 * scale;
  const pet = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, petLen * 0.55, 0.04), V3(0, petLen, 0.01)]);
  B.add(taperTube(pet, (u) => 0.11 * scale - 0.04 * scale * u, 6, 5, { color: stemTint }), stemMat, M);
  const leafM = M.clone()
    .multiply(new THREE.Matrix4().makeTranslation(0, petLen * 0.92, 0))
    .multiply(new THREE.Matrix4().makeRotationX(0.18))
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
  B.add(taperTube(curve, (t) => 0.64 - 0.14 * t, tubeSeg, 8, { color: stemTint }), stemMat);

  const leafSlots = seg.leaves >= 4
    ? [[0.58, 1.05], [0.8, 1.12]]
    : [[0.74, 1.08]];
  let leaves = 0;
  leafSlots.forEach(([t, scale], pair) => {
    const yaw = random() * Math.PI * 2;
    for (const side of [0, 1]) {
      addLeaf(B, curve, t, yaw + side * Math.PI + pair * 0.4, 1.12 + random() * 0.12, scale, ps, random);
      leaves++;
    }
  });

  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1).normalize();
  const headX = new THREE.Vector3();
  const headZ = new THREE.Vector3();
  basisAround(dir, headX, headZ);
  // 花心只比茎顶高一点，圆顶坐在茎上，下缘小花包住接口。
  const center = top.clone().addScaledVector(dir, 1.2);
  const knob = coloredPrimitive(new THREE.IcosahedronGeometry(0.85, 1), [0.78, 0.88, 0.62]);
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
  const floretMats = [];
  const pedicelMats = [];
  const colors = [];
  const nWorld = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const bitangent = new THREE.Vector3();
  let pedicelMax = 0;
  normals.forEach((nl) => {
    nWorld.copy(headX).multiplyScalar(nl.x).addScaledVector(dir, nl.y).addScaledVector(headZ, nl.z).normalize();
    const helper = Math.abs(nWorld.dot(dir)) > 0.92 ? headX : dir;
    tangent.crossVectors(helper, nWorld).normalize();
    bitangent.crossVectors(nWorld, tangent);
    nWorld.addScaledVector(tangent, (random() - 0.5) * 0.1).addScaledVector(bitangent, (random() - 0.5) * 0.1).normalize();
    const inner = random() < 0.3;
    const immature = nl.y < 0.05 && random() < 0.7;
    const s = (inner ? 0.78 : 0.9) + random() * 0.28;
    const rad = DOME_R * (inner ? 0.84 + random() * 0.06 : 0.98 + random() * 0.05);
    const pos = center.clone().addScaledVector(nWorld, rad);
    const roll = random() * Math.PI * 2;
    floretMats.push(matAlong(pos, nWorld, roll, s));
    const c = new THREE.Color(1, 1, 1);
    c.offsetHSL((random() - 0.5) * 0.05, (random() - 0.5) * 0.1, (random() - 0.55) * 0.08);
    if (immature || random() < 0.08) c.lerp(new THREE.Color(0x8eaa78), immature ? 0.42 : 0.2);
    colors.push(c);

    const pedLen = 0.26 + random() * 0.2;
    pedicelMax = Math.max(pedicelMax, pedLen);
    const pedPos = pos.clone().addScaledVector(nWorld, -0.08);
    pedicelMats.push(matAlong(pedPos, nWorld.clone().negate(), 0, new THREE.Vector3(0.85, pedLen, 0.85)));
  });

  const florets = new THREE.InstancedMesh(floretGeometry(seg.nu, seg.nv).clone(), accent, floretMats.length);
  florets.name = 'hydrangea-florets';
  floretMats.forEach((m, i) => florets.setMatrixAt(i, m));
  colors.forEach((c, i) => florets.setColorAt(i, c));
  florets.instanceMatrix.needsUpdate = true;
  if (florets.instanceColor) florets.instanceColor.needsUpdate = true;
  florets.castShadow = true;
  florets.receiveShadow = true;
  florets.computeBoundingSphere();
  B.addObject(florets);

  const pedicels = new THREE.InstancedMesh(pedicelGeometry().clone(), pedicelMat, pedicelMats.length);
  pedicels.name = 'hydrangea-pedicels';
  pedicelMats.forEach((m, i) => pedicels.setMatrixAt(i, m));
  pedicels.instanceMatrix.needsUpdate = true;
  pedicels.castShadow = true;
  pedicels.receiveShadow = true;
  pedicels.computeBoundingSphere();
  B.addObject(pedicels);

  const head = center.clone();
  return {
    B,
    head,
    headR: DOME_R + SEPAL_LEN,
    stemR: 0.64,
    stemMat,
    accent: [accent],
    smallMats: [pedicelMat],
    stats: {
      florets: floretMats.length,
      petals: floretMats.length * 4,
      leaves,
      pedicels: pedicelMats.length,
      // 单朵小花的大致直径（cm）。邻花距离应明显小于它，花与花才会叠住。
      span: SEPAL_LEN * 1.9,
      pedicelMax,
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
    note: '大花绣球切花：密实半球花头，四瓣小花层层叠满球面，只留细缝和叠压阴影。花梗很短，藏在小花下面。花瓣边缘略透光。茎粗而直，对生大卵形锯齿叶。花期与价格仍用绣球数据条目。',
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

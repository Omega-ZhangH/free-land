// 四种底座。单位厘米，顶面中心在局部 (0, topY, 0)，底面贴地 y = 0。
// 切面（侧立面）露出断面：原木是年轮，竹排是空心截面，石板是层理，苔藓是石层加苔盖。

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WOOD_END_CM } from './textures.js';

export const PLINTH_IDS = ['wood', 'bamboo', 'slate', 'moss'];
export const PLINTH_LABELS = {
  wood: '原木',
  bamboo: '竹排',
  slate: '石板',
  moss: '苔藓',
};

const SECTION_FRAG_PRELUDE = /* glsl */`
varying vec3 vFlPos;
varying vec3 vFlNrm;
uniform sampler2D uFaceMap;
uniform sampler2D uFaceNormal;
uniform sampler2D uEdgeMap;
uniform sampler2D uEdgeNormal;
uniform sampler2D uEndMap;
uniform sampler2D uEndNormal;
uniform vec3 uSize;
uniform float uNormalScale;
uniform float uRoughTop;
uniform float uRoughSide;
uniform mat3 normalMatrix;
vec3 flSampleN(sampler2D samp, vec2 uv, vec3 T, vec3 B, vec3 N) {
  vec3 m = texture2D(samp, uv).xyz * 2.0 - 1.0;
  m.xy *= uNormalScale;
  return normalize(T * m.x + B * m.y + N * m.z);
}
`;

const SECTION_MAP = /* glsl */`
{
  vec3 p = vFlPos;
  vec3 n = normalize(vFlNrm);
  float topW = smoothstep(0.12, 0.78, n.y);
  float botW = smoothstep(0.12, 0.78, -n.y);
  float up = max(topW, botW);
  float ex = abs(n.x);
  float ez = abs(n.z);
  float endW = ex / (ex + ez + 1e-4);

  vec2 uvFace = clamp(vec2(p.x / uSize.x + 0.5, p.z / uSize.z + 0.5), 0.0, 1.0);
  vec2 uvEdge = vec2(clamp(p.x / uSize.x + 0.5, 0.0, 1.0), clamp(p.y / uSize.y, 0.0, 1.0));
  vec2 uvEnd = vec2(p.z / uSize.z + 0.5, clamp(p.y / uSize.y, 0.0, 1.0));

  vec3 cFace = texture2D(uFaceMap, uvFace).rgb;
  vec3 cEdge = texture2D(uEdgeMap, uvEdge).rgb;
  vec3 cEnd = texture2D(uEndMap, uvEnd).rgb;
  vec3 cSide = mix(cEdge, cEnd, endW);
  vec3 albedo = mix(cSide, cFace, up);
  diffuseColor *= vec4(albedo, 1.0);
}
`;

const SECTION_ROUGH = /* glsl */`
float upRough = max(smoothstep(0.12, 0.78, vFlNrm.y), smoothstep(0.12, 0.78, -vFlNrm.y));
vec2 uvRough = clamp(vec2(vFlPos.x / uSize.x + 0.5, vFlPos.z / uSize.z + 0.5), 0.0, 1.0);
float grainRough = dot(texture2D(uFaceMap, uvRough).rgb, vec3(0.30, 0.52, 0.18));
float roughnessFactor = clamp(mix(uRoughSide, uRoughTop, upRough) + (grainRough - 0.52) * 0.18 * upRough, 0.7, 1.0);
`;

const SECTION_NORMAL = /* glsl */`
{
  vec3 p = vFlPos;
  vec3 gn = normalize(vFlNrm);
  float topW = smoothstep(0.12, 0.78, gn.y);
  float botW = smoothstep(0.12, 0.78, -gn.y);
  float up = max(topW, botW);
  float ex = abs(gn.x);
  float ez = abs(gn.z);
  vec2 uvFace = clamp(vec2(p.x / uSize.x + 0.5, p.z / uSize.z + 0.5), 0.0, 1.0);
  vec2 uvEdge = vec2(clamp(p.x / uSize.x + 0.5, 0.0, 1.0), clamp(p.y / uSize.y, 0.0, 1.0));
  vec2 uvEnd = vec2(p.z / uSize.z + 0.5, clamp(p.y / uSize.y, 0.0, 1.0));

  vec3 faceT = vec3(1.0, 0.0, 0.0);
  vec3 faceB = vec3(0.0, 0.0, 1.0);
  vec3 edgeT = vec3(1.0, 0.0, 0.0);
  vec3 edgeB = vec3(0.0, 1.0, 0.0);
  vec3 endT = vec3(0.0, 0.0, 1.0);
  vec3 endB = vec3(0.0, 1.0, 0.0);

  vec3 nFace = flSampleN(uFaceNormal, uvFace, faceT, faceB, vec3(0.0, 1.0, 0.0));
  nFace.y *= gn.y >= 0.0 ? 1.0 : -1.0;
  vec3 nEdge = flSampleN(uEdgeNormal, uvEdge, edgeT, edgeB, vec3(0.0, 0.0, 1.0));
  nEdge.z *= gn.z >= 0.0 ? 1.0 : -1.0;
  vec3 nEnd = flSampleN(uEndNormal, uvEnd, endT, endB, vec3(1.0, 0.0, 0.0));
  nEnd.x *= gn.x >= 0.0 ? 1.0 : -1.0;
  vec3 nSide = normalize(nEdge * ez + nEnd * ex);
  vec3 nObj = normalize(mix(nSide, nFace, up));
  normal = normalize(normalMatrix * nObj);
}
`;

function sectionMaterial(wood) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0,
    clearcoat: 0,
    clearcoatRoughness: 1,
    envMapIntensity: 0.06,
  });
  const uniforms = {
    uFaceMap: { value: wood.face.map },
    uFaceNormal: { value: wood.face.normal },
    uEdgeMap: { value: wood.edge.map },
    uEdgeNormal: { value: wood.edge.normal },
    uEndMap: { value: wood.end.map },
    uEndNormal: { value: wood.end.normal },
    uSize: { value: new THREE.Vector3(1, 1, 1) },
    uNormalScale: { value: 0.38 },
    uRoughTop: { value: 0.94 },
    uRoughSide: { value: 0.97 },
  };
  mat.userData.sectionUniforms = uniforms;
  mat.customProgramCacheKey = () => 'fl-wood-section-v3';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlPos;\nvarying vec3 vFlNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFlPos = position;\n  vFlNrm = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SECTION_FRAG_PRELUDE}`)
      .replace('#include <map_fragment>', SECTION_MAP)
      .replace('#include <roughnessmap_fragment>', SECTION_ROUGH)
      .replace('#include <normal_fragment_maps>', SECTION_NORMAL);
  };
  return mat;
}

function stdSurface(map, normal, opts) {
  return new THREE.MeshPhysicalMaterial({
    map,
    normalMap: normal,
    normalScale: new THREE.Vector2(opts.normalScale ?? 0.55, opts.normalScale ?? 0.55),
    color: opts.color ?? 0xffffff,
    roughness: opts.roughness ?? 0.86,
    metalness: opts.metalness ?? 0,
    clearcoat: opts.clearcoat ?? 0,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.6,
    envMapIntensity: opts.envMapIntensity ?? 0.28,
  });
}

function shadow(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildWood(tex) {
  const w = 21, h = WOOD_END_CM.height, d = WOOD_END_CM.width, radius = 0.55;
  const geo = new RoundedBoxGeometry(w, h, d, 6, radius);
  geo.translate(0, h / 2, 0);
  const mat = sectionMaterial(tex.wood);
  mat.userData.sectionUniforms.uSize.value.set(w, h, d);
  const mesh = shadow(new THREE.Mesh(geo, mat));
  mesh.name = 'plinth-wood';
  // 把端面（年轮）转向镜头。局部 +X 是短边断面，转 90° 后朝向 +Z。
  mesh.rotation.y = -Math.PI / 2;
  const group = new THREE.Group();
  group.add(mesh);
  return { group, topY: h, halfW: d / 2, halfD: w / 2 };
}

function buildSlate(tex) {
  const w = 21, d = 15.2;
  const bands = [
    { h: 0.9, color: 0x5e676d, inset: 0 },
    { h: 0.28, color: 0x3a4146, inset: 0.15 },
    { h: 1.15, color: 0x767f86, inset: 0.05 },
    { h: 0.22, color: 0x2f363b, inset: 0.2 },
    { h: 0.85, color: 0x646d74, inset: 0.08 },
    { h: 1.45, color: 0xffffff, inset: 0.35, top: true },
  ];
  const group = new THREE.Group();
  const sideMatCache = new Map();
  let y = 0;
  bands.forEach((b, i) => {
    const ww = w - b.inset * 2;
    const dd = d - b.inset * 1.4;
    const geo = new RoundedBoxGeometry(ww, b.h, dd, 2, Math.min(0.22, b.h * 0.35));
    geo.translate(0, b.h / 2, 0);
    let mat;
    if (b.top) {
      mat = stdSurface(tex.slate.map, tex.slate.normal, { roughness: 0.9, normalScale: 0.7, metalness: 0.02 });
    } else {
      mat = sideMatCache.get(b.color) || new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.94, metalness: 0.02 });
      sideMatCache.set(b.color, mat);
    }
    const mesh = shadow(new THREE.Mesh(geo, mat));
    mesh.position.set((i - 2.5) * 0.12, y, Math.sin(i * 1.7) * 0.14);
    mesh.rotation.y = (i - 2.5) * 0.008;
    group.add(mesh);
    y += b.h + 0.035;
  });
  const topY = y - 0.035;
  return { group, topY, halfW: w / 2, halfD: d / 2 };
}

function buildMoss(tex, quality) {
  const w = 21, d = 15.2;
  const bands = [
    { h: 0.8, color: 0x6a6258 },
    { h: 0.26, color: 0x3e3832 },
    { h: 1.05, color: 0x7a7268 },
    { h: 0.22, color: 0x4a433c },
    { h: 1.15, color: 0x6e675e },
  ];
  const group = new THREE.Group();
  let y = 0;
  bands.forEach((b, i) => {
    const inset = i * 0.12;
    const geo = new RoundedBoxGeometry(w - inset, b.h, d - inset * 0.8, 2, Math.min(0.2, b.h * 0.32));
    geo.translate(0, b.h / 2, 0);
    const mat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.96, metalness: 0.01 });
    const mesh = shadow(new THREE.Mesh(geo, mat));
    mesh.position.y = y;
    group.add(mesh);
    y += b.h + 0.03;
  });
  const capH = 0.72;
  const capGeo = new RoundedBoxGeometry(w - 1.1, capH, d - 0.9, 3, 0.28);
  capGeo.translate(0, capH / 2, 0);
  const capMat = stdSurface(tex.moss.map, tex.moss.normal, {
    roughness: 0.97, normalScale: 1.1, clearcoat: 0.02, envMapIntensity: 0.18,
  });
  const cap = shadow(new THREE.Mesh(capGeo, capMat));
  cap.position.y = y;
  cap.castShadow = true;
  group.add(cap);
  const stoneTop = y;
  y += capH;

  const count = quality === 'low' ? 110 : 280;
  const detail = quality === 'low' ? 0 : 1;
  const clumpGeo = new THREE.IcosahedronGeometry(1, detail);
  const clumpMat = new THREE.MeshStandardMaterial({
    map: tex.moss.map,
    normalMap: tex.moss.normal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 1,
    color: 0xffffff,
  });
  const clumps = new THREE.InstancedMesh(clumpGeo, clumpMat, count);
  clumps.castShadow = false;
  clumps.receiveShadow = true;
  clumps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = [
    new THREE.Color(0x5d7a3e),
    new THREE.Color(0x6e8f49),
    new THREE.Color(0x4a6232),
    new THREE.Color(0x8aa45a),
    new THREE.Color(0x3e522c),
    new THREE.Color(0x8a7348),
  ];
  const rand = rng(0x51a7);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const edge = i > count * 0.72;
    let px, pz;
    if (edge) {
      const side = rand();
      if (side < 0.5) {
        px = (rand() - 0.5) * w;
        pz = (rand() < 0.5 ? -1 : 1) * (d * 0.48 + rand() * 0.8);
      } else {
        pz = (rand() - 0.5) * d;
        px = (rand() < 0.5 ? -1 : 1) * (w * 0.48 + rand() * 0.8);
      }
    } else {
      px = (rand() - 0.5) * (w - 1.6);
      pz = (rand() - 0.5) * (d - 1.4);
    }
    const s = 0.28 + rand() * (edge ? 0.38 : 0.55);
    dummy.position.set(px, stoneTop + capH * 0.55 + s * 0.15, pz);
    dummy.scale.set(s * (0.85 + rand() * 0.4), s * (0.42 + rand() * 0.2), s * (0.85 + rand() * 0.35));
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.3);
    if (edge) dummy.position.y -= 0.18;
    dummy.updateMatrix();
    clumps.setMatrixAt(i, dummy.matrix);
    c.copy(colors[(rand() * colors.length) | 0]);
    c.offsetHSL(0, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.06);
    clumps.setColorAt(i, c);
  }
  clumps.instanceMatrix.needsUpdate = true;
  if (clumps.instanceColor) clumps.instanceColor.needsUpdate = true;
  group.add(clumps);

  return { group, topY: y, halfW: w / 2 + 0.4, halfD: d / 2 + 0.4 };
}

function buildBamboo(tex) {
  const poleR = 1.12;
  const poleLen = 21.5;
  const n = 6;
  const pitch = 2.55;
  const span = (n - 1) * pitch;
  const crossR = 0.58;
  const group = new THREE.Group();

  const skin = new THREE.MeshPhysicalMaterial({
    map: tex.bamboo.map,
    normalMap: tex.bamboo.normal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0xfff6e4,
    roughness: 0.46,
    metalness: 0,
    clearcoat: 0.32,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.4,
  });
  const nodeMat = new THREE.MeshStandardMaterial({ color: 0x6d5a32, roughness: 0.55 });
  const flesh = new THREE.MeshStandardMaterial({ color: 0xf4e4c2, roughness: 0.58 });
  const cavity = new THREE.MeshStandardMaterial({ color: 0x4a3418, roughness: 0.96, side: THREE.BackSide });
  const hole = new THREE.MeshStandardMaterial({ color: 0x24180e, roughness: 1 });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.78 });

  const rand = rng(0xba3b00);
  const zs = [];
  for (let i = 0; i < n; i++) {
    const z = -span / 2 + i * pitch;
    zs.push(z);
    const r = poleR * (0.94 + rand() * 0.1);
    const tint = skin.clone();
    tint.color.setHex(rand() > 0.5 ? 0xfff3d8 : 0xf0e2bc);
    const culm = new THREE.Group();
    const outer = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.985, poleLen, 20, 6, true), tint));
    outer.rotation.z = Math.PI / 2;
    culm.add(outer);
    const nodes = [-poleLen * 0.28, poleLen * 0.02, poleLen * 0.31];
    for (const nx of nodes) {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r * 1.04, r * 0.085, 6, 18), nodeMat);
      torus.rotation.y = Math.PI / 2;
      torus.position.x = nx;
      torus.castShadow = true;
      culm.add(torus);
    }
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.4, r * 0.98, 28), flesh);
      ring.position.x = s * (poleLen / 2);
      ring.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      ring.castShadow = false;
      ring.receiveShadow = true;
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.4, 2.2, 16, 1, true), cavity);
      inner.rotation.z = Math.PI / 2;
      inner.position.x = s * (poleLen / 2 - 1.05);
      const back = new THREE.Mesh(new THREE.CircleGeometry(r * 0.4, 16), hole);
      back.position.x = s * (poleLen / 2 - 1.55);
      back.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      culm.add(ring, inner, back);
    }
    culm.position.set(0, crossR * 2 + r, z);
    culm.rotation.z = (rand() - 0.5) * 0.012;
    group.add(culm);
  }

  const crossLen = span + poleR * 2 + 0.8;
  for (const x of [-poleLen * 0.32, poleLen * 0.3]) {
    const barMat = skin.clone();
    barMat.color.set(0xe7d3a4);
    const bar = shadow(new THREE.Mesh(new THREE.CylinderGeometry(crossR, crossR, crossLen, 14, 1, false), barMat));
    bar.rotation.x = Math.PI / 2;
    bar.position.set(x, crossR, 0);
    group.add(bar);
  }

  const topY = crossR * 2 + poleR * 2;
  for (const x of [-poleLen * 0.34, poleLen * 0.34]) {
    const pts = [];
    zs.forEach((z, i) => {
      pts.push(new THREE.Vector3(x, topY + 0.12, z));
      if (i < zs.length - 1) {
        pts.push(new THREE.Vector3(x + (i % 2 ? 0.15 : -0.15), crossR * 2 - 0.05, (z + zs[i + 1]) / 2));
      }
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.16, 5, false), cordMat);
    cord.castShadow = true;
    group.add(cord);
  }

  // 切口朝向镜头，侧面才能看见竹筒的空心断面。
  group.rotation.y = -Math.PI / 2;
  return { group, topY, halfW: span / 2 + poleR, halfD: poleLen / 2 };
}

const BUILDERS = { wood: buildWood, slate: buildSlate, moss: buildMoss, bamboo: buildBamboo };

export function buildPlinth(id, textures, quality) {
  const key = BUILDERS[id] ? id : 'wood';
  const built = BUILDERS[key](textures, quality);
  built.id = key;
  built.group.name = `plinth-${key}`;
  return built;
}

export function disposePlinth(built) {
  if (!built?.group) return;
  const mats = new Set();
  built.group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of [].concat(o.material || [])) if (m) mats.add(m);
  });
  for (const m of mats) m.dispose?.();
  built.group.removeFromParent();
}

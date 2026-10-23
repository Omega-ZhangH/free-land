// Fine 3D Phalaenopsis (蝴蝶兰), a leafless market cut spike.
import * as THREE from 'three';
import { paramSurface, taperTube, rng, V3 } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';

const cache = new Map();
const cached = (key, make) => cache.get(key) || (cache.set(key, make()), cache.get(key));
const quality = d => d?.petalScale ?? 1;
const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f774d, roughness: 0.68, vertexColors: true });
const pedicelMat = new THREE.MeshStandardMaterial({ color: 0xc5e4ae, roughness: 0.55, vertexColors: true });
const ovaryMat = new THREE.MeshStandardMaterial({ color: 0xc5e4ae, roughness: 0.55 });
const columnMat = new THREE.MeshPhysicalMaterial({ color: 0xf8f4ea, roughness: 0.38, sheen: 0.28, side: THREE.DoubleSide });
const callusMat = new THREE.MeshPhysicalMaterial({ color: 0xe9a52d, roughness: 0.34, sheen: 0.25 });
const markMat = new THREE.MeshStandardMaterial({ color: 0xa92c55, roughness: 0.42 });

function petalMat(hex) {
  const c = new THREE.Color(hex);
  const m = new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, side: THREE.DoubleSide, roughness: 0.45, sheen: 0.32, sheenRoughness: 0.45, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.48), emissive: c, emissiveIntensity: c.r > 0.9 && c.g > 0.85 ? 0.48 : 0.20 });
  m.userData.role = 'petal'; applyOrganMaps(m, 'petal', 0.24); addBacklight(m, 0.22); addPaleMix(m); return m;
}
function whiteColor(u, v, kind) { const base = kind === 'sepal' ? 0.975 : 0.992; const cream = Math.max(0, 1 - v) * 0.018; return [Math.min(1, base + cream), Math.min(1, base + cream * 0.7), Math.max(0, base - 0.01 * v)]; }

function orchidSurface(width, height, kind, detail) {
  const nu = Math.max(12, Math.round((kind === 'lip' ? 9 : 12) * quality(detail))), nv = Math.max(9, Math.round((kind === 'lip' ? 12 : 16) * quality(detail)));
  const key = `orchid-${kind}-${width.toFixed(3)}-${height.toFixed(3)}-${nu}-${nv}`;
  return cached(key, () => {
    const g = paramSurface((u, v, out) => {
    const s = u * 2 - 1, broad = Math.pow(Math.sin(Math.PI * v), kind === 'sepal' ? 0.62 : 0.48);
    const shoulder = kind === 'sepal' ? (0.9 + 0.1 * Math.pow(1 - v, 0.5)) : (0.96 + 0.04 * Math.cos((v - 0.42) * Math.PI));
    const half = width * 0.5 * broad * shoulder * (1 - 0.055 * s * s);
    let y = (v - 0.5) * height; if (kind === 'lip') y -= 0.08 * height * Math.sin(Math.PI * v);
    let z;
    if (kind === 'petal') {
      // 花面在 xy 上朝 +Z。只留一条浅中肋，侧面看是薄片，不再鼓成球。
      z = height * 0.045 * Math.sin(Math.PI * v) * (1 - 0.4 * s * s);
    } else {
      const cup = height * (kind === 'lip' ? 0.07 : 0.055) * (0.35 + 0.65 * v) * (1 - 0.2 * s * s);
      const ridge = height * 0.012 * Math.sin(Math.PI * v) * Math.cos(s * Math.PI * 2);
      z = cup + ridge + 0.012 * height * Math.pow(Math.abs(s), 1.7);
    }
    out.set(s * half, y, z);
    }, nu, nv, { thickness: kind === 'sepal' ? 0.045 : 0, color: (u, v) => whiteColor(u, v, kind) });
    // 花面要朝 +Z 镜头。单层花瓣的默认绕序可能背对相机，这里按实际法线翻到正面。
    const index = g.index, pos = g.attributes.position;
    const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();
    let facing = 0;
    const stride = Math.max(1, Math.floor(index.count / 3 / 24)) * 3;
    for (let i = 0; i < index.count; i += stride) {
      pa.fromBufferAttribute(pos, index.getX(i));
      pb.fromBufferAttribute(pos, index.getX(i + 1));
      pc.fromBufferAttribute(pos, index.getX(i + 2));
      facing += pb.sub(pa).cross(pc.sub(pa)).z;
    }
    if (facing < 0) {
      for (let i = 0; i < index.count; i += 3) { const b = index.getX(i + 1), c = index.getX(i + 2); index.setX(i + 1, c); index.setX(i + 2, b); }
    }
    g.computeVertexNormals();
    index.needsUpdate = true;
    return g;
  });
}
function addMesh(group, name, geometry, material, position, angle = 0, scale = 1, small = false) { const mesh = new THREE.Mesh(geometry.clone(), material); mesh.name = name; mesh.position.copy(position); mesh.rotation.z = angle; mesh.scale.setScalar(scale); mesh.castShadow = !small; mesh.receiveShadow = true; group.add(mesh); return mesh; }
function tube(group, name, curve, radius, material, detail, small = false, tint = [0.44, 0.65, 0.36]) { return addMesh(group, name, taperTube(curve, t => radius * (1 - 0.2 * t), Math.max(7, Math.round(10 * quality(detail))), Math.max(5, Math.round(7 * quality(detail))), { color: () => tint }), material, V3(), 0, 1, small); }
function pedicelCurve(tip) {
  // 二次贝塞尔停在控制点凸包里，中线不会绕到花茎背面。
  const mid = V3(tip.x * 0.42, tip.y * 0.35 + 0.05, tip.z * 0.58 + 0.06);
  return new THREE.QuadraticBezierCurve3(V3(), mid, tip.clone());
}
function pedicelPath(i, random) {
  // 全部挂在朝相机的同一侧，并向下垂。横向只留一点点，不再左右交替。
  const jitter = 0.96 + random() * 0.06;
  const lat = (0.22 + (i % 3) * 0.04) * jitter;
  const drop = -(1.45 + (i % 3) * 0.12) * jitter;
  const fwd = (1.55 + (i % 2) * 0.1) * jitter;
  const tip = V3(lat, drop, Math.abs(fwd));
  let curve = pedicelCurve(tip);
  const length = curve.getLength();
  if (length < 2.15 || length > 3.35) {
    const s = (length < 2.15 ? 2.35 : 3.15) / length;
    tip.multiplyScalar(s);
    curve = pedicelCurve(tip);
  }
  return { tip, curve };
}
function addPedicel(nodeGroup, name, curve, detail) {
  const geo = taperTube(curve, t => 0.146 - 0.022 * t, Math.max(8, Math.round(12 * quality(detail))), Math.max(6, Math.round(8 * quality(detail))), { color: () => [0.98, 1, 0.93] });
  return addMesh(nodeGroup, name, geo, pedicelMat, V3());
}
function attachNode(plant, id, nodePoint, path, detail) {
  const nodeGroup = new THREE.Group();
  nodeGroup.name = `orchid-${id}-node`;
  nodeGroup.position.copy(nodePoint);
  nodeGroup.userData.restPosition = nodePoint.clone();
  plant.add(nodeGroup);
  addPedicel(nodeGroup, id === 'tip' ? 'orchid-tip-bud-pedicel' : `orchid-${id}-pedicel`, path.curve, detail);
  return nodeGroup;
}
function budGeometry(width, height, detail) {
  const seg = Math.max(12, Math.round(18 * quality(detail))), key = `orchid-bud-${width}-${height}-${seg}`;
  return cached(key, () => { const p = [new THREE.Vector2(0, -height * 0.5), new THREE.Vector2(width * 0.22, -height * 0.4), new THREE.Vector2(width * 0.46, -height * 0.14), new THREE.Vector2(width * 0.48, height * 0.2), new THREE.Vector2(width * 0.32, height * 0.43), new THREE.Vector2(0, height * 0.5)]; const g = new THREE.LatheGeometry(p, seg), col = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < g.attributes.position.count; i++) { const y = THREE.MathUtils.clamp(g.attributes.position.getY(i) / height + 0.5, 0, 1); col.set([0.84 + 0.12 * y, 0.91 + 0.06 * y, 0.75 + 0.14 * y], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; });
}
function addBud(group, i, center, size, detail, random, budMat, sutureMat) {
  const budGroup = new THREE.Group(); budGroup.name = `orchid-${i}-budgroup`; budGroup.position.copy(center); group.add(budGroup); group = budGroup; center = new THREE.Vector3();
  const w = size * 0.38, h = size * 0.86, hang = V3(0, -0.16 * size, 0.04 * size);
  const neck = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), ovaryMat); neck.name = `orchid-${i}-ovary`; neck.position.set(0, -0.05 * size, 0.015 * size); neck.scale.set(0.11 * size, 0.14 * size, 0.11 * size); group.add(neck);
  addMesh(group, `orchid-${i}-bud`, budGeometry(w, h, detail), budMat, center.clone().add(hang), (random() - 0.5) * 0.14, 1, true);
  for (const side of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V3(side * w * 0.05, -h * 0.38, w * 0.48), V3(side * w * 0.12, 0, w * 0.5), V3(side * w * 0.03, h * 0.4, w * 0.44)]); const seam = tube(group, `orchid-${i}-bud-suture-${side < 0 ? 0 : 1}`, c, 0.018 * size, sutureMat, detail, true); seam.position.copy(center).add(hang); }
}
function addOpenFlower(group, i, center, diameter, family, detail, jitter, halfOpen) {
  let host = group; while (host && !host.userData._petalMat) host = host.parent;
  const pm = host.userData._petalMat;
  const flowerGroup = new THREE.Group(); flowerGroup.name = `orchid-${i}-flower`; flowerGroup.position.copy(center); group.add(flowerGroup); group = flowerGroup; center = new THREE.Vector3();
  const k = halfOpen ? 0.9 : 1, s = diameter * k, S = (w, h, kind) => orchidSurface(w * s, h * s, kind, detail);
  // 花心落到花梗末端下方，花茎贴着花的上缘，而不是从花心穿过去。
  const hang = V3(0, -0.32 * s, 0.02 * s);
  const neck = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), ovaryMat); neck.name = `orchid-${i}-ovary`; neck.position.set(0, -0.05 * s, 0.015 * s); neck.scale.set(0.11 * s, 0.16 * s, 0.11 * s); neck.castShadow = true; group.add(neck);
  const at = (x, y, z) => center.clone().add(hang).add(V3(x, y, z));
  // 三枚窄萼片排成 Y：一枚朝上，两枚斜向下。
  const yArm = 2.15;
  const sepalArms = [
    [0, 0, 0, 1],
    [1, yArm, -Math.sin(yArm), Math.cos(yArm)],
    [2, -yArm, Math.sin(yArm), Math.cos(yArm)],
  ];
  for (const [n, ang, dx, dy] of sepalArms) {
    addMesh(group, `orchid-${i}-sepal-${n}`, S(0.16, 0.50, 'sepal'), pm, at(dx * 0.13 * s, dy * 0.13 * s, 0.02 * s), ang + jitter * 0.08);
  }
  // 两枚宽侧瓣分居左右，比萼片宽得多。
  addMesh(group, `orchid-${i}-petal-0`, S(0.60, 0.38, 'petal'), pm, at(-0.18 * s, 0.03 * s, 0.05 * s), -0.22 + jitter);
  addMesh(group, `orchid-${i}-petal-1`, S(0.60, 0.38, 'petal'), pm, at(0.18 * s, 0.03 * s, 0.05 * s), 0.22 + jitter);
  // 唇瓣约 0.3×花径，三裂：中裂片 + 两侧裂片。材质与花瓣同一套（同一 MeshPhysical 光照）。
  const lip = addMesh(group, `orchid-${i}-lip`, S(0.20, 0.145, 'lip'), pm, at(0, -0.16 * s, 0.14 * s));
  // 倾到相机前方仍保持花面法线朝 +Z（cos(0.5)≈0.88）。
  lip.rotation.x = -0.5;
  for (const side of [-1, 1]) {
    const lobe = addMesh(group, `orchid-${i}-lip-lobe-${side < 0 ? 0 : 1}`, S(0.092, 0.10, 'lip'), pm, at(side * 0.092 * s, -0.045 * s, 0.12 * s), side * 0.55);
    lobe.rotation.x = -0.35;
    const c = new THREE.CatmullRomCurve3([V3(side * 0.025 * s, -0.155 * s, 0.13 * s).add(hang), V3(side * 0.055 * s, -0.175 * s, 0.145 * s).add(hang), V3(side * 0.035 * s, -0.15 * s, 0.16 * s).add(hang)]);
    tube(group, `orchid-${i}-lip-tendril-${side < 0 ? 0 : 1}`, c, 0.007 * s, pm, detail, true, [1, 1, 1]);
  }
  const ridge = new THREE.Mesh(new THREE.SphereGeometry(1, Math.max(8, Math.round(12 * quality(detail))), Math.max(5, Math.round(7 * quality(detail)))), callusMat); ridge.name = `orchid-${i}-callus`; ridge.position.copy(at(0, -0.07 * s, 0.22 * s)); ridge.scale.set(0.09 * s, 0.048 * s, 0.03 * s); ridge.castShadow = true; group.add(ridge);
  for (const side of [-1, 1]) addMesh(group, `orchid-${i}-callus-mark-${side < 0 ? 0 : 1}`, new THREE.SphereGeometry(1, 7, 5), markMat, at(side * 0.018 * s, -0.07 * s, 0.15 * s), 0, 0.01 * s, true);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * s, 0.022 * s, 0.09 * s, Math.max(8, Math.round(10 * quality(detail)))), columnMat); col.name = `orchid-${i}-column`; col.position.copy(at(0, -0.02 * s, 0.13 * s)); col.rotation.x = Math.PI / 2; col.castShadow = true; group.add(col);
}

function buildOrchid(length, seed, color, detail) {
  const random = rng((seed || 1) >>> 0), L = Math.max(30, +length || 42), base = new THREE.Color(color || '#f7f4f0'), family = base.r > base.g + 0.06 ? 'pink' : 'white';
  const group = new THREE.Group(); group.userData._petalMat = petalMat(base);
  const budColor = family === 'pink' ? new THREE.Color('#bbcf9b').lerp(base, 0.2) : new THREE.Color('#dce9c8');
  const budMat = new THREE.MeshPhysicalMaterial({ color: budColor, vertexColors: true, side: THREE.DoubleSide, roughness: 0.48, sheen: 0.14 });
  const sutureMat = new THREE.MeshStandardMaterial({ color: family === 'pink' ? 0xa96a84 : 0x91a77b, roughness: 0.56 });
  const curve = new THREE.CatmullRomCurve3([
    V3(0, 0, 0), V3(0, L*0.22, 0), V3(0.2, L*0.48, 0),
    V3(1.5, L*0.64, 0), V3(L*0.16, L*0.78, 0), V3(L*0.34, L*0.82, 0),
    V3(L*0.52, L*0.75, 0), V3(L*0.68, L*0.61, 0), V3(L*0.77, L*0.45, 0)
  ], false, 'centripetal');
  const stem = new THREE.Mesh(taperTube(curve, t => 0.2 - 0.06 * t, Math.max(18, Math.round(26 * quality(detail))), Math.max(7, Math.round(10 * quality(detail))), { color: t => [0.38 + 0.1 * (1 - t), 0.58 + 0.1 * (1 - t), 0.34 + 0.07 * (1 - t)] }), stemMat); stem.name = 'orchid-stem'; stem.castShadow = stem.receiveShadow = true; group.add(stem);
  const flowers = 7, open = 5, buds = 2, flowerStats = [];
  // 花茎按弧长计。单朵花径约 1/5–1/6 花茎，一枝 7 朵（6–8 的中间），从下往上变小，彼此几乎挨着。
  const stemArc = curve.getLength();
  const bottom = stemArc / 5.15;
  const sizes = [];
  for (let i = 0; i < open; i++) sizes.push(bottom * Math.pow(0.97, i));
  sizes.push(sizes[sizes.length - 1] * 0.78, sizes[sizes.length - 1] * 0.78 * 0.72);
  const steps = [];
  for (let i = 0; i < flowers - 1; i++) steps.push(0.93 * 0.5 * (sizes[i] + sizes[i + 1]));
  const span = steps.reduce((a, b) => a + b, 0);
  let arc = Math.max(stemArc * 0.04, (stemArc - span) * 0.42);
  const arcs = [];
  for (let i = 0; i < flowers; i++) { arcs.push(Math.min(0.992, arc / stemArc)); if (i < steps.length) arc += steps[i]; }
  let head = new THREE.Vector3();
  for (let i = 0; i < flowers; i++) {
    const node = curve.getPointAt(arcs[i]), path = pedicelPath(i, random), center = node.clone().add(path.tip);
    const nodeGroup = attachNode(group, i, node, path, detail);
    nodeGroup.userData.arc = arcs[i];
    const size = sizes[i], isOpen = i < open, halfOpen = i === open - 1;
    flowerStats.push({ index: i, size, diameter: size, open: isOpen, halfOpen, bud: !isOpen, center: center.clone(), pedicelTip: center.clone() });
    if (isOpen) { addOpenFlower(nodeGroup, i, path.tip.clone(), size, family, detail, (random() - 0.5) * (16 * Math.PI / 180), halfOpen); head.add(center); }
    else addBud(nodeGroup, i, path.tip.clone(), size * (i === open ? 0.55 : 0.36), detail, random, budMat, sutureMat);
  }
  head.multiplyScalar(1 / open); const petal = group.userData._petalMat; delete group.userData._petalMat;
  group.userData = { type: 'orchid', orchid: { flowers, open, buds, closedBuds: buds, halfOpen: 1, flowerStats, stemLength: stemArc, apex: curve.getPointAt(0.55).clone(), tip: curve.getPointAt(1).clone(), family }, stemMat, accent: [petal], head, headR: bottom * 0.55, stemR: 0.19, heads: [], flattened: false, detailTier: detail?.tier || 'high' };
  if (detail?.castShadowSmall === false) group.traverse(o => { if (o.isMesh && /bud|suture|tendril|callus-mark/.test(o.name)) o.castShadow = false; }); return group;
}

export const ORCHID = { orchid: { name: '蝴蝶兰', tag: '精细建模', en: 'Phalaenopsis · true 3D', cat: 'main', defLen: 42, colors: ['#f7f4f0', '#f2b6cf', '#c55a9a'], note: '单枝拱形市场切花蝴蝶兰，无叶。' } };
export function buildOrchidPlant(type, length, seed, color, detail) { return buildOrchid(length || ORCHID.orchid.defLen, seed, color || ORCHID.orchid.colors[0], detail); }

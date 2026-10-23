// Fine 3D Phalaenopsis (蝴蝶兰), a leafless market cut spike.
import * as THREE from 'three';
import { paramSurface, taperTube, rng, V3 } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';

const cache = new Map();
const cached = (key, make) => cache.get(key) || (cache.set(key, make()), cache.get(key));
const quality = d => d?.petalScale ?? 1;
const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f774d, roughness: 0.68, vertexColors: true });
const pedicelMat = new THREE.MeshStandardMaterial({ color: 0x658956, roughness: 0.62, vertexColors: true });
const columnMat = new THREE.MeshPhysicalMaterial({ color: 0xf8f4ea, roughness: 0.38, sheen: 0.28, side: THREE.DoubleSide });
const callusMat = new THREE.MeshPhysicalMaterial({ color: 0xe9a52d, roughness: 0.34, sheen: 0.25 });
const markMat = new THREE.MeshStandardMaterial({ color: 0xa92c55, roughness: 0.42 });

function petalMat(hex) {
  const c = new THREE.Color(hex);
  const m = new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, side: THREE.DoubleSide, roughness: 0.45, sheen: 0.32, sheenRoughness: 0.45, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.48), emissive: c, emissiveIntensity: c.r > 0.9 && c.g > 0.85 ? 0.48 : 0.20 });
  m.userData.role = 'petal'; applyOrganMaps(m, 'petal', 0.24); addBacklight(m, 0.22); addPaleMix(m); return m;
}
function lipMat(hex) {
  const c = new THREE.Color(hex);
  const m = new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, side: THREE.DoubleSide, roughness: 0.4, sheen: 0.3, sheenColor: new THREE.Color(0xfff8ee) });
  m.userData.role = 'petal'; applyOrganMaps(m, 'petal', 0.22); addBacklight(m, 0.2); addPaleMix(m); m.emissive.copy(c); m.emissiveIntensity = 0.12; return m;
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
    const cup = height * (kind === 'lip' ? 0.07 : 0.055) * (0.35 + 0.65 * v) * (1 - 0.2 * s * s);
    const ridge = height * 0.012 * Math.sin(Math.PI * v) * Math.cos(s * Math.PI * 2);
    out.set(s * half, y, cup + ridge + 0.012 * height * Math.pow(Math.abs(s), 1.7));
    }, nu, nv, { thickness: kind === 'lip' ? 0.035 : 0.045, color: (u, v) => whiteColor(u, v, kind) });
    // paramSurface's default sheet winding points away from the front camera;
    // orchid faces are deliberately wound toward +Z.
    const index = g.index;
    for (let i = 0; i < index.count; i += 3) { const b = index.getX(i + 1), c = index.getX(i + 2); index.setX(i + 1, c); index.setX(i + 2, b); }
    g.computeVertexNormals();
    index.needsUpdate = true;
    return g;
  });
}
function addMesh(group, name, geometry, material, position, angle = 0, scale = 1, small = false) { const mesh = new THREE.Mesh(geometry.clone(), material); mesh.name = name; mesh.position.copy(position); mesh.rotation.z = angle; mesh.scale.setScalar(scale); mesh.castShadow = !small; mesh.receiveShadow = true; group.add(mesh); return mesh; }
function tube(group, name, curve, radius, material, detail, small = false) { return addMesh(group, name, taperTube(curve, t => radius * (1 - 0.2 * t), Math.max(7, Math.round(10 * quality(detail))), Math.max(5, Math.round(7 * quality(detail))), { color: () => [0.44, 0.65, 0.36] }), material, V3(), 0, 1, small); }
function budGeometry(width, height, detail) {
  const seg = Math.max(12, Math.round(18 * quality(detail))), key = `orchid-bud-${width}-${height}-${seg}`;
  return cached(key, () => { const p = [new THREE.Vector2(0, -height * 0.5), new THREE.Vector2(width * 0.22, -height * 0.4), new THREE.Vector2(width * 0.46, -height * 0.14), new THREE.Vector2(width * 0.48, height * 0.2), new THREE.Vector2(width * 0.32, height * 0.43), new THREE.Vector2(0, height * 0.5)]; const g = new THREE.LatheGeometry(p, seg), col = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < g.attributes.position.count; i++) { const y = THREE.MathUtils.clamp(g.attributes.position.getY(i) / height + 0.5, 0, 1); col.set([0.84 + 0.12 * y, 0.91 + 0.06 * y, 0.75 + 0.14 * y], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; });
}
function addBud(group, i, center, size, detail, random, budMat, sutureMat) {
  const budGroup = new THREE.Group(); budGroup.name = `orchid-${i}-budgroup`; budGroup.position.copy(center); group.add(budGroup); group = budGroup; center = new THREE.Vector3();
  const w = size * 0.38, h = size * 0.86; addMesh(group, `orchid-${i}-bud`, budGeometry(w, h, detail), budMat, center, (random() - 0.5) * 0.14, 1, true);
  for (const side of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V3(side * w * 0.05, -h * 0.38, w * 0.48), V3(side * w * 0.12, 0, w * 0.5), V3(side * w * 0.03, h * 0.4, w * 0.44)]); tube(group, `orchid-${i}-bud-suture-${side < 0 ? 0 : 1}`, c, 0.018 * size, sutureMat, detail, true).position.copy(center); }
}
function addOpenFlower(group, i, center, diameter, family, detail, jitter, halfOpen) {
  const pm = group.userData._petalMat, lm = group.userData._lipMat;
  const flowerGroup = new THREE.Group(); flowerGroup.name = `orchid-${i}-flower`; flowerGroup.position.copy(center); group.add(flowerGroup); group = flowerGroup; center = new THREE.Vector3();
  const k = halfOpen ? 0.9 : 1, s = diameter * k, S = (w, h, kind) => orchidSurface(w * s, h * s, kind, detail);
  addMesh(group, `orchid-${i}-sepal-0`, S(0.30, 0.42, 'sepal'), pm, center.clone().add(V3(0, 0.25 * s, 0.015)), jitter * 0.12);
  addMesh(group, `orchid-${i}-sepal-1`, S(0.27, 0.42, 'sepal'), pm, center.clone().add(V3(-0.18 * s, -0.18 * s, 0.025)), -0.66 + jitter * 0.12);
  addMesh(group, `orchid-${i}-sepal-2`, S(0.27, 0.42, 'sepal'), pm, center.clone().add(V3(0.18 * s, -0.18 * s, 0.025)), 0.66 + jitter * 0.12);
  addMesh(group, `orchid-${i}-petal-0`, S(0.5, 0.48, 'petal'), pm, center.clone().add(V3(-0.25 * s, 0.02 * s, 0.1)), -0.1 + jitter);
  addMesh(group, `orchid-${i}-petal-1`, S(0.5, 0.48, 'petal'), pm, center.clone().add(V3(0.25 * s, 0.02 * s, 0.1)), 0.1 + jitter);
  addMesh(group, `orchid-${i}-lip`, S(0.42, 0.38, 'lip'), lm, center.clone().add(V3(0, -0.22 * s, 0.16 * s)));
  const tendrilMat = lm.clone(); tendrilMat.vertexColors = false;
  for (const side of [-1, 1]) { addMesh(group, `orchid-${i}-lip-lobe-${side < 0 ? 0 : 1}`, S(0.14, 0.18, 'lip'), lm, center.clone().add(V3(side * 0.10 * s, -0.16 * s, 0.18 * s)), side * 0.42); const c = new THREE.CatmullRomCurve3([V3(side * 0.04 * s, -0.28 * s, 0.16 * s), V3(side * 0.08 * s, -0.26 * s, 0.15 * s), V3(side * 0.05 * s, -0.22 * s, 0.14 * s)]); tube(group, `orchid-${i}-lip-tendril-${side < 0 ? 0 : 1}`, c, 0.006 * s, tendrilMat, detail, true).position.copy(center); }
  const ridge = new THREE.Mesh(new THREE.SphereGeometry(1, Math.max(8, Math.round(12 * quality(detail))), Math.max(5, Math.round(7 * quality(detail)))), callusMat); ridge.name = `orchid-${i}-callus`; ridge.position.copy(center).add(V3(0, -0.18 * s, 0.18 * s)); ridge.scale.set(0.07 * s, 0.022 * s, 0.018 * s); ridge.castShadow = true; group.add(ridge);
  for (const side of [-1, 1]) addMesh(group, `orchid-${i}-callus-mark-${side < 0 ? 0 : 1}`, new THREE.SphereGeometry(1, 7, 5), markMat, center.clone().add(V3(side * 0.022 * s, -0.17 * s, 0.175 * s)), 0, 0.012 * s, true);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.026 * s, 0.11 * s, Math.max(8, Math.round(10 * quality(detail)))), columnMat); col.name = `orchid-${i}-column`; col.position.copy(center).add(V3(0, -0.06 * s, 0.23 * s)); col.rotation.x = Math.PI / 2; col.castShadow = true; group.add(col);
}

function buildOrchid(length, seed, color, detail) {
  const random = rng((seed || 1) >>> 0), L = Math.max(30, +length || 42), base = new THREE.Color(color || '#f7f4f0'), family = base.r > base.g + 0.06 ? 'pink' : 'white';
  const group = new THREE.Group(); group.userData._petalMat = petalMat(base); group.userData._lipMat = lipMat(base);
  const budColor = family === 'pink' ? new THREE.Color('#bbcf9b').lerp(base, 0.2) : new THREE.Color('#dce9c8');
  const budMat = new THREE.MeshPhysicalMaterial({ color: budColor, vertexColors: true, side: THREE.DoubleSide, roughness: 0.48, sheen: 0.14 });
  const sutureMat = new THREE.MeshStandardMaterial({ color: family === 'pink' ? 0xa96a84 : 0x91a77b, roughness: 0.56 });
  const curve = new THREE.CatmullRomCurve3([
    V3(0, 0, 0), V3(0, L*0.22, 0), V3(0.2, L*0.48, 0),
    V3(1.5, L*0.64, 0), V3(L*0.16, L*0.78, 0), V3(L*0.34, L*0.82, 0),
    V3(L*0.52, L*0.75, 0), V3(L*0.68, L*0.61, 0), V3(L*0.77, L*0.45, 0)
  ], false, 'centripetal');
  const stem = new THREE.Mesh(taperTube(curve, t => 0.2 - 0.06 * t, Math.max(18, Math.round(26 * quality(detail))), Math.max(7, Math.round(10 * quality(detail))), { color: t => [0.38 + 0.1 * (1 - t), 0.58 + 0.1 * (1 - t), 0.34 + 0.07 * (1 - t)] }), stemMat); stem.name = 'orchid-stem'; stem.castShadow = stem.receiveShadow = true; group.add(stem);
  const flowers = 9, open = 7, buds = 2, flowerStats = [], nodeTs = [0.48, 0.62, 0.72, 0.82, 0.89, 0.945, 0.975, 0.99, 0.997]; let head = new THREE.Vector3();
  for (let i = 0; i < flowers; i++) { const t = nodeTs[i], node = curve.getPointAt(t), center = node.clone().add(V3((i % 2 ? -1 : 1) * (3.0 + 0.22 * random()), -0.55 - i * 0.13, 0.25)); tube(group, `orchid-${i}-pedicel`, new THREE.CatmullRomCurve3([node, node.clone().add(V3((random() - 0.5) * 0.22, -0.18, 0)), center]), 0.075 - 0.006 * i, pedicelMat, detail); const size = 7.7 * Math.pow(0.95, i), isOpen = i < open, halfOpen = i === open - 1; flowerStats.push({ index: i, size, diameter: size, open: isOpen, halfOpen, bud: !isOpen, center: center.clone(), pedicelTip: center.clone() }); if (isOpen) { addOpenFlower(group, i, center, size, family, detail, (random() - 0.5) * (16 * Math.PI / 180), halfOpen); head.add(center); } else addBud(group, i, center, size * (i === 7 ? 0.38 : 0.28), detail, random, budMat, sutureMat); }
  // A third, smallest terminal bud hangs just beyond the two metadata buds;
  // it keeps the drooping tip readable without changing the established
  // flowerStats contract used by the app and tests.
  const tipNode = curve.getPointAt(1), tipCenter = tipNode.clone().add(V3(-0.2, -0.8, 0.25));
  tube(group, 'orchid-tip-bud-pedicel', new THREE.CatmullRomCurve3([tipNode, tipNode.clone().add(V3(-0.08, -0.28, 0)), tipCenter]), 0.055, pedicelMat, detail, true);
  addBud(group, 'tip', tipCenter, 1.35, detail, random, budMat, sutureMat);
  head.multiplyScalar(1 / open); const petal = group.userData._petalMat, lip = group.userData._lipMat; delete group.userData._petalMat; delete group.userData._lipMat;
  group.userData = { type: 'orchid', orchid: { flowers, open, buds, closedBuds: buds, halfOpen: 1, flowerStats, apex: curve.getPointAt(0.55).clone(), tip: curve.getPointAt(1).clone(), family }, stemMat, accent: [petal, lip], head, headR: 6.2, stemR: 0.19, heads: [], flattened: false, detailTier: detail?.tier || 'high' };
  if (detail?.castShadowSmall === false) group.traverse(o => { if (o.isMesh && /bud|suture|tendril|callus-mark/.test(o.name)) o.castShadow = false; }); return group;
}

export const ORCHID = { orchid: { name: '蝴蝶兰', tag: '精细建模', en: 'Phalaenopsis · true 3D', cat: 'main', defLen: 42, colors: ['#f7f4f0', '#f2b6cf', '#c55a9a'], note: '单枝拱形市场切花蝴蝶兰，无叶。' } };
export function buildOrchidPlant(type, length, seed, color, detail) { return buildOrchid(length || ORCHID.orchid.defLen, seed, color || ORCHID.orchid.colors[0], detail); }

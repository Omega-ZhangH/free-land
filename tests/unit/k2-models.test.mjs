// K2 绣球精细模型：能构建、标记、三角形预算、换色、圆球花头、同色相渐变、画质分档。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor } from '../../src/plants.js';
import { buildHydrangeaPlant, hydrangeaRimColor } from '../../src/models3d/hydrangea.js';
import { modelDetail, TRIANGLE_BUDGET } from '../../src/model-detail.js';
import { prepareDeform, applyDeform, Spine } from '../../src/physics.js';
import { setHeadScale } from '../../src/flowers-next.js';

const COLORS = ['#8fa6d6', '#b7a6d6', '#e6eef0', '#d97fa6', '#a6c48a'];

function renderedTris(group) {
  let n = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    const base = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    n += base * (o.isInstancedMesh ? o.count : 1);
  });
  return n;
}

function named(group, name) {
  let found = null;
  group.traverse((o) => { if (o.name === name) found = o; });
  return found;
}

function floretMeshes(group) {
  const list = [];
  group.traverse((o) => { if (o.isInstancedMesh && o.name === 'hydrangea-florets') list.push(o); });
  return list;
}

function instancePoints(mesh) {
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const pts = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    pts.push(p.setFromMatrixPosition(m).clone());
  }
  return pts;
}

function minPairDistance(pts) {
  let min = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) min = Math.min(min, pts[i].distanceTo(pts[j]));
  }
  return min;
}

test('绣球注册为精细建模，沿用原来的 id 和五色', () => {
  const p = PLANTS.hydrangea;
  assert.equal(p.tag, '精细建模');
  assert.equal(p.name, '绣球');
  assert.equal(p.cat, 'main');
  assert.equal(p.defLen, 24);
  assert.deepEqual(p.colors, COLORS);
  assert.equal(p.colorNames.length, COLORS.length);
});

function leafMeshOf(group) {
  let found = null;
  group.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.material?.name === 'hydrangea-leaf') found = o;
  });
  return found;
}

test('能构建：四分之三圆球、十字圆萼片、一对卵形叶、细褐绿茎', () => {
  const g = buildPlant('hydrangea', 24, 3, COLORS[0]);
  assert.equal(g.userData.modelDetail.tier, 'high');
  assert.equal(g.userData.detailTier, 'high');
  assert.equal(g.userData.stats.hollow, true);
  const n = g.userData.stats.florets;
  assert.ok(n >= 220 && n <= 340, String(n));
  assert.equal(g.userData.stats.petals, n * 4);
  assert.equal(g.userData.stats.leaves, 2);
  assert.equal(g.userData.stats.leafGaps.length, 1);
  for (const gap of g.userData.stats.leafGaps) {
    assert.ok(gap >= 1.6 && gap <= 5.5, `叶节离花头 ${gap}`);
  }
  for (const t of g.userData.stats.leafAttachT) {
    assert.ok(t > 0.62 && t < 0.88, `叶贴在花头底面或落到茎中段 t=${t}`);
  }
  assert.ok(g.userData.stats.protrude >= 6 && g.userData.stats.protrude <= 40, `探出的小花 ${g.userData.stats.protrude}`);
  assert.ok(g.userData.stats.outlineSpread > 0.08 && g.userData.stats.outlineSpread < 0.38, `轮廓 ${g.userData.stats.outlineSpread}`);
  assert.ok(g.userData.stats.tipOffset > 1.4, `茎太平 ${g.userData.stats.tipOffset}`);
  assert.ok(g.userData.stats.aspect > 0.68 && g.userData.stats.aspect < 0.82, `花头高宽比 ${g.userData.stats.aspect}`);
  assert.ok(g.userData.head && Number.isFinite(g.userData.headR));
  const diam = g.userData.stats.headDiam;
  assert.ok(diam >= 18 && diam <= 20, `花头直径 ${diam}`);
  assert.ok(Math.abs(g.userData.headR * 2 - diam) < 0.2);
  assert.ok(diam / (g.userData.stemR * 2) >= 6.5, `花头/茎 ${diam / (g.userData.stemR * 2)}`);
  for (const len of g.userData.stats.leafLens) {
    assert.ok(len >= 8 && len <= 12, `叶长 ${len}`);
  }
  assert.equal(g.userData.stats.leafPairs.length, 1);
  assert.ok(g.userData.stemR > 0.28 && g.userData.stemR < 0.6, String(g.userData.stemR));
  const stemCol = g.userData.stemMat.color;
  assert.ok(stemCol.g >= stemCol.r && stemCol.r > stemCol.b && stemCol.g > stemCol.b, '茎要褐绿，不要发黄');
  assert.ok(g.userData.stats.pedicelMax < 1.05, String(g.userData.stats.pedicelMax));

  const tris = renderedTris(g);
  assert.ok(tris > 20000 && tris <= 60000 && tris < TRIANGLE_BUDGET, String(tris));

  const meshes = floretMeshes(g);
  assert.ok(meshes.length >= 2);
  const counted = meshes.reduce((s, m) => s + m.count, 0);
  assert.equal(counted, n);
  const florets = meshes[0];
  florets.geometry.computeBoundingBox();
  const size = florets.geometry.boundingBox.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.z);
  assert.ok(size.x > 1.7 && size.x < 2.5 && size.z > 1.7 && size.z < 2.5, `四瓣直径 ${size.x} ${size.z}`);
  assert.ok(span >= 1.7 && span <= 2.5, `小花直径 ${span}`);
  assert.ok(size.y > 0.2 && size.y < span * 0.38, `萼片要微拱 ${size.y}`);
  assert.ok(florets.geometry.getAttribute('floretRim'), '缺边缘渐变');
  const depths = meshes.map((m) => {
    m.geometry.computeBoundingBox();
    return m.geometry.boundingBox.min.y;
  });
  assert.ok(Math.min(...depths) > -0.45, `萼片卷得太深 ${Math.min(...depths)}`);
  assert.ok(g.userData.stats.rimMin < 0.15 && g.userData.stats.rimMax > 0.85, `渐变位置 ${g.userData.stats.rimMin} ${g.userData.stats.rimMax}`);

  const pts = meshes.flatMap(instancePoints);
  const gap = g.userData.stats.minOuterGap;
  // 外层相邻花心有下限：缺刻可以露出来，花心不能叠到一起。里层另算，用来挡住空隙。
  assert.ok(gap > span * 0.42, `相邻小花中心间距低于下限 ${gap} vs ${span}`);
  assert.ok(gap < span * 1.05, `小花之间裂开 ${gap} vs ${span}`);

  const head = g.userData.head;
  const facing = pts.filter((p) => p.y > head.y).length;
  assert.ok(facing >= 100 && facing <= 220, `可见半球小花 ${facing}`);
  let minDy = Infinity;
  let maxDy = -Infinity;
  let maxH = 0;
  for (const p of pts) {
    const dy = p.y - head.y;
    minDy = Math.min(minDy, dy);
    maxDy = Math.max(maxDy, dy);
    maxH = Math.max(maxH, Math.hypot(p.x - head.x, p.z - head.z));
  }
  const upper = maxDy / (2 * maxH);
  assert.ok(upper > 0.38 && upper < 0.58, `上半不够圆 ${upper}`);
  const full = (maxDy - minDy) / (2 * maxH);
  assert.ok(full > 0.62 && full < 0.88, `不是四分之三球 ${full}`);
  assert.ok(minDy < -2.5, `底部没有包下来 ${minDy}`);
  assert.ok(minDy > -g.userData.headR * 0.9, `小花掉成整球 ${minDy}`);

  const leaf = leafMeshOf(g);
  assert.ok(leaf, '没有叶片');
  const lp = leaf.geometry.attributes.position;
  let maxLeafR = 0;
  let bladeBelow = 0;
  for (let i = 0; i < lp.count; i++) {
    const r = Math.hypot(lp.getX(i) - head.x, lp.getZ(i) - head.z);
    maxLeafR = Math.max(maxLeafR, r);
    if (lp.getY(i) < head.y - 1.2 && r > g.userData.headR * 0.1) bladeBelow++;
  }
  assert.ok(maxLeafR > g.userData.headR * 0.55 && maxLeafR < g.userData.headR * 1.75, `叶子过长或缩在茎里 ${maxLeafR} vs ${g.userData.headR}`);
  assert.ok(bladeBelow > 40, `花头下方看不见叶片 ${bladeBelow}`);
  let minLeafY = Infinity;
  for (let i = 0; i < lp.count; i++) minLeafY = Math.min(minLeafY, lp.getY(i));
  assert.ok(minLeafY > head.y - 16, `茎中段还有叶子 ${minLeafY} head ${head.y}`);

  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (o.material?.name === 'hydrangea-leaf') return;
    assert.notEqual(o.name, 'hydrangea-core', '花核会从缝里露出来');
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const sphere = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
    assert.ok(!(sphere.center.distanceTo(head) < 2.5 && sphere.radius > 2), `花心有实心块 r=${sphere.radius}`);
  });

  assert.equal(florets.material.userData.edgeTranslucent, true);
  assert.equal(florets.material.userData.rimGradient, true);
  assert.equal(florets.material.alphaHash, false);
  assert.equal(florets.material.transparent, false);
  assert.equal(florets.material.opacity, 1);
  assert.equal(florets.material.depthWrite, true);
  assert.doesNotMatch(florets.material.onBeforeCompile.toString(), /diffuseColor\.a \*=/);
  assert.match(florets.material.customProgramCacheKey(), /hydrangea-edge-v16/);
  assert.match(florets.material.onBeforeCompile.toString(), /vFloretRim/);
  assert.equal(florets.material.userData.gradientEdges.mode, 'same-hue');
  assert.equal(florets.material.sheen, 0);
});

function colorFamilyOf(c) {
  const { r, g, b } = c;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (Math.min(r, g, b) > 0.7 && sat < 0.14) return 'white';
  if (r > Math.max(g, b) + 0.02) return 'pink';
  if (g > Math.max(r, b) + 0.02) return 'green';
  if (b > g && r >= g) return 'purple';
  return 'blue';
}

test('五个色款都保持本色，只在外缘略变浅', () => {
  const expectFamily = {
    '#8fa6d6': 'blue',
    '#b7a6d6': 'purple',
    '#e6eef0': 'white',
    '#d97fa6': 'pink',
    '#a6c48a': 'green',
  };
  for (const hex of COLORS) {
    const center = hydrangeaRimColor(hex, 0);
    const edge = hydrangeaRimColor(hex, 1);
    const family = expectFamily[hex];
    assert.equal(colorFamilyOf(center), family, `${hex} center ${center.r.toFixed(3)} ${center.g.toFixed(3)} ${center.b.toFixed(3)}`);
    assert.equal(colorFamilyOf(edge), family, `${hex} edge ${edge.r.toFixed(3)} ${edge.g.toFixed(3)} ${edge.b.toFixed(3)}`);
    const dist = Math.hypot(edge.r - center.r, edge.g - center.g, edge.b - center.b);
    if (family === 'white') assert.ok(dist < 0.12, `${hex} ${dist}`);
    else assert.ok(dist > 0.04 && dist < 0.55, `${hex} ${dist}`);
  }
  const blue = hydrangeaRimColor('#8fa6d6', 0);
  assert.ok(blue.b > blue.g + 0.4 && blue.g > blue.r + 0.04, `蓝要是钴蓝 ${blue.r} ${blue.g} ${blue.b}`);
  const blueEdge = hydrangeaRimColor('#8fa6d6', 1);
  assert.ok(blueEdge.b > blueEdge.g && blueEdge.r < blueEdge.g, `蓝边要还是蓝 ${blueEdge.r} ${blueEdge.g} ${blueEdge.b}`);
  assert.ok(blueEdge.r - blueEdge.g > blue.r - blue.g + 0.015, '外缘带一点紫');
  const purple = hydrangeaRimColor('#b7a6d6', 0);
  assert.ok(purple.r > purple.g + 0.08, `淡紫要更红 ${purple.r} ${purple.g} ${purple.b}`);
  assert.ok(blue.r + 0.15 < purple.r, '蓝和淡紫要分开');
  assert.ok(blue.b - blue.r > purple.b - purple.r, '蓝比淡紫更偏蓝');
  const pink = hydrangeaRimColor('#d97fa6', 0);
  assert.ok(pink.r > 0.75 && pink.g < 0.22 && pink.b > 0.12 && pink.b < pink.r - 0.25, `粉要是玫红 ${pink.r} ${pink.g} ${pink.b}`);
});

test('换色只改花瓣，茎和五色预设都生效', () => {
  const g = buildPlant('hydrangea', 24, 2, COLORS[0]);
  const stem = g.userData.stemMat.color.getHex();
  const before = g.userData.accent[0].color.getHexString();
  setPlantColor(g, '#d97fa6');
  assert.equal(g.userData.accent[0].color.getHexString(), 'd97fa6');
  assert.notEqual(before, 'd97fa6');
  assert.equal(g.userData.accent[0].emissive.getHexString(), 'd97fa6');
  assert.equal(g.userData.stemMat.color.getHex(), stem);
  for (const hex of COLORS) {
    setPlantColor(g, hex);
    assert.equal(g.userData.accent[0].color.getHexString(), hex.slice(1));
  }
});

test('花头缩放放大实例，茎顶点不动；同一种子稳定', () => {
  const g = buildPlant('hydrangea', 24, 4, COLORS[2]);
  const florets = floretMeshes(g)[0];
  const stem = g.userData.stemMat;
  let stemPos = null;
  g.traverse((o) => {
    if (!stemPos && o.isMesh && !o.isInstancedMesh && o.material === stem) stemPos = o.geometry.attributes.position.array.slice();
  });
  const head = g.userData.head.clone();
  const before = instancePoints(florets)[0];
  const dist0 = before.distanceTo(head);
  const hr = g.userData.headR;
  setHeadScale(g, 1.6);
  assert.ok(g.userData.headR > hr * 1.45);
  const after = instancePoints(florets)[0];
  assert.ok(after.distanceTo(g.userData.head) > dist0 * 1.4);
  g.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.material === stem) {
      const arr = o.geometry.attributes.position.array;
      for (let i = 0; i < stemPos.length; i++) assert.equal(arr[i], stemPos[i]);
    }
  });

  const a = instancePoints(named(buildPlant('hydrangea', 24, 4, COLORS[2]), 'hydrangea-florets'));
  const b = instancePoints(named(buildPlant('hydrangea', 24, 4, COLORS[2]), 'hydrangea-florets'));
  const c = instancePoints(named(buildPlant('hydrangea', 24, 9, COLORS[2]), 'hydrangea-florets'));
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) assert.ok(a[i].distanceTo(b[i]) < 1e-4);
  assert.ok(a[0].distanceTo(c[0]) > 0.05);
});

test('画质分档：低 < 中 < 高，低档花梗不投阴影', () => {
  const build = (q) => buildHydrangeaPlant('hydrangea', 24, 1, COLORS[0], modelDetail(q));
  const hi = build(1);
  const mid = build(0.85);
  const low = build(0.6);
  const th = renderedTris(hi);
  const tm = renderedTris(mid);
  const tl = renderedTris(low);
  assert.ok(tl < tm && tm < th, `${tl} < ${tm} < ${th}`);
  console.log(`hydrangea triangles high ${th} mid ${tm} low ${tl}`);
  assert.equal(hi.userData.stats.leaves, 2);
  assert.equal(mid.userData.stats.leaves, 2);
  assert.equal(low.userData.stats.leaves, 2);
  assert.ok(mid.userData.stats.florets >= 100 && mid.userData.stats.florets <= 150, `中档小花 ${mid.userData.stats.florets}`);
  assert.ok(low.userData.stats.florets < mid.userData.stats.florets && mid.userData.stats.florets < hi.userData.stats.florets);
  assert.equal(named(low, 'hydrangea-pedicels').castShadow, false);
  assert.equal(named(hi, 'hydrangea-pedicels').castShadow, true);
  assert.equal(buildHydrangeaPlant('hydrangea', 24, 1, COLORS[0]).userData.detailTier, 'high');
  assert.equal(renderedTris(buildHydrangeaPlant('hydrangea', 24, 1, COLORS[0])), th);
});

test('茎可弯曲：实例矩阵能跟着物理变形', () => {
  const g = buildPlant('hydrangea', 30, 6, COLORS[4]);
  const def = prepareDeform(g);
  assert.ok(def.inst.length >= 2);
  const spine = new Spine(30, 0.2, 0.25, def.ymax);
  const out = applyDeform(def, spine, 0.6);
  assert.ok(Number.isFinite(out.tip) && out.tip > 8, String(out.tip));
});

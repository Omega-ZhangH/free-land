// 真 3D 垂吊绿千穗谷（src/models3d/amaranthus.js）：注册、三档面数、换色、花头缩放、形态计数。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class {
  postMessage() {}
};
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { PHYS } from '../../src/physics.js';
import { AMARANTHUS } from '../../src/models3d/amaranthus.js';

const ID = 'amaranthus';
const COLORS = AMARANTHUS.amaranthus.colors;

function triangles(group) {
  let n = 0;
  group.traverse((o) => {
    if (o.isMesh) n += o.geometry.index.count / 3;
  });
  return n;
}

function maxY(group) {
  let y = -Infinity;
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    y = Math.max(y, o.geometry.boundingBox.max.y);
  });
  return y;
}

function withQuality(q, fn) {
  setPlantQuality(q);
  try {
    return fn();
  } finally {
    setPlantQuality(1);
  }
}

test('千穗谷注册为精细模型（新 id，带物理参数）', () => {
  assert.equal(PLANTS[ID], AMARANTHUS[ID]);
  assert.equal(PLANTS[ID].tag, '精细建模');
  assert.equal(PLANTS[ID].cat, 'main');
  assert.ok(QUALITY_TYPES.has(ID));
  assert.ok(PHYS[ID] && PHYS[ID].est);
  const g = buildPlant(ID, 50, 3, COLORS[0]);
  assert.equal(g.userData.type, ID);
  assert.equal(g.userData.modelDetail.tier, 'high');
});

test('多个种子：顶点有限、网格挂在根上、1 主穗 + 3–4 侧穗、上千个串珠花簇、只留小叶', () => {
  for (const seed of [1, 2, 5, 9]) {
    const g = buildPlant(ID, 50, seed, COLORS[seed % COLORS.length]);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), `seed ${seed}`);
    });
    const s = g.userData.stats;
    assert.ok(s.tassels >= 4 && s.tassels <= 5, `tassels ${s.tassels}`);
    assert.ok(s.clusters >= 1000, `clusters ${s.clusters}`);
    assert.ok(s.leaves <= 2, `leaves ${s.leaves}`);
    assert.ok(g.userData.flattened);
  }
});

test('穗是垂下的：花穗最低点比茎顶低 30 cm 以上（从瓶口垂到瓶外）', () => {
  const L = 50;
  const g = buildPlant(ID, L, 3, COLORS[0]);
  const tassel = g.children.find((m) => m.material === g.userData.accent[0]);
  const box = new THREE.Box3().setFromBufferAttribute(tassel.geometry.attributes.position);
  assert.ok(box.max.y - box.min.y >= 30, `垂穗高差 ${(box.max.y - box.min.y).toFixed(1)}`);
  assert.ok(box.min.y < L - 30 && box.min.y > -20, `最低点 ${box.min.y.toFixed(1)}`);
});

test('三档三角形在预算内且逐档递减（defLen 50）', () => {
  const counts = [1, 0.85, 0.6].map((q) => withQuality(q, () => triangles(buildPlant(ID, 50, 3, COLORS[0]))));
  const [high, medium, low] = counts;
  assert.ok(high <= 35000, `high ${high}`);
  assert.ok(medium <= 30000, `medium ${medium}`);
  assert.ok(low <= 22000, `low ${low}`);
  assert.ok(high > medium && medium > low, counts.join(' / '));
  withQuality(0.6, () => {
    const g = buildPlant(ID, 50, 3, COLORS[0]);
    assert.ok(g.userData.stats.clusters < 900);
    assert.equal(g.userData.modelDetail.castShadowSmall, false);
  });
});

test('三种颜色都能切换：只改花瓣材质，茎不变；颜色不发黑', () => {
  const g = buildPlant(ID, 50, 3, COLORS[0]);
  const stemHex = g.userData.stemMat.color.getHex();
  for (const c of COLORS) {
    setPlantColor(g, c);
    const m = g.userData.accent[0];
    assert.equal('#' + m.color.getHexString(), c);
    assert.ok(m.emissiveIntensity < 0.1);
    const hsl = m.color.getHSL({}, THREE.SRGBColorSpace);
    assert.ok(hsl.l > 0.35, `${c} 亮度 ${hsl.l}`);
    assert.equal(g.userData.stemMat.color.getHex(), stemHex);
  }
  assert.equal(g.userData.accent.length, 1);
});

test('花头缩放放大 headR；高度跟随枝长', () => {
  const g1 = buildPlant(ID, 50, 3, COLORS[0], 1);
  const g2 = buildPlant(ID, 50, 3, COLORS[0], 1.5);
  assert.ok(g2.userData.headR > g1.userData.headR * 1.3);
  for (const L of [30, 50, 60]) {
    const y = maxY(buildPlant(ID, L, 3, COLORS[0]));
    assert.ok(y >= L - 2 && y <= L + 6, `L ${L} maxY ${y}`);
  }
});

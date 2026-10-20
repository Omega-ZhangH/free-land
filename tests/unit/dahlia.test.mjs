// 真 3D 绒球大丽花（src/models3d/dahlia.js）：注册、三档面数、换色、花头缩放、形态计数。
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
import { DAHLIA } from '../../src/models3d/dahlia.js';

const ID = 'dahlia';
const COLORS = DAHLIA.dahlia.colors;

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

test('大丽花注册为精细模型（新 id，带物理参数）', () => {
  assert.equal(PLANTS[ID], DAHLIA[ID]);
  assert.equal(PLANTS[ID].tag, '精细建模');
  assert.equal(PLANTS[ID].cat, 'main');
  assert.ok(QUALITY_TYPES.has(ID));
  assert.ok(PHYS[ID] && PHYS[ID].est);
  const g = buildPlant(ID, 45, 3, COLORS[0]);
  assert.equal(g.userData.type, ID);
  assert.equal(g.userData.modelDetail.tier, 'high');
});

test('多个种子：顶点有限、网格挂在根上、单花头、上百枚舌状花瓣、羽状复叶', () => {
  for (const seed of [1, 2, 5, 9]) {
    const g = buildPlant(ID, 45, seed, COLORS[seed % COLORS.length]);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), `seed ${seed}`);
    });
    const s = g.userData.stats;
    assert.equal(s.heads, 1);
    assert.ok(s.petals >= 140, `petals ${s.petals}`);
    assert.ok(s.leaves >= 4, `leaves ${s.leaves}`);
    assert.equal(s.leaflets, s.leaves * 5, '每片复叶 5 小叶');
    assert.equal(s.buds, 1);
    assert.ok(g.userData.flattened);
  }
});

test('三档 × seed 3/7/11：花头宽 9.6–10 cm、接近整球（厚宽比 0.95–1.05）', () => {
  for (const q of [1, 0.85, 0.6]) for (const seed of [3, 7, 11]) {
    const g = withQuality(q, () => buildPlant(ID, 45, seed, COLORS[0]));
    const petal = g.children.find((m) => m.material === g.userData.accent[0]);
    const box = new THREE.Box3().setFromBufferAttribute(petal.geometry.attributes.position);
    const size = box.getSize(new THREE.Vector3());
    assert.ok(size.x >= 9.6 && size.x <= 10, `q ${q} seed ${seed} 宽度 ${size.x.toFixed(2)}`); // 只卡宽度，不卡高度
    const ratio = size.z / size.x; // 厚 / 宽
    assert.ok(ratio >= 0.95 && ratio <= 1.05, `q ${q} seed ${seed} 厚宽比 ${ratio.toFixed(3)}`);
  }
});

test('三档三角形在预算内且逐档递减（defLen 45）', () => {
  const counts = [1, 0.85, 0.6].map((q) => withQuality(q, () => triangles(buildPlant(ID, 45, 3, COLORS[0]))));
  const [high, medium, low] = counts;
  assert.ok(high <= 40000, `high ${high}`);
  assert.ok(medium <= 30000, `medium ${medium}`);
  assert.ok(low < 14000, `low ${low}`);
  assert.ok(high > medium && medium > low, counts.join(' / '));
  withQuality(0.6, () => {
    const g = buildPlant(ID, 45, 3, COLORS[0]);
    assert.equal(g.userData.stats.buds, 0);
    assert.equal(g.userData.modelDetail.castShadowSmall, false);
  });
});

test('四种颜色都能切换：只改花瓣材质，茎不变；颜色不发黑', () => {
  const g = buildPlant(ID, 45, 3, COLORS[0]);
  const stemHex = g.userData.stemMat.color.getHex();
  for (const c of COLORS) {
    setPlantColor(g, c);
    const m = g.userData.accent[0];
    assert.equal('#' + m.color.getHexString(), c);
    assert.ok(m.emissiveIntensity < 0.1);
    const hsl = m.color.getHSL({});
    assert.ok(hsl.l > 0.45, `${c} 亮度 ${hsl.l}`);
    assert.equal(g.userData.stemMat.color.getHex(), stemHex);
  }
  assert.equal(g.userData.accent.length, 1);
});

test('花头缩放放大 headR；高度跟随枝长', () => {
  const g1 = buildPlant(ID, 45, 3, COLORS[0], 1);
  const g2 = buildPlant(ID, 45, 3, COLORS[0], 1.5);
  assert.ok(g2.userData.headR > g1.userData.headR * 1.3);
  for (const L of [30, 45, 60]) {
    const y = maxY(buildPlant(ID, L, 3, COLORS[0]));
    assert.ok(y >= L - 2 && y <= L + 6, `L ${L} maxY ${y}`);
  }
});

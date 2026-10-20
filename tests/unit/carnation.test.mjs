// 真 3D 康乃馨（src/models3d/carnation.js）：注册、三档面数、换色、花头缩放、形态计数。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class {
  postMessage() {}
};
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { FLOWERS } from '../../src/flowers-next.js';
import { CARNATION } from '../../src/models3d/carnation.js';

const COLORS = FLOWERS.carnation.colors;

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

test('康乃馨卡片沿用原 id、颜色和枝长，改用精细模型', () => {
  assert.equal(PLANTS.carnation, CARNATION.carnation);
  assert.equal(PLANTS.carnation.tag, '精细建模');
  assert.deepEqual(PLANTS.carnation.colors, FLOWERS.carnation.colors);
  assert.deepEqual(PLANTS.carnation.colorNames, FLOWERS.carnation.colorNames);
  assert.equal(PLANTS.carnation.defLen, FLOWERS.carnation.defLen);
  assert.equal(PLANTS.carnation.cat, FLOWERS.carnation.cat);
  assert.ok(QUALITY_TYPES.has('carnation'));
  const g = buildPlant('carnation', 40, 3, COLORS[0]);
  assert.equal(g.userData.type, 'carnation');
  assert.equal(g.userData.modelDetail.tier, 'high');
});

test('多个种子都能构建：顶点有限、网格都挂在根上、单头 + 花瓣数 + 节与对生叶', () => {
  for (const seed of [1, 2, 3, 7, 11]) {
    const g = buildPlant('carnation', 40, seed, COLORS[seed % COLORS.length]);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), `seed ${seed}`);
    });
    const s = g.userData.stats;
    assert.equal(s.heads, 1);
    assert.ok(s.petals >= 40, `petals ${s.petals}`);
    assert.ok(s.nodes >= 4, `nodes ${s.nodes}`);
    assert.equal(s.leaves % 2, 0, '叶成对');
    assert.equal(s.buds, 1);
    assert.ok(g.userData.flattened);
    assert.ok(Number.isFinite(g.userData.headR));
  }
});

test('三档三角形在预算内且逐档递减（defLen 40）', () => {
  const counts = [1, 0.85, 0.6].map((q) => withQuality(q, () => triangles(buildPlant('carnation', 40, 3, COLORS[0]))));
  const [high, medium, low] = counts;
  assert.ok(high >= 15000 && high <= 35000, `high ${high}`);
  assert.ok(medium <= 30000, `medium ${medium}`);
  assert.ok(low <= 22000, `low ${low}`);
  assert.ok(high > medium && medium > low, counts.join(' / '));
  // 低档：不带花苞、小件不投影
  withQuality(0.6, () => {
    const g = buildPlant('carnation', 40, 3, COLORS[0]);
    assert.equal(g.userData.stats.buds, 0);
    assert.equal(g.userData.modelDetail.castShadowSmall, false);
  });
});

test('六种颜色都能切换：只改花瓣材质，茎不变；颜色不发黑', () => {
  const g = buildPlant('carnation', 40, 3, COLORS[0]);
  const stemHex = g.userData.stemMat.color.getHex();
  for (const c of COLORS) {
    setPlantColor(g, c);
    const m = g.userData.accent[0];
    assert.equal('#' + m.color.getHexString(), c);
    assert.equal('#' + m.emissive.getHexString(), c);
    assert.ok(m.emissiveIntensity < 0.1);
    assert.equal(g.userData.stemMat.color.getHex(), stemHex);
  }
  assert.equal(g.userData.accent.length, 1);
});

test('花头缩放放大 headR，茎长不变；高度跟随枝长', () => {
  const g1 = buildPlant('carnation', 40, 3, COLORS[0], 1);
  const g2 = buildPlant('carnation', 40, 3, COLORS[0], 1.6);
  assert.ok(g2.userData.headR > g1.userData.headR * 1.4);
  for (const L of [30, 40, 60]) {
    const y = maxY(buildPlant('carnation', L, 3, COLORS[0]));
    assert.ok(y >= L - 2 && y <= L + 6, `L ${L} maxY ${y}`);
  }
});

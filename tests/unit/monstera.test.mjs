// 真 3D 龟背叶切叶（src/models3d/monstera.js）：注册、三档叶龄、三档面数、换色、长度跟随、形态计数。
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
import { MONSTERA } from '../../src/models3d/monstera.js';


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

const IDS = ['monstera_l', 'monstera_m', 'monstera_s'];
const COLORS = MONSTERA.monstera_l.colors;

test('三档龟背叶注册为精细叶材（新 id，带物理参数）', () => {
  for (const id of IDS) {
    assert.equal(PLANTS[id], MONSTERA[id]);
    assert.equal(PLANTS[id].tag, '精细建模');
    assert.equal(PLANTS[id].cat, 'foliage');
    assert.ok(QUALITY_TYPES.has(id));
    assert.ok(PHYS[id] && PHYS[id].est);
    const g = buildPlant(id, PLANTS[id].defLen, 3, COLORS[0]);
    assert.equal(g.userData.type, id);
    assert.equal(g.userData.modelDetail.tier, 'high');
    assert.ok(g.userData.flattened);
  }
});

test('多个种子：顶点有限、网格挂在根上、叶缘无破洞（边界边成闭环）', () => {
  for (const id of IDS) {
    for (const seed of [1, 2, 5, 9]) {
      const g = buildPlant(id, PLANTS[id].defLen, seed, COLORS[seed % 3]);
      g.traverse((o) => {
        if (!o.isMesh) return;
        assert.equal(o.parent, g);
        for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), `${id} seed ${seed}`);
      });
      assert.ok(g.userData.stats.boundaryEdges > 100);
    }
  }
});

test('叶龄：大叶深裂多、两排孔；中叶一排孔；小叶裂少无孔', () => {
  const s = Object.fromEntries(IDS.map((id) => [id, buildPlant(id, PLANTS[id].defLen, 3, COLORS[0]).userData.stats]));
  assert.ok(s.monstera_l.splits >= 10, `大 splits ${s.monstera_l.splits}`);
  assert.ok(s.monstera_l.holes >= 14, `大 holes ${s.monstera_l.holes}`);
  assert.ok(s.monstera_m.splits >= 6 && s.monstera_m.holes >= 2 && s.monstera_m.holes < s.monstera_l.holes);
  assert.ok(s.monstera_s.splits <= 4 && s.monstera_s.holes <= 1);
  assert.ok(s.monstera_l.bladeWidth >= 30 && s.monstera_l.bladeWidth <= 50);
  assert.ok(s.monstera_s.bladeWidth >= 12 && s.monstera_s.bladeWidth < s.monstera_m.bladeWidth);
});

test('叶身宽度符合 20–50 cm（大叶）且叶身朝前倾', () => {
  const g = buildPlant('monstera_l', 80, 3, COLORS[0]);
  const blade = g.children.find((m) => m.material === g.userData.accent[0]);
  const box = new THREE.Box3().setFromBufferAttribute(blade.geometry.attributes.position);
  const size = box.getSize(new THREE.Vector3());
  assert.ok(size.x >= 28 && size.x <= 50, `宽 ${size.x.toFixed(1)}`);
  assert.ok(size.z > 5, `前倾深度 ${size.z.toFixed(1)}`);
});

test('三档三角形在预算内且逐档递减', () => {
  for (const id of IDS) {
    const [high, medium, low] = [1, 0.85, 0.6].map((q) => withQuality(q, () => triangles(buildPlant(id, PLANTS[id].defLen, 3, COLORS[0]))));
    assert.ok(high <= 35000, `${id} high ${high}`);
    assert.ok(medium <= 18000, `${id} medium ${medium}`);
    assert.ok(low <= 8000, `${id} low ${low}`);
    assert.ok(high > medium && medium > low, `${id} ${high}/${medium}/${low}`);
  }
});

test('三种颜色都能切换：正面材质跟着变，叶柄不变', () => {
  const g = buildPlant('monstera_l', 80, 3, COLORS[0]);
  const stemHex = g.userData.stemMat.color.getHex();
  for (const c of COLORS) {
    setPlantColor(g, c);
    assert.equal('#' + g.userData.accent[0].color.getHexString(), c);
    assert.equal(g.userData.stemMat.color.getHex(), stemHex);
  }
});

test('总高跟随枝长（可调长度）', () => {
  for (const id of IDS) {
    for (const L of [50, 80, 110]) {
      const y = maxY(buildPlant(id, L, 3, COLORS[0]));
      assert.ok(y >= L - 8 && y <= L + 8, `${id} L ${L} maxY ${y.toFixed(1)}`);
    }
  }
});

// 真 3D 瑞云殿（src/models3d/ruiyundian.js）：注册、三档面数、换色、花头缩放、花瓣数。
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
import { RUIYUNDIAN } from '../../src/models3d/ruiyundian.js';

const IDS = ['ruiyundian_white', 'ruiyundian_pink'];
const BUDGET = { 1: 35000, 0.85: 30000, 0.6: 22000 };

function triangles(group) {
  let n = 0;
  group.traverse((o) => {
    if (o.isMesh) n += o.geometry.index.count / 3;
  });
  return n;
}

test('白 / 粉两个 id 都注册为精细模型', () => {
  for (const id of IDS) {
    assert.equal(PLANTS[id], RUIYUNDIAN[id]);
    assert.equal(PLANTS[id].tag, '精细建模');
    assert.equal(PLANTS[id].cat, 'main');
    assert.ok(QUALITY_TYPES.has(id));
    const g = buildPlant(id, 50, 3, PLANTS[id].colors[0]);
    assert.equal(g.userData.type, id);
    assert.equal(g.userData.modelDetail.tier, 'high');
  }
  assert.ok(PLANTS.chrysanthemum, '小菊不受影响');
});

test('多个种子：顶点有限、单头、花瓣数百枚、互生叶', () => {
  for (const id of IDS) {
    for (const seed of [1, 2, 5, 9]) {
      const g = buildPlant(id, 50, seed, PLANTS[id].colors[0]);
      g.traverse((o) => {
        if (!o.isMesh) return;
        assert.equal(o.parent, g);
        for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
      });
      assert.equal(g.userData.stats.heads, 1);
      assert.ok(g.userData.stats.petals >= 250, `petals ${g.userData.stats.petals}`);
      assert.ok(g.userData.stats.leaves >= 4);
    }
  }
});

test('花径约 15–20 cm', () => {
  const g = buildPlant('ruiyundian_white', 50, 3, '#f7f5ee');
  const petal = g.children.find((m) => m.material === g.userData.accent[0]);
  const box = new THREE.Box3().setFromBufferAttribute(petal.geometry.attributes.position);
  const size = box.getSize(new THREE.Vector3());
  const d = Math.max(size.x, size.z);
  assert.ok(d >= 15 && d <= 26, `花径 ${d.toFixed(1)}`); // 含下垂长瓣的外包围
});

test('三档三角形在预算内且逐档递减', () => {
  for (const id of IDS) {
    const n = {};
    for (const q of [1, 0.85, 0.6]) {
      setPlantQuality(q);
      try {
        n[q] = triangles(buildPlant(id, 50, 3, PLANTS[id].colors[0]));
      } finally {
        setPlantQuality(1);
      }
      assert.ok(n[q] <= BUDGET[q], `${id} q=${q}: ${n[q]}`);
    }
    assert.ok(n[1] > n[0.85] && n[0.85] > n[0.6]);
  }
});

test('换色只改花瓣，花心 / 叶不变', () => {
  for (const id of IDS) {
    const g = buildPlant(id, 50, 3, PLANTS[id].colors[0]);
    const others = g.children.filter((m) => !g.userData.accent.includes(m.material)).map((m) => m.material.color.getHex());
    for (const c of PLANTS[id].colors) {
      setPlantColor(g, c);
      assert.equal(g.userData.accent[0].color.getHexString(), new THREE.Color(c).getHexString());
    }
    assert.deepEqual(g.children.filter((m) => !g.userData.accent.includes(m.material)).map((m) => m.material.color.getHex()), others);
  }
});

test('花头缩放可用', () => {
  const g = buildPlant('ruiyundian_pink', 50, 3, '#eab3d8', 1.3);
  assert.ok(Math.abs(g.userData.headScale - 1.3) < 1e-6);
});

test('枝长变化时花头高度随之变化（含短枝 < 30 cm，修复高度调不动）', () => {
  for (const id of IDS) {
    const ys = [12, 18, 21, 22, 26, 30, 40].map((L) => {
      const g = buildPlant(id, L, 7, RUIYUNDIAN[id].colors[0]);
      return new THREE.Box3().setFromObject(g).max.y;
    });
    for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] > 0.5, `${id} ${ys.join(',')}`);
  }
});

// 真 3D 新中式花材（src/models3d/xinzhongshi.js）：苋穗、龙胆——注册、形态计数、三档面数、换色、高度；重瓣百合白绿色。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { PHYS } from '../../src/physics.js';
import { XINZHONGSHI } from '../../src/models3d/xinzhongshi.js';

const IDS = ['amaranthus_green', 'gentian'];
const tris = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const maxY = (g) => { let y = -Infinity; g.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); y = Math.max(y, o.geometry.boundingBox.max.y); } }); return y; };
const withQ = (q, fn) => { setPlantQuality(q); try { return fn(); } finally { setPlantQuality(1); } };

test('注册：精细模型、带物理参数', () => {
  assert.deepEqual(Object.keys(XINZHONGSHI), IDS);
  for (const id of IDS) {
    assert.equal(PLANTS[id], XINZHONGSHI[id]);
    assert.equal(PLANTS[id].tag, '精细建模');
    assert.ok(QUALITY_TYPES.has(id));
    assert.ok(PHYS[id]?.est);
    assert.equal(buildPlant(id, PLANTS[id].defLen, 3).userData.type, id);
  }
});

test('形态：顶点有限；苋穗 1 主穗 + ≥6 侧穗、主穗 ≥ 35 cm；龙胆 ≥ 12 朵、叶对生', () => {
  for (const seed of [1, 2, 5, 9]) {
    for (const id of IDS) {
      const g = buildPlant(id, PLANTS[id].defLen, seed);
      g.traverse((o) => { if (o.isMesh) for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), id); });
      const s = g.userData.stats;
      if (id === 'amaranthus_green') { assert.ok(s.tassels >= 7); assert.ok(s.mainLen >= 35); }
      else { assert.ok(s.flowers >= 12, `flowers ${s.flowers}`); assert.equal(s.leaves % 2, 0); }
    }
  }
});

test('三档面数递减且有上限；换色；高度≈枝长', () => {
  for (const id of IDS) {
    const t = [1, 0.85, 0.65].map((q) => withQ(q, () => tris(buildPlant(id, PLANTS[id].defLen, 3))));
    assert.ok(t[0] > t[1] && t[1] > t[2], `${id} ${t}`);
    assert.ok(t[0] < 60000, `${id} ${t[0]}`);
    const g = buildPlant(id, 60, 3, PLANTS[id].colors[0]);
    setPlantColor(g, PLANTS[id].colors[1]);
    assert.equal('#' + g.userData.accent[0].color.getHexString(), PLANTS[id].colors[1]);
    const y = maxY(g);
    assert.ok(y > 45 && y < 70, `${id} maxY ${y}`);
  }
});

test('重瓣白百合有「白绿」色（新中式参考图）', () => {
  const i = PLANTS.siberia_double.colorNames.indexOf('白绿');
  assert.ok(i > 0);
  const g = buildPlant('siberia_double', 100, 3, PLANTS.siberia_double.colors[i]);
  assert.ok(g.userData.accent.length > 0);
});

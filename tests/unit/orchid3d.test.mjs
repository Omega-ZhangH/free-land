// 真 3D 蝴蝶兰（src/models3d/orchid.js）：构建、三档三角形预算、换色、花头数 / 开放顺序、花头缩放
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { ORCHID, buildOrchidPlant } from '../../src/models3d/orchid.js';

const COLORS = ['#fcfcf9', '#f2b6cf', '#c55a9a', '#e9d36a'];
const triangles = (g) => {
  let n = 0;
  g.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; });
  return n;
};
const meshByRole = (g, role) => {
  let hit = null;
  g.traverse((o) => { if (!hit && o.isMesh && o.material?.userData?.role === role) hit = o; });
  return hit;
};

test('蝴蝶兰沿用原 id、颜色与默认枝长，标为精细建模，受画质档位影响', () => {
  assert.ok(ORCHID.orchid);
  assert.equal(PLANTS.orchid.name, '蝴蝶兰');
  assert.deepEqual(PLANTS.orchid.colors, COLORS);
  assert.equal(PLANTS.orchid.defLen, 42);
  assert.equal(PLANTS.orchid.tag, '精细建模');
  assert.ok(QUALITY_TYPES.has('orchid'));
});

test('构建不报错：网格挂在根上（物理弯曲可用），顶点有限', () => {
  for (const seed of [1, 2, 3, 7, 42]) {
    const g = buildPlant('orchid', 42, seed, COLORS[seed % 4]);
    assert.equal(g.userData.flattened, true);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    });
    assert.ok(meshByRole(g, 'petal') && meshByRole(g, 'lip') && meshByRole(g, 'stem') && meshByRole(g, 'bud'));
  }
});

test('花序：7–9 个花头，5–6 朵开花 + 1 朵半开 + 2–3 个顶端花苞，自下而上由大到小', () => {
  for (const seed of [1, 2, 3, 5, 8, 13]) {
    const raw = buildOrchidPlant('orchid', 42, seed, COLORS[0]);
    const { heads, stats } = raw.userData;
    assert.ok(heads.length >= 8 && heads.length <= 10, `heads ${heads.length}`);
    assert.equal(heads.length, stats.flowers + stats.half + stats.buds);
    assert.ok(stats.flowers >= 5 && stats.flowers <= 6 && stats.buds >= 2 && stats.buds <= 3);
    assert.deepEqual({ sepals: stats.sepals, petals: stats.petals }, { sepals: 3, petals: 2 });
    const kinds = heads.map((h) => h.userData.kind);
    assert.equal(kinds.at(-1), 'bud');
    assert.equal(kinds.indexOf('half'), stats.flowers);
    // 开花自下而上渐小，半开小于最上一朵开花；花苞越往顶端越小
    const sc = (k) => heads.filter((h) => h.userData.kind === k).map((h) => h.userData.baseScale);
    const opens = sc('open'), buds = sc('bud');
    for (let i = 1; i < opens.length; i++) assert.ok(opens[i] < opens[i - 1]);
    assert.ok(sc('half')[0] < opens.at(-1));
    for (let i = 1; i < buds.length; i++) assert.ok(buds[i] < buds[i - 1]);
    // v4：底部那朵明显大于最上面一朵开花（不再均匀）
    assert.ok(opens[0] > opens.at(-1) * 1.3, `opens ${opens}`);
    // 花全部在花梗拱段（高于全长的 35%）且朝 +Z 观赏面
    for (const h of heads) assert.ok(h.position.y > 42 * 0.35 && h.position.z > 0);
  }
});

test('开放花朵朝向有自然且可复现的差异', () => {
  for (const seed of [2, 11, 42]) {
    const a = buildOrchidPlant('orchid', 42, seed, COLORS[0]);
    const b = buildOrchidPlant('orchid', 42, seed, COLORS[0]);
    const open = a.userData.heads.filter((h) => h.userData.kind !== 'bud');
    const openB = b.userData.heads.filter((h) => h.userData.kind !== 'bud');
    const face = (h) => h.localToWorld(new THREE.Vector3(0, 0, 1)).sub(h.getWorldPosition(new THREE.Vector3())).normalize();
    const up = (h) => h.localToWorld(new THREE.Vector3(0, 1, 0)).sub(h.getWorldPosition(new THREE.Vector3())).normalize();
    const faces = open.map(face), ups = open.map(up);
    assert.ok(faces.every((v) => v.z > 0.7));
    assert.ok(ups.every((v) => v.y > 0.7));
    assert.ok(faces.some((v, i) => faces.slice(i + 1).some((w) => v.angleTo(w) > 15 * Math.PI / 180)));
    assert.ok(new Set(open.map((h) => h.userData.orient.yaw.toFixed(6))).size >= 3);
    assert.deepEqual(open.map((h) => h.quaternion.toArray()), openB.map((h) => h.quaternion.toArray()));
    const positions = (g) => g.userData.heads.map((h) => h.position.toArray());
    assert.deepEqual(positions(a), positions(b));
  }
});

test('三档画质三角形在预算内且逐档递减', () => {
  const counts = {};
  try {
    for (const [tier, q, cap] of [['high', 1, 35000], ['medium', 0.85, 30000], ['low', 0.6, 22000]]) {
      setPlantQuality(q);
      let max = 0;
      for (const seed of [1, 2, 3, 7]) {
        const g = buildPlant('orchid', 42, seed, COLORS[0]);
        assert.equal(g.userData.modelDetail.tier, tier);
        max = Math.max(max, triangles(g));
      }
      counts[tier] = max;
      assert.ok(max <= cap && max >= 8000, `${tier} ${max}`);
    }
  } finally {
    setPlantQuality(1);
  }
  assert.ok(counts.high > counts.medium && counts.medium > counts.low, JSON.stringify(counts));
});

test('4 个颜色都能切：花瓣 / 花苞随色，唇瓣与茎不变', () => {
  const g = buildPlant('orchid', 42, 3, COLORS[0]);
  const lip = meshByRole(g, 'lip').material.color.getHex();
  const stem = g.userData.stemMat.color.getHex();
  for (const c of COLORS) {
    setPlantColor(g, c);
    assert.equal('#' + meshByRole(g, 'petal').material.color.getHexString(), c);
    assert.equal('#' + meshByRole(g, 'bud').material.color.getHexString(), c);
    assert.equal(meshByRole(g, 'lip').material.color.getHex(), lip);
    assert.equal(g.userData.stemMat.color.getHex(), stem);
  }
});

test('花头缩放：放大后花更大、花梗不变', () => {
  const a = buildPlant('orchid', 42, 3, COLORS[1], 1);
  const b = buildPlant('orchid', 42, 3, COLORS[1], 1.5);
  const size = (g, role) => {
    const m = meshByRole(g, role);
    m.geometry.computeBoundingBox();
    return m.geometry.boundingBox.getSize(m.position.clone()).length();
  };
  assert.ok(b.userData.headScale > 1.2);
  assert.ok(size(b, 'lip') > size(a, 'lip') * 1.05);
  assert.deepEqual([...meshByRole(b, 'stem').geometry.attributes.position.array.slice(0, 30)],
    [...meshByRole(a, 'stem').geometry.attributes.position.array.slice(0, 30)]);
});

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

test('多个种子：顶点有限、网格挂在根上、1 主穗 + 3–4 侧穗、数百个粗大团块花簇、只留小叶', () => {
  for (const seed of [1, 2, 5, 9]) {
    const g = buildPlant(ID, 50, seed, COLORS[seed % COLORS.length]);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), `seed ${seed}`);
    });
    const s = g.userData.stats;
    assert.ok(s.tassels >= 4 && s.tassels <= 5, `tassels ${s.tassels}`);
    assert.ok(s.clusters >= 300, `clusters ${s.clusters}`);
    assert.ok(s.leaves <= 2, `leaves ${s.leaves}`);
    assert.ok(g.userData.flattened);
  }
});

test('穗是垂下的：粗短垂穗，最低点在瓶口（原点）以下 12 cm 以上，最高点不高出茎顶太多', () => {
  const g = buildPlant(ID, 8, 3, COLORS[0]);
  const tassel = g.children.find((m) => m.material === g.userData.accent[0]);
  const box = new THREE.Box3().setFromBufferAttribute(tassel.geometry.attributes.position);
  assert.ok(box.max.y - box.min.y >= 18, `垂穗高差 ${(box.max.y - box.min.y).toFixed(1)}`);
  assert.ok(box.min.y < -12 && box.min.y > -24, `最低点 ${box.min.y.toFixed(1)}`);
});

test('一簇穗挂在同一侧：所有穗顶点的方位都在主方向 ±100° 内（不是章鱼式四面散开）', () => {
  for (const seed of [1, 2, 3, 5, 9]) {
    const g = buildPlant(ID, 8, seed, COLORS[0]);
    const pos = g.children.find((m) => m.material === g.userData.accent[0]).geometry.attributes.position;
    let sx = 0, sz = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0) { sx += pos.getX(i); sz += pos.getZ(i); }
    const a0 = Math.atan2(sz, sx);
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > -2) continue;
      let d = Math.atan2(pos.getZ(i), pos.getX(i)) - a0;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      assert.ok(Math.abs(d) < (100 * Math.PI) / 180, `seed ${seed} 方位差 ${((d * 180) / Math.PI).toFixed(0)}°`);
    }
  }
});

test('窄口陶瓶逐顶点检查：穗不进瓶身（原点 = 瓶口，倾斜 0° / 3° / 8°，四个方位）', () => {
  const P = [[0, 0], [3.6, 0], [4.0, 0.4], [5.6, 3], [6.5, 7.5], [6.2, 12], [4.4, 16.5], [3.0, 19.2], [3.1, 21.2], [3.6, 22]];
  const H = 22;
  const R = (y) => {
    for (let i = 1; i < P.length; i++) if (y <= P[i][1]) { const [a, b] = P[i - 1], [c, d] = P[i]; return a + ((c - a) * (y - b)) / (d - b || 1); }
    return -1;
  };
  for (const len of [4, 8, 16]) for (const seed of [1, 3, 9]) {
    const g = buildPlant(ID, len, seed, COLORS[0]);
    const pos = g.children.find((m) => m.material === g.userData.accent[0]).geometry.attributes.position;
    for (const tilt of [0, 3, 8]) for (const az of [0, 90, 180, 270]) {
      const T = (tilt * Math.PI) / 180, A = (az * Math.PI) / 180, ux = Math.cos(A), uz = Math.sin(A);
      for (let i = 0; i < pos.count; i++) {
        let X = pos.getX(i), Y = pos.getY(i), Z = pos.getZ(i);
        const h = X * ux + Z * uz, h2 = h * Math.cos(T) + Y * Math.sin(T), Y2 = -h * Math.sin(T) + Y * Math.cos(T);
        X += (h2 - h) * ux; Z += (h2 - h) * uz;
        const y = Y2 + H, r = Math.hypot(X, Z);
        if (y < 0 || y > H) continue;
        if (y > H - 0.6 && r < 2.5) continue; // 瓶口开口内
        assert.ok(r >= R(y), `len ${len} seed ${seed} tilt ${tilt} az ${az}: y ${y.toFixed(1)} r ${r.toFixed(2)} < ${R(y).toFixed(2)}`);
      }
    }
  }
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
    // v5：绒粒变细变密，低档颗粒数也多了；仍明显少于高档
    assert.ok(g.userData.stats.clusters < 2000, `low clusters ${g.userData.stats.clusters}`);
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

// K1 蝴蝶兰精细建模：能构建、标成精细建模、面数在预算内、换色生效、花从苞到盛开变大。
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor } from '../../src/plants.js';
import { buildOrchidPlant } from '../../src/models3d/orchid.js';
import { modelDetail, TRIANGLE_BUDGET } from '../../src/model-detail.js';
import { adaptLegacyPlant, setHeadScale } from '../../src/flowers-next.js';

const tris = (g) => {
  let n = 0;
  g.traverse((o) => { if (o.isMesh && o.geometry?.index) n += o.geometry.index.count / 3; });
  return n;
};

test('蝴蝶兰沿用原 id，标记为精细建模，四种颜色还在', () => {
  const p = PLANTS.orchid;
  assert.equal(p.name, '蝴蝶兰');
  assert.equal(p.en, 'Phalaenopsis');
  assert.equal(p.tag, '精细建模');
  assert.equal(p.cat, 'main');
  assert.equal(p.defLen, 42);
  assert.deepEqual(p.colors, ['#f7f4f0', '#f2b6cf', '#c55a9a', '#e9d36a']);
  assert.equal(p.colors.length, p.colorNames.length);
});

test('能 build，三角形在预算内，高中低画质递减', () => {
  const g = buildPlant('orchid', 42, 3, '#f7f4f0');
  const n = tris(g);
  assert.ok(n > 8000 && n < TRIANGLE_BUDGET && n < 70000, String(n));
  assert.equal(g.userData.detailTier, 'high');
  assert.equal(g.userData.modelDetail.tier, 'high');
  assert.equal(g.userData.type, 'orchid');
  const hi = tris(buildOrchidPlant('orchid', 42, 3, '#f7f4f0', modelDetail(1)));
  const mid = tris(buildOrchidPlant('orchid', 42, 3, '#f7f4f0', modelDetail(0.85)));
  const low = tris(buildOrchidPlant('orchid', 42, 3, '#f7f4f0', modelDetail(0.6)));
  const none = tris(buildOrchidPlant('orchid', 42, 3, '#f7f4f0'));
  assert.equal(none, hi);
  assert.ok(low < mid && mid < hi, `${low} < ${mid} < ${hi}`);
  const lowG = buildOrchidPlant('orchid', 42, 3, '#f7f4f0', modelDetail(0.6));
  let off = 0;
  lowG.traverse((o) => { if (o.isMesh && o.castShadow === false) off++; });
  assert.ok(off > 0, '低档苞片不投阴影');
  assert.ok(Math.abs(g.userData.stats.arc - 42) < 8, 'arc ' + g.userData.stats.arc);
});

test('尖端花苞到下方盛开逐渐变大，唇瓣顶点色和花瓣不同', () => {
  const g = buildPlant('orchid', 42, 3, '#f7f4f0');
  assert.ok(g.userData.stats.open >= 4);
  assert.ok(g.userData.stats.buds >= 2);
  const rs = g.userData.headPoints.map((h) => h.r);
  assert.equal(rs.length, g.userData.stats.open + g.userData.stats.buds);
  for (let i = 1; i < rs.length; i++) assert.ok(rs[i] < rs[i - 1], rs.join(','));
  const acc = g.userData.accent[0];
  let petal = 0;
  let lip = 0;
  g.traverse((o) => {
    if (!o.isMesh || o.material !== acc) return;
    const c = o.geometry.attributes.color;
    for (let i = 0; i < c.count; i += 4) {
      const r = c.getX(i);
      const gg = c.getY(i);
      const b = c.getZ(i);
      if (gg > 0.85 && r > 0.85) petal++;
      if (gg < 0.4 && r > 0.2 && r < 0.95 && b > 0.1) lip++;
    }
  });
  assert.ok(petal > 80, 'petal ' + petal);
  assert.ok(lip > 80, 'lip ' + lip);
});

test('换色改花瓣、茎色不动；花头放大不拉动茎', () => {
  const g = buildPlant('orchid', 42, 1, '#f7f4f0');
  const stemHex = g.userData.stemMat.color.getHex();
  setPlantColor(g, '#e9d36a');
  assert.equal(g.userData.accent[0].color.getHexString(), 'e9d36a');
  assert.equal(g.userData.accent[0].emissive.getHexString(), 'e9d36a');
  assert.equal(g.userData.stemMat.color.getHex(), stemHex);
  adaptLegacyPlant(g);
  assert.ok(g.userData.legacyClusters >= 3, 'clusters ' + g.userData.legacyClusters);
  let stem = null;
  g.traverse((o) => { if (!stem && o.isMesh && o.material === g.userData.stemMat) stem = o; });
  const orig = stem.geometry.attributes.position.array.slice();
  const h0 = g.userData.height;
  setHeadScale(g, 1.6);
  const after = stem.geometry.attributes.position.array;
  for (let i = 0; i < orig.length; i++) assert.equal(after[i], orig[i]);
  assert.equal(g.userData.headScale, 1.6);
  assert.ok(g.userData.height > h0);
});

test('原来的四种颜色都能建', () => {
  for (const c of PLANTS.orchid.colors) {
    const g = buildPlant('orchid', 42, 5, c);
    assert.equal(g.userData.accent[0].color.getHexString(), c.slice(1));
    assert.ok(g.userData.head);
    assert.ok(tris(g) > 8000);
  }
});

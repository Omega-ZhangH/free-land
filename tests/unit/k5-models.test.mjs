// K5 叶材精细建模：尤加利、叶兰、兰叶。
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { TRIANGLE_BUDGET } from '../../src/model-detail.js';

const IDS = ['eucalyptus', 'aspidistra', 'orchidleaf'];

const trisOf = (group) => {
  let n = 0;
  group.traverse((o) => { if (o.isMesh && o.geometry?.index) n += o.geometry.index.count / 3; });
  return n;
};

const finitePositions = (group) => {
  let ok = true;
  group.traverse((o) => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) ok = false;
  });
  return ok;
};

const bounds = (group, role) => {
  let minY = Infinity, maxY = -Infinity, reach = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (role === 'leaf' && o.userData.foliageRole !== 'leaf') return;
    if (role === 'stem' && o.material !== group.userData.stemMat) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const r = Math.hypot(p.getX(i), p.getZ(i));
      if (r > reach) reach = r;
    }
  });
  return { minY, maxY, reach, span: maxY - minY };
};

test('三种叶材注册为精细建模，沿用原来的 id、名字和色板', () => {
  assert.equal(PLANTS.eucalyptus.name, '尤加利');
  assert.equal(PLANTS.aspidistra.name, '叶兰');
  assert.equal(PLANTS.orchidleaf.name, '兰叶');
  for (const id of IDS) {
    const p = PLANTS[id];
    assert.equal(p.tag, '精细建模', id);
    assert.equal(p.cat, 'foliage', id);
    assert.equal(p.photo, undefined, id);
    assert.ok(p.colors.length >= 3, id);
    assert.ok(QUALITY_TYPES.has(id), id);
  }
  assert.deepEqual(PLANTS.eucalyptus.colors, ['#8fa8a0', '#a7b8a2', '#6f8a7a', '#c0b7a2']);
  assert.deepEqual(PLANTS.aspidistra.colors, ['#2f5228', '#4c6e36', '#6b8a45']);
  assert.deepEqual(PLANTS.orchidleaf.colors, ['#3f5f2e', '#5b7a3a', '#7d9050']);
  assert.equal(PLANTS.eucalyptus.defLen, 42);
  assert.equal(PLANTS.aspidistra.defLen, 48);
  assert.equal(PLANTS.orchidleaf.defLen, 44);
});

test('每种都能 build，叶片是有厚度的壳而不是平面，三角形在预算内', () => {
  setPlantQuality(1);
  const expectKind = { eucalyptus: 'round', aspidistra: 'lance', orchidleaf: 'strap' };
  for (const id of IDS) {
    const g = buildPlant(id, PLANTS[id].defLen, 3, PLANTS[id].colors[0]);
    assert.equal(g.userData.modelDetail.tier, 'high', id);
    assert.equal(g.userData.stats.kind, expectKind[id], id);
    assert.ok(finitePositions(g), id);
    assert.ok(g.userData.head && Number.isFinite(g.userData.head.y), id);
    assert.ok(g.userData.stemR > 0.05 && g.userData.stemR < 1.2, id);
    const n = trisOf(g);
    assert.ok(n > 1500 && n < TRIANGLE_BUDGET && n < 80000, `${id} ${n}`);
    assert.ok(g.userData.stats.verts > g.userData.stats.frontVerts * 1.85, `${id} shell`);
    assert.ok(g.userData.stats.thickness >= 0.02, id);
    const box = bounds(g);
    assert.ok(box.minY < 0.5 && box.maxY > PLANTS[id].defLen * 0.45 && box.maxY < PLANTS[id].defLen * 1.85, `${id} ${box.minY} ${box.maxY}`);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.material.map || null, null, id);
      o.geometry.dispose();
    });
  }
});

test('三种轮廓不一样：圆叶对生枝、单片宽叶、细长线叶', () => {
  setPlantQuality(1);
  const euc = buildPlant('eucalyptus', 42, 4, '#8fa8a0');
  const asp = buildPlant('aspidistra', 48, 4, '#2f5228');
  const orc = buildPlant('orchidleaf', 44, 4, '#3f5f2e');
  assert.equal(euc.userData.stats.decussate, true);
  assert.ok(euc.userData.stats.leaves >= 16, String(euc.userData.stats.leaves));
  assert.ok(euc.userData.stats.pairs >= 8);
  assert.equal(euc.userData.stats.branches, 4);
  assert.ok(bounds(euc).reach > 16, `euc reach ${bounds(euc).reach}`);
  assert.equal(asp.userData.stats.blades, 1);
  assert.ok(asp.userData.stats.width > 6 && asp.userData.stats.width < 12, String(asp.userData.stats.width));
  assert.ok(asp.userData.stats.fold > 0.2, String(asp.userData.stats.fold));
  assert.ok(asp.userData.stats.veins >= 9);
  assert.ok(orc.userData.stats.blades >= 5, String(orc.userData.stats.blades));
  assert.ok(orc.userData.stats.maxWidth < 1.4, String(orc.userData.stats.maxWidth));
  assert.ok(orc.userData.stats.maxWidth > 0.5);
});

test('换色只改叶色，茎色不动；没有贴图', () => {
  for (const id of IDS) {
    const g = buildPlant(id, 36, 2, PLANTS[id].colors[0]);
    const stem = g.userData.stemMat.color.getHex();
    assert.notEqual(stem, new (g.userData.accent[0].color.constructor)(PLANTS[id].colors[0]).getHex());
    setPlantColor(g, '#c45cff');
    assert.equal(g.userData.accent[0].color.getHex(), 0xc45cff, id);
    assert.equal(g.userData.accent[0].emissive.getHex(), 0xc45cff, id);
    assert.equal(g.userData.stemMat.color.getHex(), stem, id);
    assert.equal(g.userData.accent[0].map || null, null, id);
    g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
});

test('画质分档减少三角形，低档小叶不投阴影，叶兰大叶片仍投阴影', () => {
  try {
    setPlantQuality(1);
    const high = Object.fromEntries(IDS.map((id) => [id, trisOf(buildPlant(id, PLANTS[id].defLen, 5, PLANTS[id].colors[0]))]));
    setPlantQuality(0.85);
    const mid = Object.fromEntries(IDS.map((id) => [id, trisOf(buildPlant(id, PLANTS[id].defLen, 5, PLANTS[id].colors[0]))]));
    setPlantQuality(0.6);
    const lowEuc = buildPlant('eucalyptus', 42, 5, '#8fa8a0');
    const lowAsp = buildPlant('aspidistra', 48, 5, '#2f5228');
    const lowOrc = buildPlant('orchidleaf', 44, 5, '#3f5f2e');
    assert.ok(mid.eucalyptus < high.eucalyptus, `${mid.eucalyptus} ${high.eucalyptus}`);
    assert.ok(mid.aspidistra < high.aspidistra);
    assert.ok(mid.orchidleaf < high.orchidleaf);
    assert.ok(trisOf(lowEuc) < mid.eucalyptus);
    assert.ok(trisOf(lowAsp) < mid.aspidistra);
    assert.ok(trisOf(lowOrc) < mid.orchidleaf);
    assert.equal(lowEuc.userData.modelDetail.tier, 'low');
    assert.equal(lowEuc.userData.modelDetail.castShadowSmall, false);
    let eucLeaf = 0, eucShadow = 0;
    lowEuc.traverse((o) => {
      if (o.userData.foliageRole === 'leaf') { eucLeaf++; if (o.castShadow) eucShadow++; }
    });
    assert.ok(eucLeaf > 0);
    assert.equal(eucShadow, 0);
    let aspLeaf = 0, aspShadow = 0;
    lowAsp.traverse((o) => {
      if (o.userData.foliageRole === 'leaf') { aspLeaf++; if (o.castShadow) aspShadow++; }
    });
    assert.equal(aspLeaf, 1);
    assert.equal(aspShadow, 1);
    lowOrc.traverse((o) => {
      if (o.userData.foliageRole === 'leaf') assert.equal(o.castShadow, false);
    });
    assert.equal(lowEuc.userData.stats.branches, 0);
  } finally {
    setPlantQuality(1);
  }
});

test('花头缩放放大叶片，叶柄或茎的高度不变', () => {
  for (const id of IDS) {
    const a = buildPlant(id, PLANTS[id].defLen, 8, PLANTS[id].colors[0], 1);
    const b = buildPlant(id, PLANTS[id].defLen, 8, PLANTS[id].colors[0], 1.5);
    const stemA = bounds(a, 'stem');
    const stemB = bounds(b, 'stem');
    assert.ok(Math.abs(stemA.maxY - stemB.maxY) < 0.2, `${id} stem ${stemA.maxY} ${stemB.maxY}`);
    assert.ok(b.userData.headR > a.userData.headR * 1.4, id);
    const leavesA = [], leavesB = [];
    a.traverse((o) => { if (o.userData.foliageRole === 'leaf') leavesA.push(o); });
    b.traverse((o) => { if (o.userData.foliageRole === 'leaf') leavesB.push(o); });
    let maxD = 0;
    for (let m = 0; m < leavesA.length; m++) {
      const pa = leavesA[m].geometry.attributes.position;
      const pb = leavesB[m].geometry.attributes.position;
      for (let i = 0; i < pa.count; i += 11) {
        maxD = Math.max(maxD, Math.hypot(pa.getX(i) - pb.getX(i), pa.getY(i) - pb.getY(i), pa.getZ(i) - pb.getZ(i)));
      }
    }
    assert.ok(maxD > 0.8, `${id} leaf shift ${maxD}`);
    assert.ok(Math.abs(b.userData.headScale - 1.5) < 1e-6, id);
    a.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    b.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
});

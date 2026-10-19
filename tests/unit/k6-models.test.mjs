import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality } from '../../src/plants.js';
import { TRIANGLE_BUDGET, modelDetail } from '../../src/model-detail.js';

const IDS = ['reed', 'rattan', 'bamboo', 'branch', 'lotus', 'driedreed', 'bunnytail'];
const NAMES = {
  reed: '芦苇', rattan: '藤条', bamboo: '竹枝', branch: '干枝',
  lotus: '干莲蓬', driedreed: '干芦苇', bunnytail: '兔尾草',
};

function triangles(group) {
  let n = 0;
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const base = o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position?.count || 0) / 3;
    n += o.isInstancedMesh ? base * o.count : base;
  });
  return n;
}

function finiteGeometry(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position.array;
    const nm = o.geometry.attributes.normal?.array;
    for (let i = 0; i < p.length; i++) assert.ok(Number.isFinite(p[i]), 'position');
    if (nm) for (let i = 0; i < nm.length; i++) assert.ok(Number.isFinite(nm[i]), 'normal');
  });
}

function topSpread(group) {
  let maxY = -Infinity;
  const ys = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) ys.push(p.getY(i));
  });
  maxY = Math.max(...ys);
  const cut = maxY - (maxY - Math.min(...ys)) * 0.38;
  let r = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) {
      const m = new THREE.Matrix4();
      const v = new THREE.Vector3();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        v.setFromMatrixPosition(m);
        if (v.y >= cut) r = Math.max(r, Math.hypot(v.x, v.z));
      }
      return;
    }
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 4) {
      if (p.getY(i) >= cut) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
    }
  });
  return r;
}

test('k6 line and dried models are fine 3D and recolour', () => {
  setPlantQuality(1);
  assert.equal(PLANTS.lotuspod_scan.tag, '实物扫描');
  assert.equal(PLANTS.lotuspod_scan.name, '莲蓬');
  for (const id of IDS) {
    const def = PLANTS[id];
    assert.equal(def.tag, '精细建模', id);
    assert.equal(def.name, NAMES[id], id);
    assert.ok(def.colors.length >= 3, id);
    const g = buildPlant(id, def.defLen, 4, def.colors[0]);
    finiteGeometry(g);
    const n = triangles(g);
    assert.ok(n >= 2500 && n <= 80000 && n < TRIANGLE_BUDGET, `${id} tris ${n}`);
    assert.equal(g.userData.modelDetail.tier, 'high', id);
    assert.equal(g.userData.detailTier, 'high', id);
    assert.ok(g.userData.head && g.userData.head.y > def.defLen * 0.3, id);
    const stem = g.userData.stemMat.color.getHex();
    const before = g.userData.accent[0].color.getHex();
    setPlantColor(g, '#11aa44');
    assert.equal(g.userData.accent[0].color.getHex(), 0x11aa44, id);
    assert.notEqual(before, 0x11aa44, id);
    if (g.userData.stemMat !== g.userData.accent[0]) assert.equal(g.userData.stemMat.color.getHex(), stem, id);
    g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const m of g.userData.accent) m.dispose();
  }
  setPlantQuality(1);
});

test('k6 quality tiers drop triangles and low skips small shadows', () => {
  setPlantQuality(1);
  const high = {};
  for (const id of IDS) high[id] = triangles(buildPlant(id, PLANTS[id].defLen, 4, PLANTS[id].colors[0]));
  setPlantQuality(0.6);
  const lowDetail = modelDetail(0.6);
  assert.equal(lowDetail.castShadowSmall, false);
  for (const id of IDS) {
    const g = buildPlant(id, PLANTS[id].defLen, 4, PLANTS[id].colors[0]);
    const n = triangles(g);
    assert.ok(n < high[id], `${id} low ${n} high ${high[id]}`);
    assert.equal(g.userData.modelDetail.tier, 'low', id);
    let small = 0;
    g.traverse((o) => { if (o.isMesh && o.castShadow === false) small++; });
    if (id === 'reed' || id === 'driedreed' || id === 'bamboo' || id === 'lotus' || id === 'branch') assert.ok(small > 0, id);
  }
  setPlantQuality(1);
});

test('k6 silhouettes stay distinct', () => {
  setPlantQuality(1);
  const reed = buildPlant('reed', 60, 5, '#a89070');
  const dried = buildPlant('driedreed', 62, 5, '#e8dcc0');
  assert.equal(reed.userData.stats.scattered, false);
  assert.equal(dried.userData.stats.scattered, true);
  assert.ok(topSpread(dried) > topSpread(reed) * 1.25, `dried ${topSpread(dried)} reed ${topSpread(reed)}`);
  assert.ok(buildPlant('rattan', 55, 2, '#8a6a48').userData.stats.tendrils >= 3);
  const bamboo = buildPlant('bamboo', 58, 2, '#4f7a34');
  assert.ok(bamboo.userData.stats.nodes >= 5, String(bamboo.userData.stats.nodes));
  assert.ok(bamboo.userData.stats.leaves >= 8, String(bamboo.userData.stats.leaves));
  assert.ok(buildPlant('branch', 50, 2, '#6e5640').userData.stats.forks >= 3);
  const lotus = buildPlant('lotus', 40, 2, '#6e5a44');
  assert.ok(lotus.userData.stats.holes >= 15, String(lotus.userData.stats.holes));
  const bunny = buildPlant('bunnytail', 28, 2, '#f2ead8');
  assert.ok(bunny.userData.stats.heads >= 3 && bunny.userData.stats.heads <= 5);
  const scaled = buildPlant('lotus', 40, 2, '#6e5a44', 1.6);
  assert.ok(scaled.userData.headR > lotus.userData.headR);
});

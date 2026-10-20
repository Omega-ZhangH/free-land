// 真 3D 多头玫瑰（src/models3d/roseSpray.js）：构建、三档三角形预算、换色（含双色预设）、花头数与开放度
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, FLOWERS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { buildFlower, setHeadScale, ROSE_PALETTE, buildSprayRose } from '../../src/flowers-next.js';
import { buildRoseSpray } from '../../src/models3d/roseSpray.js';

const tris = (g) => {
  let n = 0;
  g.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return n;
};

test('多头玫瑰沿用原 id、ROSE_PALETTE 与 buildFlower 路径，只把 build 换成真 3D 模型', () => {
  const p = PLANTS.sprayrose;
  assert.equal(p, FLOWERS.sprayrose);
  assert.equal(p.name, '多头玫瑰');
  assert.equal(p.build, buildRoseSpray);
  assert.equal(p.tag, '精细建模');
  assert.equal(p.palette, ROSE_PALETTE);
  assert.deepEqual(p.colors, ROSE_PALETTE.filter((x) => !x.color2).map((x) => x.color));
  assert.equal(typeof buildSprayRose, 'function', '原程序模型函数保留');
  assert.ok(QUALITY_TYPES.has('sprayrose'));
});

test('三档画质都在三角形预算内，且逐档递减', () => {
  const budget = { 1: 35000, 0.85: 30000, 0.6: 22000 };
  const got = [];
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    const n = tris(buildPlant('sprayrose', 38, 1));
    assert.ok(n <= budget[q], `q=${q} ${n}`);
    got.push(n);
  }
  setPlantQuality(1);
  assert.ok(got[0] > got[1] && got[1] > got[2], got.join(','));
});

test('5 个花头：2 朵开放（大小不一）+ 1 朵半开 + 2 个花苞，高低错落、都朝上朝外', () => {
  for (const seed of [1, 4, 9]) {
    const g = buildFlower('sprayrose', 38, seed, '#e8879a');
    const heads = g.userData.heads;
    const kinds = heads.map((h) => h.userData.kind);
    assert.equal(heads.length, 5);
    assert.equal(kinds.filter((k) => k === 'open').length, 2);
    assert.equal(kinds.filter((k) => k === 'half').length, 1);
    assert.equal(kinds.filter((k) => k === 'bud').length, 2);
    const open = heads.filter((h) => h.userData.kind === 'open').map((h) => h.userData.baseScale);
    assert.notEqual(open[0], open[1], '开放的两朵大小不同');
    const ys = heads.map((h) => h.position.y);
    assert.ok(Math.max(...ys) - Math.min(...ys) > 2, '花头高度错落 ' + ys.join(','));
    for (const h of heads) {
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(h.quaternion);
      assert.ok(up.y > 0.7, '朝上');
      const out = new THREE.Vector2(up.x, up.z);
      assert.ok(out.length() > 0.1, '朝外');
    }
    // 真实尺度：开放花径约 3–4 cm（局部半径 × baseScale × 2）
    for (const h of heads.filter((x) => x.userData.kind === 'open')) {
      const dia = 2 * h.userData.localRadius * h.userData.baseScale;
      assert.ok(dia > 2.5 && dia < 5.5, 'dia ' + dia);
    }
  }
});

test('换色：单色改材质色（不发暗）；双色预设构建出两种花瓣材质', () => {
  const g = buildPlant('sprayrose', 38, 1, '#9e1b2c');
  setPlantColor(g, '#e6b85c');
  for (const m of g.userData.accent) assert.equal('#' + m.color.getHexString(), '#e6b85c');
  const b = buildFlower('sprayrose', 38, 1, 'bicolour');
  assert.deepEqual(b.userData.accent.map((m) => '#' + m.color.getHexString()), ['#c8334a', '#f1e7d2']);
  assert.equal(b.userData.preset, 'bicolour');
  // 顶点色是中性明暗：单色花瓣最亮处接近白，换色后不会被旧颜色染暗
  const petal = g.children.find((o) => o.isMesh && g.userData.accent.includes(o.material));
  const col = petal.geometry.attributes.color.array;
  let max = 0;
  for (let i = 0; i < col.length; i += 3) max = Math.max(max, Math.min(col[i], col[i + 1], col[i + 2]));
  assert.ok(max > 0.8, 'vertex colour max ' + max);
});

test('花头缩放只放大花头', () => {
  const g = buildFlower('sprayrose', 38, 2, '#e8879a');
  const s0 = g.userData.heads.map((h) => h.scale.x);
  setHeadScale(g, 1.5);
  g.userData.heads.forEach((h, i) => assert.ok(Math.abs(h.scale.x - s0[i] * 1.5) < 1e-6));
});

test('v2：5 个花头绕主轴分开方位、互不重叠；尺寸 开放 4–5.5 / 半开 ~3.5 / 花苞 ~2 cm', () => {
  for (const seed of [1, 3, 7]) {
    const g = buildFlower('sprayrose', 38, seed, '#e8879a');
    g.updateWorldMatrix(true, true);
    const hs = g.userData.heads.map((h) => ({ c: h.localToWorld(h.userData.localCenter.clone()), r: h.userData.localRadius * h.userData.baseScale, k: h.userData.kind }));
    for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
      const d = hs[i].c.distanceTo(hs[j].c);
      assert.ok(d > (hs[i].r + hs[j].r) * 0.9, `seed ${seed} 花头 ${i}/${j} 重叠：${d.toFixed(2)}`);
    }
    const dia = (k) => hs.filter((h) => h.k === k).map((h) => 2 * h.r);
    for (const x of dia('open')) assert.ok(x >= 4 && x <= 5.5, 'open ' + x);
    for (const x of dia('half')) assert.ok(x >= 3 && x <= 4, 'half ' + x);
    for (const x of dia('bud')) assert.ok(x >= 1.5 && x <= 2.5, 'bud ' + x);
  }
});

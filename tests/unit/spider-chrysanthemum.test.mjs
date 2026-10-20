// 真 3D 黄蜘蛛菊（src/models3d/spiderChrysanthemum.js）：注册、三档面数、管瓣小钩、花径、换色。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class {
  postMessage() {}
};
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { SPIDER_CHRYSANTHEMUM, petalCenterline, rayRecipe } from '../../src/models3d/spiderChrysanthemum.js';
import { rng } from '../../src/geom.js';

const ID = 'spider_chrysanthemum';
const BUDGET = { 1: 42000, 0.85: 32000, 0.6: 20000 };

function triangles(group) {
  let n = 0;
  group.traverse((o) => {
    if (o.isMesh) n += o.geometry.index.count / 3;
  });
  return n;
}

function petalMesh(g) {
  return g.children.find((m) => m.material === g.userData.accent[0]);
}

test('注册为精细主花，不覆盖小菊和瑞云殿', () => {
  assert.equal(PLANTS[ID], SPIDER_CHRYSANTHEMUM[ID]);
  assert.equal(PLANTS[ID].name, '黄蜘蛛菊');
  assert.equal(PLANTS[ID].tag, '精细建模');
  assert.equal(PLANTS[ID].cat, 'main');
  assert.ok(QUALITY_TYPES.has(ID));
  assert.ok(PLANTS.chrysanthemum, '小菊不受影响');
  assert.equal(PLANTS.ruiyundian_white.name, '瑞云殿（白）');
  const g = buildPlant(ID, 60, 3, PLANTS[ID].colors[0]);
  assert.equal(g.userData.type, ID);
  assert.equal(g.userData.modelDetail.tier, 'high');
  assert.equal(g.userData.stats.heads, 1);
});

test('多个种子：顶点有限、单头、外圈长于内圈、少量菊叶、花心短管', () => {
  for (const seed of [1, 2, 5, 9]) {
    const g = buildPlant(ID, 60, seed, '#f6c400');
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    });
    const s = g.userData.stats;
    assert.equal(s.heads, 1);
    assert.ok(s.petals >= 140, `petals ${s.petals}`);
    assert.ok(s.outer > s.inner);
    assert.ok(s.outerLen > s.innerLen + 0.7, `outer ${s.outerLen} inner ${s.innerLen}`);
    assert.ok(s.innerLen < 5.4 && s.outerLen > 4.8);
    assert.ok(s.center >= 24 && s.center <= 40);
    assert.ok(s.leaves >= 2 && s.leaves <= 4);
  }
});

test('花径约 10–12 cm', () => {
  for (const seed of [1, 3, 7]) {
    const g = buildPlant(ID, 60, seed, '#f6c400');
    const box = new THREE.Box3().setFromBufferAttribute(petalMesh(g).geometry.attributes.position);
    const size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z);
    assert.ok(d >= 10 && d <= 12.4, `seed ${seed} 花径 ${d.toFixed(2)}`);
    assert.ok(size.y >= 5.4 && size.y <= 8.5, `seed ${seed} 花头厚度 ${size.y.toFixed(2)}`);
  }
});

test('末端内卷成小钩，不卷成大螺旋', () => {
  const random = rng(4);
  const outer = rayRecipe(0.85, random, 'high', 1);
  assert.ok(outer.curl > 1.4 && outer.curl < 2.2, `curl ${outer.curl}`);
  assert.ok(outer.rad >= 0.35 && outer.rad <= 0.6, `rad ${outer.rad}`);
  const line = petalCenterline(outer);
  const n = line.a.length;
  const mid = line.a[Math.floor(n * 0.7)];
  const end = line.a[n - 1];
  assert.ok(end < mid - 0.9, `钩没有向内转 mid ${mid.toFixed(2)} end ${end.toFixed(2)}`);
  const turned = mid - end;
  assert.ok(turned < 2.4, `卷得太大 ${turned.toFixed(2)}`);
  let maxR = -Infinity;
  let maxI = 0;
  for (let i = 0; i < n; i++) if (line.r[i] > maxR) { maxR = line.r[i]; maxI = i; }
  assert.ok(maxI < n - 3, '最外点应在钩尖之前');
  assert.ok(line.r[n - 1] < maxR - 0.02, `钩尖应收回 tip ${line.r[n - 1].toFixed(2)} max ${maxR.toFixed(2)}`);
  assert.ok(end < 0.2, `钩尖应朝上或向内 endA ${end.toFixed(2)}`);
  const hookArc = outer.curl * outer.rad;
  assert.ok(hookArc > 0.45 && hookArc < 1.2, `钩弧长 ${hookArc.toFixed(2)}`);
});

test('内圈短、外圈长（配方）', () => {
  const random = rng(11);
  let inner = 0;
  let outer = 0;
  let aIn = 0;
  let aOut = 0;
  const n = 24;
  for (let i = 0; i < n; i++) {
    const inn = rayRecipe(0.04 + 0.28 * (i / (n - 1)), random, 'high', 1);
    const out = rayRecipe(0.42 + 0.54 * (i / (n - 1)), random, 'high', 1);
    inner += inn.len;
    outer += out.len;
    aIn += inn.a0;
    aOut += out.a0;
    assert.ok(inn.len < 5.6 && out.len > 4.2 && out.len < 8);
  }
  assert.ok(outer / n > inner / n + 0.45, `avg outer ${outer / n} inner ${inner / n}`);
  assert.ok(aOut / n > aIn / n + 0.25, '外圈更平展');
});

test('三档三角形在预算内且逐档递减', () => {
  const n = {};
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    try {
      n[q] = triangles(buildPlant(ID, 60, 3, '#f6c400'));
    } finally {
      setPlantQuality(1);
    }
    assert.ok(n[q] <= BUDGET[q], `q=${q}: ${n[q]}`);
    assert.ok(n[q] > 1000, `q=${q} 面数太少 ${n[q]}`);
  }
  assert.ok(n[1] > n[0.85] && n[0.85] > n[0.6], JSON.stringify(n));
});

test('低档叶片不投影，高档投影', () => {
  setPlantQuality(0.6);
  let low;
  try { low = buildPlant(ID, 60, 3, '#f6c400'); } finally { setPlantQuality(1); }
  const leafLow = low.children.find((m) => m.material === low.userData.stemMat ? false : m.material.color.getHex() === 0x3d6b38);
  assert.ok(leafLow);
  assert.equal(leafLow.castShadow, false);
  const high = buildPlant(ID, 60, 2, '#f6c400');
  const leafHigh = high.children.find((m) => m.material.color.getHex() === 0x3d6b38);
  assert.equal(leafHigh.castShadow, true);
});

test('换色只改花瓣，花心保持绿黄、叶不变', () => {
  const g = buildPlant(ID, 60, 3, '#f6c400');
  const center = g.children.find((m) => m.material === g.userData.centerMat);
  const beforeCenter = center.material.color.getHex();
  const beforeLeaf = g.children.find((m) => m.material.color.getHex() === 0x3d6b38).material.color.getHex();
  const c = new THREE.Color(beforeCenter);
  assert.ok(c.g >= c.r * 0.95 && c.r > c.b && c.b < 0.45, `花心不是绿黄 ${c.r.toFixed(2)} ${c.g.toFixed(2)} ${c.b.toFixed(2)}`);
  assert.equal(new THREE.Color(PLANTS[ID].colors[0]).getHexString(), 'f6c400');
  const petal = g.userData.accent[0].color;
  assert.ok(petal.r > petal.g && petal.g > petal.b && petal.b < 0.05, '默认花瓣是鲜黄');
  for (const hex of PLANTS[ID].colors) {
    setPlantColor(g, hex);
    assert.equal(g.userData.accent[0].color.getHexString(), new THREE.Color(hex).getHexString());
    assert.equal(center.material.color.getHex(), beforeCenter);
    assert.equal(g.children.find((m) => m.material.color.getHex() === beforeLeaf).material.color.getHex(), beforeLeaf);
  }
});

test('茎直立', () => {
  const g = buildPlant(ID, 60, 6, '#f6c400');
  const stem = g.children.find((m) => m.material === g.userData.stemMat);
  const pos = stem.geometry.attributes.position;
  let maxR = 0;
  for (let i = 0; i < pos.count; i++) maxR = Math.max(maxR, Math.hypot(pos.getX(i), pos.getZ(i)));
  assert.ok(maxR < 0.7, `茎横向 ${maxR.toFixed(2)} cm`);
});

test('花头缩放可用', () => {
  const g = buildPlant(ID, 60, 3, '#f6c400', 1.3);
  assert.ok(Math.abs(g.userData.headScale - 1.3) < 1e-6);
});

test('花材数据单列，季节价格瓶插和处理都待确认', () => {
  const D = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
  const fl = D.flowers[ID];
  assert.equal(fl.name, '黄蜘蛛菊');
  assert.equal(fl.inApp, true);
  assert.equal(D.meta.appAliases[ID], undefined);
  for (const k of ['season', 'price', 'vaseLife', 'care']) assert.equal(fl[k].value, '待确认', k);
  assert.equal(fl.price.perStemMin, null);
  assert.equal(fl.price.perStemMax, null);
});

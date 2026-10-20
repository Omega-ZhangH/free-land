// 真 3D 黄蜘蛛菊（src/models3d/spiderChrysanthemum.js）：注册、三档面数、管瓣宽度、花径、换色。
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
const BUDGET = { 1: 100000, 0.85: 70000, 0.6: 40000 };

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
    assert.ok(s.whorls >= 6 && s.whorls <= 8, `whorls ${s.whorls}`);
    assert.ok(s.petals >= 640 && s.petals <= 900, `petals ${s.petals}`);
    assert.ok(s.outer > s.inner);
    assert.ok(s.outerLen > s.innerLen + 0.8, `outer ${s.outerLen} inner ${s.innerLen}`);
    assert.ok(s.innerLen < 3.4 && s.outerLen > 3.7 && s.outerLen < 5.2);
    assert.ok(s.center >= 24 && s.center <= 48);
    assert.ok(s.leaves >= 3 && s.leaves <= 4, `leaves ${s.leaves}`);
    assert.ok(s.leafMin >= 6 && s.leafMax <= 8.2, `leaf ${s.leafMin}–${s.leafMax}`);
  }
});

test('花径约 10–12 cm，外圈瓣长约为花径的 40–45%', () => {
  const still = () => 0.5;
  const rim = rayRecipe(0.98, still, 'high', 1);
  for (const seed of [1, 3, 7]) {
    const g = buildPlant(ID, 60, seed, '#fff200');
    const box = new THREE.Box3().setFromBufferAttribute(petalMesh(g).geometry.attributes.position);
    const size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z);
    assert.ok(d >= 10 && d <= 12.4, `seed ${seed} 花径 ${d.toFixed(2)}`);
    assert.ok(size.y >= 2.4 && size.y <= 6.2, `seed ${seed} 侧面厚度 ${size.y.toFixed(2)}，不应是实心球帽`);
    const ratio = rim.len / d;
    assert.ok(ratio >= 0.38 && ratio <= 0.48, `seed ${seed} 外圈瓣长/花径 ${ratio.toFixed(3)}`);
  }
});

test('管瓣细圆；外圈平展略下垂，末端只微弯；内圈短并向花心收', () => {
  const outer = rayRecipe(0.96, rng(4), 'high', 1);
  const width = outer.tube * 2;
  assert.ok(width >= 0.12 && width <= 0.22, `外圈管径 ${width.toFixed(3)} cm`);
  assert.ok(outer.a0 > 1.25, `外圈应平展 a0 ${outer.a0.toFixed(2)}`);
  assert.ok(outer.bend < 0, '外圈应略下垂');
  assert.ok(outer.curl > 0.02 && outer.curl < 0.45, `末端弯度 ${outer.curl}`);
  const line = petalCenterline(outer);
  const n = line.a.length;
  const shaft = line.a[Math.floor(n * 0.72)];
  const end = line.a[n - 1];
  assert.ok(Math.abs(end - shaft) < 0.55, `末端弯得太多 shaft ${shaft.toFixed(2)} end ${end.toFixed(2)}`);
  let maxR = -Infinity;
  for (let i = 0; i < n; i++) maxR = Math.max(maxR, line.r[i]);
  assert.ok(line.r[n - 1] > maxR - 0.35, `不应收成小钩 tip ${line.r[n - 1].toFixed(2)} max ${maxR.toFixed(2)}`);
  const inner = rayRecipe(0.05, rng(5), 'high', 1);
  assert.ok(inner.tube * 2 >= 0.12 && inner.tube * 2 <= 0.2, `内圈管径 ${(inner.tube * 2).toFixed(3)}`);
  assert.ok(inner.a0 < 0.9 && inner.bend > 0.06 && inner.len < outer.len - 1.8);
  const il = petalCenterline(inner);
  assert.ok(il.a[Math.floor(il.a.length * 0.7)] < inner.a0 - 0.05, '内圈应向花心收');
});

test('内圈短、外圈长（配方）', () => {
  const random = rng(11);
  let aIn = 0;
  let aOut = 0;
  const n = 24;
  for (let i = 0; i < n; i++) {
    const inn = rayRecipe(0.02 + 0.16 * (i / (n - 1)), random, 'high', 1);
    const out = rayRecipe(0.9 + 0.09 * (i / (n - 1)), random, 'high', 1);
    aIn += inn.a0;
    aOut += out.a0;
    assert.ok(out.len > 4.25 && out.len < 5.15, `outer len ${out.len}`);
    assert.ok(inn.len < 3.2, `inner len ${inn.len}`);
    assert.ok(inn.a0 < out.a0);
  }
  const core = rayRecipe(0.02, rng(8), 'high', 1);
  const rim = rayRecipe(0.98, rng(8), 'high', 1);
  assert.ok(rim.len > core.len + 2, `rim ${rim.len.toFixed(2)} core ${core.len.toFixed(2)}`);
  assert.ok(core.len < 2.4, `最内轮应短 ${core.len}`);
  assert.ok(aOut / n > aIn / n + 0.35, '外圈更平展');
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
  const leafLow = low.children.find((m) => m.material === low.userData.stemMat ? false : m.material.color.getHex() === 0x5ea348);
  assert.ok(leafLow);
  assert.equal(leafLow.castShadow, false);
  const high = buildPlant(ID, 60, 2, '#f6c400');
  const leafHigh = high.children.find((m) => m.material.color.getHex() === 0x5ea348);
  assert.equal(leafHigh.castShadow, true);
});

test('换色只改花瓣，花心保持绿黄、叶不变', () => {
  const g = buildPlant(ID, 60, 3, PLANTS[ID].colors[0]);
  const center = g.children.find((m) => m.material === g.userData.centerMat);
  const beforeCenter = center.material.color.getHex();
  const beforeLeaf = g.children.find((m) => m.material.color.getHex() === 0x5ea348).material.color.getHex();
  const c = new THREE.Color(beforeCenter);
  assert.ok(c.g >= c.r * 0.95 && c.r > c.b && c.b < 0.5, `花心不是绿黄 ${c.r.toFixed(2)} ${c.g.toFixed(2)} ${c.b.toFixed(2)}`);
  assert.equal(new THREE.Color(PLANTS[ID].colors[0]).getHexString(), 'fff200');
  const petal = g.userData.accent[0].color;
  assert.equal(petal.getHexString(), 'fff200');
  const srgb = petal.clone().convertLinearToSRGB();
  assert.ok(srgb.r > 0.95 && srgb.g > 0.85 && srgb.g > srgb.b + 0.7 && srgb.b < 0.08, '默认花瓣是柠檬黄');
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

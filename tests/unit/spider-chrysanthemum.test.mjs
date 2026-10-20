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
import { SPIDER_CHRYSANTHEMUM, petalCenterline, rayRecipe, tubePetal } from '../../src/models3d/spiderChrysanthemum.js';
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
    assert.ok(s.whorls >= 4 && s.whorls <= 6, `whorls ${s.whorls}`);
    assert.ok(s.petals >= 140 && s.petals < 420, `petals ${s.petals}，应少于上一版 840 的一半`);
    assert.ok(s.outer > s.inner);
    assert.ok(s.outerLen + 0.2 > s.innerLen, `outer ${s.outerLen} inner ${s.innerLen}`);
    assert.ok(s.innerLen > 3.4 && s.innerLen < 5.8, `inner ${s.innerLen}`);
    assert.ok(s.outerLen > 4.2 && s.outerLen < 6.4, `outer ${s.outerLen}`);
    assert.ok(s.center >= 24 && s.center <= 48);
    assert.ok(s.leaves >= 3 && s.leaves <= 4, `leaves ${s.leaves}`);
    assert.ok(s.leafMin >= 6 && s.leafMax <= 8.2, `leaf ${s.leafMin}–${s.leafMax}`);
  }
});

test('花径约 10–12 cm，侧面花头高度约为花径的 50–60%', () => {
  for (const seed of [1, 3, 7]) {
    const g = buildPlant(ID, 60, seed, '#f6a400');
    const box = new THREE.Box3().setFromBufferAttribute(petalMesh(g).geometry.attributes.position);
    const size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z);
    const ratio = size.y / d;
    assert.ok(d >= 10 && d <= 12.4, `seed ${seed} 花径 ${d.toFixed(2)}`);
    assert.ok(ratio >= 0.48 && ratio <= 0.62, `seed ${seed} 高/径 ${ratio.toFixed(3)}（高 ${size.y.toFixed(2)}）`);
  }
});

test('管状匙瓣：横截面是弯的，由根到尖向外并向上，瓣尖不成钩', () => {
  const still = () => 0.5;
  const outer = rayRecipe(0.96, still, 'high', 1);
  const ratio = outer.width / outer.len;
  assert.ok(ratio >= 1 / 8.2 && ratio <= 1 / 5.8, `瓣宽/瓣长 ${ratio.toFixed(3)}，应在 1/8–1/6`);
  assert.ok(outer.a0 > 0.95, `外圈出射应较开 a0 ${outer.a0.toFixed(2)}`);
  assert.ok(outer.bend > 0.03, '外圈中线应向上弯');
  assert.ok(outer.curl > 0.02 && outer.curl < 0.5, `末端弯度 ${outer.curl}`);
  const line = petalCenterline(outer);
  const n = line.a.length;
  assert.ok(line.a[n - 1] < outer.a0 - 0.25, '末端应比出射角更朝上');
  assert.ok(line.y[n - 1] > line.y[0] + 1.6, '瓣身向外的同时升高');
  assert.ok(line.r[n - 1] > line.r[0] + 3.2, '瓣身向外伸');
  let maxR = -Infinity;
  for (let i = 0; i < n; i++) maxR = Math.max(maxR, line.r[i]);
  assert.ok(line.r[n - 1] > maxR - 0.45, `不应收成小钩 tip ${line.r[n - 1].toFixed(2)} max ${maxR.toFixed(2)}`);
  const geo = tubePetal(outer);
  const pos = geo.attributes.position.array;
  const cols = outer.nu + 1;
  const row = Math.round(outer.nv * 0.72);
  const at = (i) => new THREE.Vector3(pos[(row * cols + i) * 3], pos[(row * cols + i) * 3 + 1], pos[(row * cols + i) * 3 + 2]);
  const edgeA = at(0);
  const edgeB = at(outer.nu);
  const mid = at(Math.round(outer.nu / 2));
  const chord = edgeA.clone().add(edgeB).multiplyScalar(0.5);
  const bow = mid.distanceTo(chord);
  assert.ok(bow > outer.width * 0.12, `横截面弓高 ${bow.toFixed(3)}，应是弯槽而不是平纸条`);
  const inner = rayRecipe(0.05, still, 'high', 1);
  const innerRatio = inner.width / inner.len;
  assert.ok(innerRatio >= 1 / 8.2 && innerRatio <= 1 / 5.8, `内圈瓣宽/瓣长 ${innerRatio.toFixed(3)}`);
  assert.ok(inner.a0 < 0.55 && inner.bend > 0.05 && inner.a0 < outer.a0 - 0.55, `内圈 a0 ${inner.a0.toFixed(2)} 外圈 ${outer.a0.toFixed(2)}`);
  const il = petalCenterline(inner);
  assert.ok(il.a[Math.floor(il.a.length * 0.7)] < inner.a0 - 0.05, '内圈应向花心收');
  assert.ok(il.y[n - 1] > line.y[n - 1] + 2.2, '内圈瓣尖应明显高于外圈');
});

test('内圈更直立、外圈更长（配方），同一位置的瓣有明显随机差', () => {
  const random = rng(11);
  let aIn = 0;
  let aOut = 0;
  const n = 24;
  for (let i = 0; i < n; i++) {
    const inn = rayRecipe(0.02 + 0.12 * (i / (n - 1)), random, 'high', 1);
    const out = rayRecipe(0.88 + 0.1 * (i / (n - 1)), random, 'high', 1);
    aIn += inn.a0;
    aOut += out.a0;
    assert.ok(out.len > 3.1 && out.len < 6.6, `outer len ${out.len}`);
    assert.ok(inn.len > 2.7 && inn.len < 6.4, `inner len ${inn.len}`);
    assert.ok(inn.a0 < out.a0);
  }
  assert.ok(aOut / n > aIn / n + 0.45, '外圈更平展');
  const lens = [];
  const angs = [];
  const bends = [];
  for (let i = 0; i < 40; i++) {
    const o = rayRecipe(0.6, rng(30 + i), 'high', 1);
    lens.push(o.len);
    angs.push(o.a0);
    bends.push(o.bend);
  }
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const rel = (a) => (Math.max(...a) - Math.min(...a)) / Math.abs(mean(a));
  assert.ok(rel(lens) > 0.28, `长度相对极差 ${rel(lens).toFixed(2)}，应约 ±15–25%`);
  assert.ok(rel(angs) > 0.25, `角度相对极差 ${rel(angs).toFixed(2)}`);
  // 弯曲只留小差：大的弯曲差会把相邻瓣拧成一束。均匀放射优先。
  assert.ok(Math.max(...bends) - Math.min(...bends) > 0.01, '弯曲完全没有差别');
  assert.ok(Math.max(...bends) - Math.min(...bends) < 0.08, '弯曲差太大，瓣会聚成束');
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
  const leafLow = low.children.find((m) => m.material === low.userData.stemMat ? false : m.material.color.getHex() === 0x4e9a43);
  assert.ok(leafLow);
  assert.equal(leafLow.castShadow, false);
  const high = buildPlant(ID, 60, 2, '#f6c400');
  const leafHigh = high.children.find((m) => m.material.color.getHex() === 0x4e9a43);
  assert.equal(leafHigh.castShadow, true);
});

test('换色只改花瓣，花心保持绿黄、叶不变', () => {
  const g = buildPlant(ID, 60, 3, PLANTS[ID].colors[0]);
  const center = g.children.find((m) => m.material === g.userData.centerMat);
  const beforeCenter = center.material.color.getHex();
  const beforeLeaf = g.children.find((m) => m.material.color.getHex() === 0x4e9a43).material.color.getHex();
  const c = new THREE.Color(beforeCenter);
  assert.ok(c.g >= c.r * 0.95 && c.r > c.b && c.b < 0.5, `花心不是绿黄 ${c.r.toFixed(2)} ${c.g.toFixed(2)} ${c.b.toFixed(2)}`);
  assert.equal(new THREE.Color(PLANTS[ID].colors[0]).getHexString(), 'f5c800');
  const petal = g.userData.accent[0].color;
  assert.equal(petal.getHexString(), 'f5c800');
  const srgb = petal.clone().convertLinearToSRGB();
  assert.ok(srgb.r > 0.92 && srgb.g > 0.72 && srgb.g < 0.86 && srgb.b < 0.08 && srgb.r > srgb.g + 0.08, '默认花瓣是明亮金黄');
  assert.ok(g.userData.accent[0].sheen > 0.4, '花瓣应有光泽');
  assert.ok(g.userData.accent[0].roughness > 0.25 && g.userData.accent[0].clearcoat < 0.12, '不要像塑料');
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

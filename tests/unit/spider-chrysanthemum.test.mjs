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
import { SPIDER_CHRYSANTHEMUM, GOLDEN_ANGLE, petalCenterline, rayRecipe, tubePetal } from '../../src/models3d/spiderChrysanthemum.js';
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
    assert.ok(s.whorls >= 8 && s.whorls <= 14, `whorls ${s.whorls}`);
    assert.ok(s.petals >= 140 && s.petals < 420, `petals ${s.petals}`);
    assert.equal(s.outer, Math.round(s.inner * 1.5), `外两轮应更密 inner ${s.inner} outer ${s.outer}`);
    const lenRatio = s.outerLen / s.innerLen;
    assert.ok(lenRatio >= 2.5 && lenRatio <= 3.05, `外圈/内圈瓣长 ${lenRatio.toFixed(2)}，应在 2.5–3`);
    assert.ok(s.innerLen > 2.15 && s.innerLen < 3.0, `inner ${s.innerLen}`);
    assert.ok(s.outerLen > 5.5 && s.outerLen < 6.8, `outer ${s.outerLen}`);
    assert.equal(s.center, 1);
    assert.ok(s.leaves >= 3 && s.leaves <= 4, `leaves ${s.leaves}`);
    assert.ok(s.leafMin >= 6 && s.leafMax <= 8.2, `leaf ${s.leafMin}–${s.leafMax}`);
  }
});

test('侧面是连续偏高圆丘：高径比 0.6–0.7，三档质量和多个种子一致', () => {
  for (const quality of [1, 0.85, 0.6]) {
    setPlantQuality(quality);
    for (const seed of [3, 7, 11]) {
      const g = buildPlant(ID, 60, seed, '#f6a400');
    const box = new THREE.Box3().setFromBufferAttribute(petalMesh(g).geometry.attributes.position);
    const size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z);
    const ratio = size.y / d;
    assert.ok(d >= 12 && d <= 16, `seed ${seed} 花径 ${d.toFixed(2)}`);
      assert.ok(ratio >= 0.6 && ratio <= 0.7, `q=${quality} seed ${seed} 高/径 ${ratio.toFixed(3)}，应在 0.6–0.7`);
    }
    setPlantQuality(1);
  }
});

test('外圈是圆管细瓣，末端轻垂，中间轮向上向外，花心内卷', () => {
  const still = () => 0.5;
  const outer = rayRecipe(1, still, 'high', 1);
  const inner = rayRecipe(0, still, 'high', 1);
  const lenRatio = outer.len / inner.len;
  assert.ok(lenRatio >= 2.5 && lenRatio <= 3.05, `外/内瓣长 ${lenRatio.toFixed(2)}`);
  const second = rayRecipe(0.88, still, 'high', 1);
  const secondRatio = second.len / inner.len;
  assert.ok(secondRatio >= 2.5 && secondRatio <= 3.05, `次外轮/内圈 ${secondRatio.toFixed(2)}`);
  const outerW = outer.width / outer.len;
  const innerW = inner.width / inner.len;
  assert.ok(outerW >= 1 / 17.5 && outerW <= 1 / 14.2, `外圈管径/瓣长 ${outerW.toFixed(3)}，应约为 1/15`);
  assert.ok(innerW > outerW && innerW >= 1 / 13.2 && innerW <= 1 / 10.2, `内圈管应稍宽 ${innerW.toFixed(3)}`);
  assert.ok(outer.a0 > 1.15, `外圈应向外放 a0 ${outer.a0.toFixed(2)}`);
  const line = petalCenterline(outer);
  const n = line.a.length;
  assert.ok(line.r[n - 1] > line.r[0] + 4.2, '外圈应向外放射');
  let maxR = -Infinity;
  for (let i = 0; i < n; i++) maxR = Math.max(maxR, line.r[i]);
  assert.ok(line.r[n - 1] > maxR - 0.35, '外圈末端不应钩回来');
  const geo = tubePetal(outer);
  const pos = geo.attributes.position.array;
  const cols = outer.nu + 1;
  const atRow = (j, i) => new THREE.Vector3(pos[(j * cols + i) * 3], pos[(j * cols + i) * 3 + 1], pos[(j * cols + i) * 3 + 2]);
  const section = (j) => {
    const a = atRow(j, 0);
    const b = atRow(j, outer.nu);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const width = a.distanceTo(b);
    const depth = atRow(j, Math.round(outer.nu / 2)).distanceTo(mid);
    return { width, depth };
  };
  const belly = section(Math.round(outer.nv * 0.48));
  const neck = section(Math.round(outer.nv * 0.85));
  const root = section(0);
  assert.ok(belly.depth > 0, '瓣身应有向上开口的浅勺弧');
  assert.ok(neck.width > root.width * 1.8, `瓣尖应明显摊宽，根/尖宽度比 ${(neck.width / root.width).toFixed(2)}`);
  const tipJ = outer.nv;
  const tipC = atRow(tipJ, Math.round(outer.nu / 2));
  let spread = 0;
  for (let i = 0; i <= outer.nu; i++) spread = Math.max(spread, atRow(tipJ, i).distanceTo(tipC));
  assert.ok(spread > outer.width * 0.18, `瓣尖应有圆头过渡，散开 ${spread.toFixed(3)}`);
  assert.ok(tipC.distanceTo(atRow(Math.round(outer.nv * 0.48), Math.round(outer.nu / 2))) > outer.width * 0.8, '圆头应沿瓣长伸出，而不是齐口');
  assert.ok(inner.bend > outer.bend && inner.curl > 1, '内圈应收向花心，外圈向外打开');
  const il = petalCenterline(inner);
  let iMax = -Infinity;
  let iMin = Infinity;
  for (let i = 0; i < il.r.length; i++) {
    iMax = Math.max(iMax, il.r[i]);
    iMin = Math.min(iMin, il.r[i]);
  }
  assert.ok(iMin > 0.05, `内圈不应穿过花轴 min r ${iMin.toFixed(2)}`);
  assert.ok(il.r[il.r.length - 1] < iMax - 0.03, `内圈瓣尾应向花心收 tip ${il.r.at(-1).toFixed(2)} max ${iMax.toFixed(2)}`);
  assert.ok(il.a[il.a.length - 1] < inner.a0 - 0.45, '内圈末端转向花心');
  const ol = petalCenterline(outer);
  const droopDeg = (a) => (a - Math.PI / 2) * 180 / Math.PI;
  const tipDroop = droopDeg(ol.a[ol.a.length - 1]);
  const secondLine = petalCenterline(second);
  const secondDroop = droopDeg(secondLine.a[secondLine.a.length - 1]);
  assert.ok(tipDroop >= 0 && tipDroop <= 35, `最外轮末端下垂 ${tipDroop.toFixed(1)}°，应在 0–35°`);
  assert.ok(secondDroop >= 0 && secondDroop <= 35, `次外轮末端下垂 ${secondDroop.toFixed(1)}°，应在 0–35°`);
  assert.ok(ol.y[ol.y.length - 1] < outer.y0, '外圈瓣尖低于瓣根');
  for (const f of [0.5, 0.66]) {
    const mid = rayRecipe(f, still, 'high', 1);
    const ml = petalCenterline(mid);
    assert.ok(ml.y[ml.y.length - 1] > mid.y0, `f=${f} 中间轮应向上`);
    assert.ok(ml.r[ml.r.length - 1] > mid.r0 + 1.5, `f=${f} 中间轮应向外`);
    assert.ok(ml.a[ml.a.length - 1] < Math.PI / 2, `f=${f} 中间轮末端不应低于水平`);
  }
  // 14 轮沿平滑曲线排开。圆丘顶部可以略拱起，之后每轮只低一小步，不能再出 2 cm 以上的台阶。
  let prevTip = Infinity;
  let prevDrop = 0;
  for (let w = 0; w < 14; w++) {
    const f = w / 13;
    const o = rayRecipe(f, still, 'high', 1);
    const line = petalCenterline(o);
    const yTip = line.y[line.y.length - 1];
    if (w > 0) {
      const drop = prevTip - yTip;
      assert.ok(drop < 1.5, `f=${f.toFixed(3)} 落差 ${drop.toFixed(2)} cm，相邻轮不该出台阶`);
      if (f >= 0.4) assert.ok(drop > -0.05, `f=${f.toFixed(3)} 过了圆丘还应沿拱下降`);
      if (prevDrop > 0.2) assert.ok(drop < prevDrop * 2.2 + 0.15, `f=${f.toFixed(3)} 落差突然变大`);
      prevDrop = Math.max(drop, 0);
    }
    prevTip = yTip;
  }
  assert.ok(Math.abs(GOLDEN_ANGLE * 180 / Math.PI - 137.5) < 1e-9, '瓣根黄金角 137.5°');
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
    assert.ok(out.len > 5.4 && out.len < 7.2, `outer len ${out.len}`);
    assert.ok(inn.len > 2.2 && inn.len < 4.2, `inner len ${inn.len}`);
    assert.ok(out.len > inn.len);
  }
  assert.ok(aOut / n > aIn / n + 0.22, '外圈更平展');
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
  assert.ok(rel(lens) >= 0.25, `长度相对极差 ${rel(lens).toFixed(2)}，轮廓应参差`);
  assert.ok(rel(angs) > 0.12 && rel(angs) < 0.35, `角度相对极差 ${rel(angs).toFixed(2)}，要有参差但不能拧成束`);
    const stats = buildPlant(ID, 60, 3, '#ffd21a').userData.stats;
    assert.ok(stats.lenJitter.min >= 0.9 && stats.lenJitter.max <= 1.1);
    assert.ok(stats.lenJitter.max - stats.lenJitter.min >= 0.15);
    assert.ok(Math.abs(stats.angJitterDeg.min) <= 8 && Math.abs(stats.angJitterDeg.max) <= 8);
    assert.ok(stats.angJitterDeg.max - stats.angJitterDeg.min >= 10);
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
  const c = center.material.color;
  assert.ok(c.r > 0.7 && c.g > 0.6 && c.b < 0.4 && c.r > c.b + 0.35, `花心应偏黄、只带一点绿 ${c.r.toFixed(2)} ${c.g.toFixed(2)} ${c.b.toFixed(2)}`);
  assert.equal(new THREE.Color(PLANTS[ID].colors[0]).getHexString(), 'ffd21a');
  const petal = g.userData.accent[0].color;
  assert.equal(petal.getHexString(), 'ffd21a');
  const srgb = petal.clone().convertLinearToSRGB();
  assert.ok(srgb.r > 0.97 && srgb.g > 0.78 && srgb.g < 0.9 && srgb.b > 0.06 && srgb.b < 0.16 && srgb.r > srgb.g + 0.08, '默认花瓣是明亮柠檬金黄');
  assert.ok(g.userData.accent[0].sheen < 0.05, '高光丝光要压掉，避免发白');
  assert.ok(g.userData.accent[0].emissiveIntensity < 0.05, '自发光会把金黄洗成奶油色');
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

test('花托连续托住外圈瓣根，花心露出', () => {
  const g = buildPlant(ID, 60, 3, '#f6c400');
  const recept = g.children.find((m) => {
    if (!m.isMesh || m.material === g.userData.stemMat || m.material === g.userData.centerMat) return false;
    const p = m.geometry.attributes.position;
    let maxY = -Infinity;
    for (let i = 0; i < p.count; i++) maxY = Math.max(maxY, p.getY(i));
    return m.material.color.getHex() === 0x5d8644 && maxY > 5;
  });
  assert.ok(recept, '应有贯穿瓣根的长花托');
  const p = recept.geometry.attributes.position;
  const stem = g.children.find((m) => m.material === g.userData.stemMat);
  const sp = stem.geometry.attributes.position;
  let stemTop = -Infinity;
  for (let i = 0; i < sp.count; i++) stemTop = Math.max(stemTop, sp.getY(i));
  let minY = Infinity, maxY = -Infinity, minR = Infinity;
  for (let i = 0; i < p.count; i++) minY = Math.min(minY, p.getY(i));
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i));
    maxY = Math.max(maxY, y);
    if (y < minY + 0.12 && r > 0.1) minR = Math.min(minR, r);
  }
  assert.ok(maxY - stemTop >= rayRecipe(0, () => 0.5, 'high', 1).y0, '花托顶面应高于最内圈瓣根');
  assert.ok(Math.abs(minR - 0.22) < 0.02, `花托最低半径 ${minR.toFixed(3)} 应贴合茎顶`);
  for (const f of [0.7, 0.8, 0.9, 1]) {
    const y0 = stemTop + rayRecipe(f, () => 0.5, 'high', 1).y0;
    let rr = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y0) < 0.3) rr = Math.max(rr, Math.hypot(p.getX(i), p.getZ(i)));
    assert.ok(rr >= rayRecipe(f, () => 0.5, 'high', 1).r0, `f=${f} 花托半径 ${rr.toFixed(2)} 应覆盖瓣根`);
  }
  const eye = g.children.find((m) => m.isMesh && m.material === g.userData.centerMat);
  const eyeBox = new THREE.Box3().setFromObject(eye);
  assert.ok(eyeBox.max.y > stemTop + rayRecipe(0, () => 0.5, 'high', 1).y0 + 0.3, '花心应露在最内圈瓣根上方');
  assert.ok(eyeBox.getSize(new THREE.Vector3()).x >= 1, '花心直径至少 1 cm');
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

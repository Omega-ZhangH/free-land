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
    assert.ok(s.whorls >= 4 && s.whorls <= 8, `whorls ${s.whorls}`);
    assert.ok(s.petals >= 140 && s.petals < 420, `petals ${s.petals}`);
    assert.equal(s.outer, Math.round(s.inner * 1.5), `外两轮应更密 inner ${s.inner} outer ${s.outer}`);
    const lenRatio = s.outerLen / s.innerLen;
    assert.ok(lenRatio >= 2.5 && lenRatio <= 3.05, `外圈/内圈瓣长 ${lenRatio.toFixed(2)}，应在 2.5–3`);
    assert.ok(s.innerLen > 2.4 && s.innerLen < 3.3, `inner ${s.innerLen}`);
    assert.ok(s.outerLen > 7.1 && s.outerLen < 8.8, `outer ${s.outerLen}`);
    assert.equal(s.center, 1);
    assert.ok(s.leaves >= 3 && s.leaves <= 4, `leaves ${s.leaves}`);
    assert.ok(s.leafMin >= 6 && s.leafMax <= 8.2, `leaf ${s.leafMin}–${s.leafMax}`);
  }
});

test('侧面是一条连续的拱，花径仍是一朵切花的大小', () => {
  for (const seed of [1, 3, 7]) {
    const g = buildPlant(ID, 60, seed, '#f6a400');
    const box = new THREE.Box3().setFromBufferAttribute(petalMesh(g).geometry.attributes.position);
    const size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z);
    const ratio = size.y / d;
    assert.ok(d >= 12 && d <= 18.5, `seed ${seed} 花径 ${d.toFixed(2)}`);
    // 外轮和中间轮倾角贴在一起之后，拱是浅的，不再用中间轮竖起来凑 0.55。
    assert.ok(ratio >= 0.22 && ratio <= 0.58, `seed ${seed} 高/径 ${ratio.toFixed(3)}，应是一条连续的拱`);
  }
});

test('外圈是收尖的细管，外轮和中间轮倾角连续，花心内卷抱合', () => {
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
  assert.ok(outerW >= 1 / 26 && outerW <= 1 / 20, `外圈管径/瓣长 ${outerW.toFixed(3)}，应在 1/26–1/20`);
  assert.ok(innerW > outerW && innerW >= 1 / 18 && innerW <= 1 / 14, `内圈管应稍宽 ${innerW.toFixed(3)}`);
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
  const root = section(Math.max(1, Math.round(outer.nv * 0.06)));
  const belly = section(Math.round(outer.nv * 0.42));
  const neck = section(Math.round(outer.nv * 0.72));
  assert.ok(belly.width > root.width * 1.08, `中段应比根部略宽 root ${root.width.toFixed(3)} mid ${belly.width.toFixed(3)}`);
  assert.ok(belly.depth > belly.width && belly.width / belly.depth < 1.15, `瓣身应卷成管，宽/厚 ${(belly.width / belly.depth).toFixed(2)}`);
  assert.ok(neck.depth > neck.width && neck.width / neck.depth < 1.2, `收尖前仍是圆管，不摊成匙，宽/厚 ${(neck.width / neck.depth).toFixed(2)}`);
  assert.ok(neck.width < belly.width * 0.85, `末端应收尖 neck ${neck.width.toFixed(3)} mid ${belly.width.toFixed(3)}`);
  const tipJ = outer.nv;
  const tipC = atRow(tipJ, Math.round(outer.nu / 2));
  let spread = 0;
  for (let i = 0; i <= outer.nu; i++) spread = Math.max(spread, atRow(tipJ, i).distanceTo(tipC));
  assert.ok(spread > outer.width * 0.01 && spread < outer.width * 0.22, `瓣尖应收到小尖，散开 ${spread.toFixed(3)}`);
  assert.ok(tipC.distanceTo(atRow(Math.round(outer.nv * 0.42), Math.round(outer.nu / 2))) > outer.width * 0.8, '尖端应沿瓣长伸出，而不是齐口');
  const colsN = outer.nu + 1;
  const colorAt = (j, i) => {
    const c = geo.attributes.color.array;
    const k = (j * colsN + i) * 3;
    return { r: c[k], g: c[k + 1], b: c[k + 2] };
  };
  const crown = colorAt(Math.round(outer.nv * 0.42), Math.round(outer.nu / 2));
  const flank = colorAt(Math.round(outer.nv * 0.42), Math.round(outer.nu * 0.18));
  assert.ok(crown.g > 0.9, `管背应保持亮黄 ${crown.g.toFixed(2)}`);
  assert.ok(flank.g < crown.g * 0.72, `管侧和管底应更深 crown ${crown.g.toFixed(2)} flank ${flank.g.toFixed(2)}`);
  assert.ok(inner.bend > outer.bend && inner.curl > 1, '内圈应收向花心，外圈向外打开');
  const il = petalCenterline(inner);
  let iMax = -Infinity;
  let iMin = Infinity;
  for (let i = 0; i < il.r.length; i++) {
    iMax = Math.max(iMax, il.r[i]);
    iMin = Math.min(iMin, il.r[i]);
  }
  assert.ok(iMin > 0.05, `内圈不应穿过花轴 min r ${iMin.toFixed(2)}`);
  assert.ok(il.r[il.r.length - 1] < iMax - 0.15, `内圈瓣尾应向花心收 tip ${il.r.at(-1).toFixed(2)} max ${iMax.toFixed(2)}`);
  assert.ok(iMax > 1.5 && iMax < 2.3, `花心抱合的半径 ${iMax.toFixed(2)}，应约占花径的四分之一`);
  assert.ok(il.a[il.a.length - 1] < inner.a0 - 0.45, '内圈末端转向花心');
  const innGeo = tubePetal(inner);
  const innCol = innGeo.attributes.color.array;
  const innMid = Math.round(inner.nv * 0.35) * (inner.nu + 1) + Math.round(inner.nu / 2);
  assert.ok(innCol[innMid * 3] < innCol[innMid * 3 + 1] * 0.9, '花心短瓣应偏黄绿，而不是同一亮黄');
  const ol = petalCenterline(outer);
  const droopDeg = (a) => (a - Math.PI / 2) * 180 / Math.PI;
  const tipDroop = droopDeg(ol.a[ol.a.length - 1]);
  const secondLine = petalCenterline(second);
  const secondDroop = droopDeg(secondLine.a[secondLine.a.length - 1]);
  assert.ok(tipDroop >= 0 && tipDroop <= 35, `最外轮末端下垂 ${tipDroop.toFixed(1)}°，应在 0–35°`);
  assert.ok(secondDroop >= 0 && secondDroop <= 35, `次外轮末端下垂 ${secondDroop.toFixed(1)}°，应在 0–35°`);
  assert.ok(Math.abs(tipDroop - secondDroop) <= 10, `外两轮倾角差 ${Math.abs(tipDroop - secondDroop).toFixed(1)}°`);
  assert.ok(ol.y[ol.y.length - 1] < outer.y0, '外圈瓣尖低于瓣根');
  for (const f of [0.66, 0.76]) {
    const mid = rayRecipe(f, still, 'high', 1);
    const ml = petalCenterline(mid);
    const midDroop = droopDeg(ml.a[ml.a.length - 1]);
    assert.ok(Math.abs(tipDroop - midDroop) <= 10, `外轮和 f=${f} 倾角差 ${Math.abs(tipDroop - midDroop).toFixed(1)}°，应不超过 10°`);
    assert.ok(ml.r[ml.r.length - 1] > mid.r0 + 1.5, `f=${f} 中间轮应向外`);
    assert.ok(ol.r[ol.r.length - 1] + 0.15 > ml.r[ml.r.length - 1], `外轮应到达或超过 f=${f} 的半径`);
  }
  let prevMax = Infinity;
  let prevR = 0;
  for (const f of [0, 0.25, 0.5, 0.66, 0.76, 0.88, 1]) {
    const o = rayRecipe(f, still, 'high', 1);
    const line = petalCenterline(o);
    let maxY = -Infinity;
    let maxR = -Infinity;
    for (let i = 0; i < line.y.length; i++) {
      maxY = Math.max(maxY, line.y[i]);
      maxR = Math.max(maxR, line.r[i]);
    }
    assert.ok(maxY <= prevMax + 0.08, `f=${f} 拱顶不应再抬起来形成台阶`);
    if (f >= 0.5 && f <= 0.88) assert.ok(maxR > prevR - 0.05, `f=${f} 半径应继续向外`);
    prevMax = maxY;
    prevR = maxR;
  }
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
    assert.ok(out.len > 6.2 && out.len < 9.8, `outer len ${out.len}`);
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

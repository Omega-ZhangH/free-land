// 真 3D 黄蜘蛛菊（src/models3d/spiderChrysanthemum.js）：注册、三档面数、匙瓣、花径、换色。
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
    assert.ok(lenRatio >= 3.1 && lenRatio <= 4.3, `外圈/内圈瓣长 ${lenRatio.toFixed(2)}，花心应更短`);
    assert.ok(s.innerLen > 1.3 && s.innerLen < 2.1, `inner ${s.innerLen}`);
    assert.ok(s.outerLen > 5.3 && s.outerLen < 6.8, `outer ${s.outerLen}`);
    assert.equal(s.center, 1);
    assert.ok(s.leaves >= 3 && s.leaves <= 4, `leaves ${s.leaves}`);
    assert.ok(s.leafMin >= 6 && s.leafMax <= 8.2, `leaf ${s.leafMin}–${s.leafMax}`);
  }
});

test('侧面是张开的球：高约为花径的六成', () => {
  for (const seed of [1, 3, 7]) {
    const g = buildPlant(ID, 60, seed, '#f6a400');
    const petal = petalMesh(g);
    const box = new THREE.Box3().setFromBufferAttribute(petal.geometry.attributes.position);
    const size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z);
    const ratio = size.y / d;
    assert.ok(d >= 11.5 && d <= 14, `seed ${seed} 花径 ${d.toFixed(2)}`);
    assert.ok(ratio >= 0.6 && ratio <= 0.65, `seed ${seed} 高/径 ${ratio.toFixed(3)}，应在 0.6–0.65`);
    let recept = null;
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material === g.userData.stemMat || o.material === g.userData.accent[0] || o.material === g.userData.centerMat) return;
      if (o.material.color?.getHex?.() === 0x4e9a43) return;
      recept = o;
    });
    const rb = new THREE.Box3().setFromBufferAttribute(recept.geometry.attributes.position);
    const gap = box.min.y - rb.max.y;
    assert.ok(gap <= 0.15, `seed ${seed} 花底离花托 ${gap.toFixed(2)} cm，应连在花茎上`);
  }
});

test('外圈是弯匙，先上扒再下垂，花心短瓣内扣', () => {
  const still = () => 0.5;
  const outer = rayRecipe(1, still, 'high', 1);
  const inner = rayRecipe(0, still, 'high', 1);
  const lenRatio = outer.len / inner.len;
  assert.ok(lenRatio >= 3.1 && lenRatio <= 4.3, `外/内瓣长 ${lenRatio.toFixed(2)}`);
  const second = rayRecipe(0.88, still, 'high', 1);
  const secondRatio = second.len / inner.len;
  assert.ok(secondRatio >= 3.1 && secondRatio <= 4.3, `次外轮/内圈 ${secondRatio.toFixed(2)}`);
  const outerW = outer.width / outer.len;
  assert.ok(outerW >= 1 / 20 && outerW <= 1 / 12, `根径/瓣长 ${outerW.toFixed(3)}，应仍是细管`);
  assert.ok(outer.a0 < Math.PI / 2 - 0.15, `外圈根部应先向上 a0 ${outer.a0.toFixed(2)}`);
  const line = petalCenterline(outer);
  const n = line.a.length;
  assert.ok(line.r[n - 1] > line.r[0] + 3, '外圈应向外展开');
  let maxR = -Infinity;
  for (let i = 0; i < n; i++) maxR = Math.max(maxR, line.r[i]);
  assert.ok(line.r[n - 1] > maxR - 0.45, '外圈末端不应折回花心');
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
  const extents = (j) => {
    const pts = [];
    for (let i = 0; i <= outer.nu; i++) pts.push(atRow(j, i));
    let max = 0;
    let axis = null;
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const dist = pts[a].distanceTo(pts[b]);
        if (dist > max) {
          max = dist;
          axis = pts[b].clone().sub(pts[a]).normalize();
        }
      }
    }
    let depth = 0;
    const mid = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    for (const p of pts) {
      const v = p.clone().sub(mid);
      const along = axis.dot(v);
      depth = Math.max(depth, Math.sqrt(Math.max(0, v.lengthSq() - along * along)));
    }
    return { width: max, depth: depth * 2 };
  };
  const root = extents(Math.round(outer.nv * 0.25));
  const front = extents(Math.round(outer.nv * 0.82));
  const round = root.depth / root.width;
  assert.ok(round > 0.85 && round < 1.15, `前 60% 应是圆管，厚/宽 ${round.toFixed(2)}`);
  const flare = front.width / root.width;
  assert.ok(flare >= 1.6 && flare <= 2, `尖宽/根径 ${flare.toFixed(2)}，应在 1.6–2`);
  const flat = front.depth / front.width;
  assert.ok(flat > 0.28 && flat < 0.7, `匙应稍压扁，厚/宽 ${flat.toFixed(2)}`);
  assert.ok(Math.abs(line.a[n - 1] - line.a[0]) > 0.8, '瓣应沿长度弯曲，不是直棍');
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
  assert.ok(tipDroop >= 30 && tipDroop <= 75, `最外轮末端下垂 ${tipDroop.toFixed(1)}°，应明显下垂`);
  assert.ok(secondDroop >= 20 && secondDroop <= 75, `次外轮末端下垂 ${secondDroop.toFixed(1)}°`);
  let outerPeak = -Infinity;
  for (let i = 0; i < ol.y.length; i++) outerPeak = Math.max(outerPeak, ol.y[i]);
  assert.ok(outerPeak > outer.y0 + 0.35, '外圈中段先上扒');
  assert.ok(ol.y[ol.y.length - 1] < outerPeak - 0.35, '外圈末端再落下');
  const mid = rayRecipe(0.5, still, 'high', 1);
  const ml = petalCenterline(mid);
  assert.ok(ml.y[ml.y.length - 1] > mid.y0, '中间轮应向上');
  assert.ok(ml.r[ml.r.length - 1] > mid.r0 + 0.8, '中间轮应向外');
  assert.ok(ml.a[ml.a.length - 1] < Math.PI / 2, '中间轮末端还应在水平之上');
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
    assert.ok(out.len > 5.2 && out.len < 6.9, `outer len ${out.len}`);
    assert.ok(inn.len > 1.2 && inn.len < 2.1, `inner len ${inn.len}`);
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
  assert.ok(rel(lens) >= 0.16 && rel(lens) <= 0.24, `长度相对极差 ${rel(lens).toFixed(2)}，应约为 ±10%`);
  const angDeg = (Math.max(...angs) - Math.min(...angs)) * 180 / Math.PI;
  assert.ok(angDeg > 13 && angDeg < 17, `角度极差 ${angDeg.toFixed(1)}°，应约为 ±8°`);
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
  assert.equal(new THREE.Color(PLANTS[ID].colors[0]).getHexString(), 'f5c800');
  const petal = g.userData.accent[0].color;
  assert.equal(petal.getHexString(), 'f5c800');
  const srgb = petal.clone().convertLinearToSRGB();
  assert.ok(srgb.r > 0.93 && srgb.g > 0.74 && srgb.g < 0.84 && srgb.b < 0.04 && srgb.r > srgb.g + 0.12, '默认花瓣是饱和柠檬黄');
  assert.ok(Math.abs(g.userData.accent[0].roughness - 0.6) < 0.02, '粗糙度 0.6');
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

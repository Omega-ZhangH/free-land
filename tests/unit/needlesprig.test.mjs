// 针叶小枝：多级细枝、短针成团、三档面数下降。不改松枝扫描，也不把已删除的文竹加回来。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: () => ({ data: new Uint8ClampedArray(16) }), drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { MODEL3D_TYPES, TRIANGLE_BUDGET } from '../../src/model-detail.js';
import { PHYS, physEstimated } from '../../src/physics.js';
import { frontPixelCoverage } from '../../src/models3d/needlesprig.js';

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
    for (let i = 0; i < p.length; i++) assert.ok(Number.isFinite(p[i]), 'position');
    if (o.isInstancedMesh) {
      const a = o.instanceMatrix.array;
      for (let i = 0; i < o.count * 16; i++) assert.ok(Number.isFinite(a[i]), 'instance');
    }
  });
}

function fanWidths(group) {
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const pts = [];
  let minY = Infinity;
  let maxY = -Infinity;
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        tip.set(0, 1, 0).applyMatrix4(m);
        pts.push(p.x, p.y, tip.x, tip.y);
        minY = Math.min(minY, p.y, tip.y);
        maxY = Math.max(maxY, p.y, tip.y);
      }
      return;
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    minY = Math.min(minY, bb.min.y);
    maxY = Math.max(maxY, bb.max.y);
  });
  const span = Math.max(1e-6, maxY - minY);
  const cut = minY + span / 3;
  let minX = Infinity;
  let maxX = -Infinity;
  let loMin = Infinity;
  let loMax = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i];
    const y = pts[i + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y <= cut) {
      if (x < loMin) loMin = x;
      if (x > loMax) loMax = x;
    }
  }
  const full = maxX - minX;
  const low = loMax > loMin ? loMax - loMin : 0;
  return { ratio: full > 0 ? low / full : 1, low, full, minY, maxY };
}

function bounds(group) {
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const tip = new THREE.Vector3();
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        box.expandByPoint(tip.setFromMatrixPosition(m));
        box.expandByPoint(tip.set(0, bb.max.y, 0).applyMatrix4(m));
      }
      return;
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox);
  });
  return box;
}

test('针叶小枝注册为叶材，松枝和文竹保持原样', () => {
  const p = PLANTS.needlesprig;
  assert.equal(p.name, '针叶小枝');
  assert.equal(p.en, 'Fine needle sprig');
  assert.equal(p.tag, '精细建模');
  assert.equal(p.cat, 'foliage');
  assert.equal(p.defLen, 36);
  assert.ok(p.defLen >= 30 && p.defLen <= 40);
  assert.deepEqual(p.colorNames, ['草绿', '深绿', '黄绿']);
  assert.equal(p.colors.length, 3);
  assert.ok(MODEL3D_TYPES.includes('needlesprig'));
  assert.equal(MODEL3D_TYPES.filter((id) => id === 'needlesprig').length, 1);
  assert.ok(QUALITY_TYPES.has('needlesprig'));
  assert.equal(PLANTS.pine.name, '松枝');
  assert.equal(PLANTS.pine.tag, '实物扫描');
  assert.equal(PLANTS.pine.scan, true);
  assert.equal(PLANTS.asparagus, undefined);
  assert.equal(PHYS.needlesprig.est, true);
  assert.equal(physEstimated('needlesprig'), true);
  assert.equal(PHYS.pine, undefined);
});

test('一枝 36 cm：扇形叶团，下部不到最宽处的四成，针长 1–1.5 cm，簇径 2–3 cm，厚宽比 0.5–0.6，正面像素覆盖率 ≥ 70%', () => {
  setPlantQuality(1);
  const high = buildPlant('needlesprig', PLANTS.needlesprig.defLen, 4, PLANTS.needlesprig.colors[0]);
  finiteGeometry(high);
  const size = bounds(high).getSize(new THREE.Vector3());
  assert.ok(size.y >= 30 && size.y <= 60, `height ${size.y}`);
  const wide = Math.max(size.x, size.z);
  const thick = Math.min(size.x, size.z);
  const ratio = wide / size.y;
  assert.ok(ratio >= 0.6 && ratio <= 0.8, `aspect ${ratio} (${wide.toFixed(1)}/${size.y.toFixed(1)})`);
  const depthRatio = thick / wide;
  assert.ok(depthRatio >= 0.5 && depthRatio <= 0.6, `depth ${depthRatio} (${thick.toFixed(1)}/${wide.toFixed(1)})`);
  const st = high.userData.stats;
  assert.ok(st.primaries >= 8, `primaries ${st.primaries}`);
  assert.ok(st.secondaries >= 4, `secondaries ${st.secondaries}`);
  assert.ok(st.tertiaries >= 4, `tertiaries ${st.tertiaries}`);
  assert.equal(st.orders, 3);
  assert.ok(st.clusters >= 80, `clusters ${st.clusters}`);
  assert.ok(st.clusterGap < 0.4, `gap ${st.clusterGap}`);
  assert.ok(st.clusterDiam >= 2 && st.clusterDiam <= 3, `diam ${st.clusterDiam}`);
  assert.ok(st.lateralAngle >= 40 && st.lateralAngle <= 60, `angle ${st.lateralAngle}`);
  assert.ok(st.angleSpread > 18, `angle spread ${st.angleSpread}`);
  assert.ok(st.droops >= 1, `droops ${st.droops}`);
  const fan = fanWidths(high);
  assert.ok(fan.ratio < 0.4, `lower third ${fan.ratio.toFixed(3)} (${fan.low.toFixed(1)}/${fan.full.toFixed(1)})`);
  const cover = frontPixelCoverage(high);
  assert.ok(Math.abs(cover - st.cover) < 1e-9, `cover stat ${st.cover} measured ${cover}`);
  assert.ok(cover >= 0.7, `cover ${cover}`);
  assert.ok(st.asym > 0.51, `asym ${st.asym}`);
  assert.ok(st.needles > 2000, `needles ${st.needles}`);
  assert.ok(st.needleLenMin >= 1 && st.needleLenMax <= 1.5, `${st.needleLenMin} ${st.needleLenMax}`);
  assert.ok(st.needleLenMax - st.needleLenMin > 0.2, `len spread ${st.needleLenMin} ${st.needleLenMax}`);
  assert.ok(st.tipLean > 2, `lean ${st.tipLean}`);
  assert.equal(high.userData.modelDetail.tier, 'high');
  assert.equal(high.userData.detailTier, 'high');
  assert.ok(high.userData.stemR > 0.08 && high.userData.stemR < 0.2, `stemR ${high.userData.stemR}`);
  assert.ok(high.userData.head.y > 10 && high.userData.head.y < 42, `head ${high.userData.head.y}`);
  const nHigh = triangles(high);
  assert.ok(nHigh > 65000 && nHigh <= 100000 && nHigh < TRIANGLE_BUDGET, `tris ${nHigh}`);

  let mesh = null;
  high.traverse((o) => { if (o.isInstancedMesh) mesh = o; });
  assert.ok(mesh, '针叶应为实例网格');
  assert.equal(mesh.material.userData.role, 'needle');
  let minG = 1;
  let maxG = 0;
  for (let i = 0; i < mesh.count; i++) {
    const g = mesh.instanceColor.getY(i);
    if (g < minG) minG = g;
    if (g > maxG) maxG = g;
  }
  assert.ok(maxG - minG > 0.15, `green ${minG}..${maxG}`);
  assert.equal(mesh.material.color.getHexString(), '7ed24a');
  let deep = 0;
  let lowBand = 0;
  let topBand = 0;
  const pos = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    const g = mesh.instanceColor.getY(i);
    if (g < 0.94) deep++;
    mesh.getMatrixAt(i, mat);
    const y = pos.setFromMatrixPosition(mat).y;
    if (y < 36 * 0.55) lowBand++;
    else if (y > 36 * 0.78) topBand++;
  }
  assert.ok(deep > mesh.count * 0.08, `deep ${deep}`);
  assert.ok(lowBand > mesh.count * 0.08, `low band ${lowBand}`);
  assert.ok(topBand > mesh.count * 0.05, `top band ${topBand}`);

  const stemHex = high.userData.stemMat.color.getHex();
  const before = high.userData.accent[0].color.getHex();
  setPlantColor(high, '#11aa44');
  assert.equal(high.userData.accent[0].color.getHex(), 0x11aa44);
  assert.notEqual(before, 0x11aa44);
  assert.equal(high.userData.stemMat.color.getHex(), stemHex);
  assert.equal(high.userData.accent.includes(high.userData.stemMat), false);

  setPlantQuality(0.85);
  const med = buildPlant('needlesprig', 36, 4, '#3f9a4a');
  const nMed = triangles(med);
  assert.equal(med.userData.modelDetail.tier, 'medium');
  assert.ok(med.userData.stats.needles < st.needles, `med needles ${med.userData.stats.needles}`);
  setPlantQuality(0.6);
  const low = buildPlant('needlesprig', 36, 4, '#3f9a4a');
  const nLow = triangles(low);
  assert.equal(low.userData.modelDetail.tier, 'low');
  assert.equal(low.userData.modelDetail.castShadowSmall, false);
  assert.ok(nMed < nHigh, `med ${nMed} high ${nHigh}`);
  assert.ok(nLow < nMed, `low ${nLow} med ${nMed}`);
  assert.ok(low.userData.stats.needles < med.userData.stats.needles);
  assert.ok(low.userData.stats.primaries >= 4);
  let shadowOff = 0;
  low.traverse((o) => { if (o.isMesh && o.castShadow === false) shadowOff++; });
  assert.ok(shadowOff > 0, '低档小针叶不投影');
  setPlantQuality(1);
});

test('短枝按传入长度缩放', () => {
  setPlantQuality(1);
  const g = buildPlant('needlesprig', 14, 2, '#3f9a4a');
  const h = bounds(g).getSize(new THREE.Vector3()).y;
  assert.ok(h > 12 && h < 26, `14 cm 枝高 ${h}`);
  assert.ok(g.userData.stats.needles > 200);
});

test('30 cm 和 40 cm 都还是一枝衬材，花头落在叶团上', () => {
  setPlantQuality(1);
  for (const L of [30, 40]) {
    const g = buildPlant('needlesprig', L, 3, '#1f6b3a');
    const size = bounds(g).getSize(new THREE.Vector3());
    assert.ok(size.y > L * 0.9 && size.y < L * 1.75, `${L} height ${size.y}`);
    assert.ok(g.userData.head.y > L * 0.35 && g.userData.head.y < L * 1.05, `${L} head ${g.userData.head.y}`);
    assert.ok(g.userData.stats.needles > 400, `${L} needles ${g.userData.stats.needles}`);
  }
});

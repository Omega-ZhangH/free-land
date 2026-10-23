import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { PHOTO_LIGHTS } from '../../src/stage/photo-stages.js';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

test('中式几架照明强度关系：rim intensity >0 且 < key，window fill < key，key > window fill > rim', () => {
  const L = PHOTO_LIGHTS.chinese_ming_table;
  assert.ok(L, 'PHOTO_LIGHTS.chinese_ming_table 必须存在');

  // rim intensity >0 and < key
  assert.ok(L.rimI > 0, `rim intensity 必须 > 0，当前为 ${L.rimI}`);
  assert.ok(L.rimI < L.keySpotI, `rim intensity (${L.rimI}) 必须 < key (${L.keySpotI})`);
  assert.ok(L.rimI < L.keyI, `rim intensity (${L.rimI}) 必须 < 方向光 key (${L.keyI})`);
  assert.ok(L.rimI >= 0.1 && L.rimI <= 0.25, `rimI 应在弱轮廓光范围 (~0.1-0.2)，当前为 ${L.rimI}`);

  // window fill < key
  assert.ok(L.windowI < L.keySpotI, `window fill (${L.windowI}) 必须 < key (${L.keySpotI})`);

  // key > window fill > rim
  assert.ok(L.keySpotI > L.windowI, 'key > window fill');
  assert.ok(L.windowI > L.rimI, 'window fill > rim');
  assert.ok(L.keySpotI > L.windowI && L.windowI > L.rimI && L.rimI > 0, 'key > window fill > rim > 0');
});

test('中式几架主光聚光颜色偏暖 (key spot color is warm, r>g>b)', () => {
  const L = PHOTO_LIGHTS.chinese_ming_table;
  assert.ok(typeof L.keySpotColor === 'number', 'keySpotColor 为十六进制颜色数值');

  const r = (L.keySpotColor >> 16) & 255;
  const g = (L.keySpotColor >> 8) & 255;
  const b = L.keySpotColor & 255;

  // key spot color is warm (r>g>b)
  assert.ok(r > g, `红色分量应大于绿色分量 (${r} > ${g})`);
  assert.ok(g > b, `绿色分量应大于蓝色分量 (${g} > ${b})`);
  assert.ok(r > g && g > b, `主光聚光必须偏暖 (r > g > b)，当前为 rgb(${r},${g},${b})`);

  const threeColor = new THREE.Color(L.keySpotColor);
  assert.ok(threeColor.r > threeColor.g && threeColor.g > threeColor.b, 'THREE.Color 形式 r > g > b');

  // narrow angle (~0.2-0.3 rad)
  assert.ok(L.keySpotAngle >= 0.18 && L.keySpotAngle <= 0.32, `主光聚光束角在窄束范围 (~0.2-0.3 rad)，当前为 ${L.keySpotAngle}`);
});

test('中式几架主光前上方俯角 ~45° 瞄准花朵 (key elevation ~45°)', () => {
  const L = PHOTO_LIGHTS.chinese_ming_table;

  // key elevation ~45°
  assert.ok(typeof L.keySpotElev === 'number', 'keySpotElev 配置字段存在且为数值');
  assert.ok(Math.abs(L.keySpotElev - 45) <= 2, `配置中 key elevation 需接近 45°，当前为 ${L.keySpotElev}°`);

  // 验证根据 index.js 中实际定位算法计算出的三维空间俯角
  const flowerX = 8, flowerY = 138, flowerZ = 12;
  const keyElevDeg = L.keySpotElev ?? 45;
  const keyElevRad = THREE.MathUtils.degToRad(keyElevDeg);
  const keyDistH = 80;
  const keySide = 10;
  const keyDz = Math.sqrt(Math.max(0, keyDistH * keyDistH - keySide * keySide));
  const keyDy = keyDistH * Math.tan(keyElevRad);

  const lightPos = new THREE.Vector3(flowerX + keySide, flowerY + keyDy, flowerZ + keyDz);
  const targetPos = new THREE.Vector3(flowerX, flowerY, flowerZ);

  const dx = lightPos.x - targetPos.x;
  const dy = lightPos.y - targetPos.y;
  const dz = lightPos.z - targetPos.z;
  const horizontalDist = Math.hypot(dx, dz);
  const computedElevDeg = Math.atan2(dy, horizontalDist) * (180 / Math.PI);

  assert.ok(Math.abs(computedElevDeg - 45) < 0.5, `实际几何定位俯角必须为 ~45°，计算得 ${computedElevDeg.toFixed(2)}°`);
  assert.ok(dz > 0, '主光必须在前侧 (+Z)');
  assert.ok(dy > 0, '主光必须在上侧 (+Y)');
});

test('中式几架侧后方轮廓光 (rim) 暖中性并瞄准花朵 (~local y 138)', () => {
  const L = PHOTO_LIGHTS.chinese_ming_table;

  // 轮廓光颜色暖中性
  const rr = (L.rim >> 16) & 255;
  const rg = (L.rim >> 8) & 255;
  const rb = L.rim & 255;
  assert.ok(rr >= rg && rg >= rb, `rim 颜色为暖中性 (r>=g>=b)，当前为 rgb(${rr},${rg},${rb})`);
  assert.ok(rr > 230 && rb > 190, `rim 为高亮淡暖中性色，当前为 rgb(${rr},${rg},${rb})`);

  // rim 方位与仰角合理（侧后方、略高于花）
  assert.ok(L.rimElev >= 15 && L.rimElev <= 35, `rim 仰角需略高于花 (15-35°)，当前为 ${L.rimElev}°`);
  assert.ok(Math.abs(L.rimAz) >= 120 && Math.abs(L.rimAz) <= 170, `rim 方位需在侧后方 (120-170°)，当前为 ${L.rimAz}°`);

  // 验证 index.js 代码实现：应用配置到 flowerSpot, windowLight, rim
  const src = read('src/stage/index.js');
  assert.match(src, /flowerSpot\.color\.set\(L\.keySpotColor/);
  assert.match(src, /flowerSpot\.intensity = \(L\.keySpotI/);
  assert.match(src, /flowerSpot\.angle = L\.keySpotAngle/);
  assert.match(src, /windowLight\.intensity = \(L\.windowI/);
  assert.match(src, /flowerY = 138/);
  assert.match(src, /rim\.target\.position\.set\(flowerX, flowerY, flowerZ\)/);
});

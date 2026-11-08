// 参数化百合：开放度、错开、白粉黄、茎长 / 花头大小、作品字段、弯曲静止姿势不换缓冲。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlant, PLANTS, setPlantColor, setPlantQuality } from '../../src/plants.js';
import { buildManissaPlant } from '../../src/models3d/lilyManissa.js';
import { refreshParametricLily, syncLilyDeformRest } from '../../src/models3d/lilyParametric.js';
import { prepareDeform, applyDeform, Spine } from '../../src/physics.js';
import { validateWork } from '../../src/app/workformat.js';
import { modelDetail } from '../../src/model-detail.js';
import {
  LILY_OPEN_DEFAULT,
  LILY_REF_LEN,
  clampLilyOpen,
  flowerOpen,
  lilyOpenOf,
  lilyPhaseLabel,
  resolveLilyPalette,
  supportsLilyOpen,
} from '../../src/app/lily-open.js';

const ctx = { vessels: { bamboo: {} }, plants: PLANTS, templates: {}, lights: {} };

function disposePlant(g) {
  const n = { mesh: 0, geo: 0 };
  g.traverse(o => {
    if (!o.isMesh) return;
    n.mesh++;
    o.geometry.dispose();
    n.geo++;
  });
  for (const m of g.userData.accent || []) m.dispose();
  return n;
}

function petalMeshes(g, flower) {
  const out = [];
  g.traverse(o => {
    if (o.isMesh && o.userData.lilyRole === 'petal' && (flower == null || o.userData.flowerIndex === flower)) out.push(o);
  });
  return out;
}

function radialOf(g, flower) {
  const origin = g.userData.headPoints[flower].p;
  const axis = g.userData.lilyState.flowers[flower].axis;
  let max = 0;
  for (const mesh of petalMeshes(g, flower)) {
    const a = mesh.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) {
      const dx = a[i] - origin.x, dy = a[i + 1] - origin.y, dz = a[i + 2] - origin.z;
      const along = dx * axis.x + dy * axis.y + dz * axis.z;
      const rad = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
      if (rad > max) max = rad;
    }
  }
  return max;
}

function meanColor(g) {
  let r = 0, gc = 0, b = 0, n = 0;
  for (const mesh of petalMeshes(g)) {
    const c = mesh.geometry.attributes.color.array;
    for (let i = 0; i < c.length; i += 3) { r += c[i]; gc += c[i + 1]; b += c[i + 2]; n++; }
  }
  return { r: r / n, g: gc / n, b: b / n };
}

function stemTop(g) {
  let y = -Infinity;
  g.traverse(o => {
    if (!o.isMesh || o.userData.lilyRole !== 'stem') return;
    const a = o.geometry.attributes.position.array;
    for (let i = 1; i < a.length; i += 3) if (a[i] > y) y = a[i];
  });
  return y;
}

function triangles(g) {
  let n = 0;
  g.traverse(o => { if (o.isMesh) n += o.geometry.index.count / 3; });
  return n;
}

test('开放度钳制、阶段名、同枝错开', () => {
  assert.equal(clampLilyOpen(undefined), LILY_OPEN_DEFAULT);
  assert.equal(clampLilyOpen('nope'), LILY_OPEN_DEFAULT);
  assert.equal(clampLilyOpen(-1), 0);
  assert.equal(clampLilyOpen(2), 1);
  assert.equal(clampLilyOpen(0.626), 0.63);
  assert.equal(lilyPhaseLabel(0), '含苞');
  assert.equal(lilyPhaseLabel(0.19), '含苞');
  assert.equal(lilyPhaseLabel(0.2), '初开');
  assert.equal(lilyPhaseLabel(0.47), '初开');
  assert.equal(lilyPhaseLabel(0.48), '盛开');
  assert.equal(lilyPhaseLabel(0.77), '盛开');
  assert.equal(lilyPhaseLabel(0.78), '外卷');
  assert.equal(lilyPhaseLabel(1), '外卷');
  assert.equal(flowerOpen(0.35, 0), 0.35);
  assert.equal(flowerOpen(0.35, 0.44), 0);
  assert.ok(flowerOpen(1, 0.44) > flowerOpen(0.5, 0.44));
  assert.equal(lilyOpenOf({ type: 'rose', opening: 0 }), null);
  assert.equal(lilyOpenOf({ type: 'lily' }), LILY_OPEN_DEFAULT);
  assert.equal(lilyOpenOf({ type: 'lily', opening: 0 }), 0);
  assert.equal(supportsLilyOpen('manissa'), false);
  assert.equal(supportsLilyOpen('lily'), true);
  assert.equal(PLANTS.lily.defLen, LILY_REF_LEN);
});

test('白粉黄走样板调色，远处的自定义色保留', () => {
  assert.equal(resolveLilyPalette('#f7f5f2').kind, 'white');
  assert.equal(resolveLilyPalette('#F4B6C8').kind, 'pink');
  assert.equal(resolveLilyPalette('#f2c84a').kind, 'yellow');
  assert.equal(resolveLilyPalette('#f8f7ee').kind, 'white');
  assert.equal(resolveLilyPalette('').kind, 'yellow');
  const custom = resolveLilyPalette('#2244cc');
  assert.equal(custom.custom, true);
  assert.equal(custom.petal, '#2244cc');
});

test('含苞比盛开窄，同枝上部的花更晚张开', () => {
  const bud = buildPlant('lily', 48, 1, '#f7f5f2', 1, { opening: 0 });
  const full = buildPlant('lily', 48, 1, '#f7f5f2', 1, { opening: 1 });
  assert.ok(radialOf(full, 0) > radialOf(bud, 0) * 2.5, `${radialOf(full, 0)} vs ${radialOf(bud, 0)}`);
  const mid = buildPlant('lily', 48, 3, '#f7f5f2', 1, { opening: 0.35 });
  assert.ok(radialOf(mid, 0) > radialOf(mid, 3) * 1.8);
  assert.equal(mid.userData.stats.opens[3], 0);
  assert.ok(mid.userData.stats.opens[0] > 0.3);
  const hidden = [];
  mid.userData.lilyState.flowers[3].organs.forEach(o => { if (!o.mesh.visible) hidden.push(o); });
  assert.ok(hidden.length > 0, '含苞的花蕊应收起');
  assert.ok(mid.userData.lilyState.flowers[0].organs.some(o => o.mesh.visible));
});

test('重复设置开放度不换缓冲，弯曲静止姿势跟着花瓣走', () => {
  const g = buildPlant('lily', 48, 1, '#f7f5f2', 1, { opening: 0.62 });
  const mesh = petalMeshes(g, 0)[0];
  const pos = mesh.geometry.attributes.position.array;
  const meshesBefore = petalMeshes(g).length;
  assert.equal(refreshParametricLily(g, { opening: 0.62 }).pose, false);
  refreshParametricLily(g, { opening: 0 });
  refreshParametricLily(g, { opening: 1 });
  refreshParametricLily(g, { opening: 0.2 });
  assert.equal(mesh.geometry.attributes.position.array, pos);
  assert.equal(petalMeshes(g).length, meshesBefore);
  const budR = radialOf(g, 0);
  const def = prepareDeform(g);
  const rest = def.meshes.find(r => r.m === mesh).p0;
  assert.equal(rest[0], pos[0]);
  refreshParametricLily(g, { opening: 1 });
  assert.ok(radialOf(g, 0) > budR * 2);
  syncLilyDeformRest(g, def);
  assert.equal(def.meshes.find(r => r.m === mesh).p0[1], mesh.geometry.attributes.position.array[1]);
  applyDeform(def, new Spine(48, 0.2, 0.1, def.ymax + 1), 0.4);
  assert.notEqual(mesh.geometry.attributes.position.array[1], def.meshes.find(r => r.m === mesh).p0[1]);
  assert.ok(def.ymax > 48);
});

test('参考长度保持样板比例；加长茎不放大花头，缩短整枝缩小', () => {
  const ref = buildPlant('lily', 48, 1, '#f7f5f2', 1, { opening: 1 });
  const long = buildPlant('lily', 96, 1, '#f7f5f2', 1, { opening: 1 });
  const short = buildPlant('lily', 24, 1, '#f7f5f2', 1, { opening: 1 });
  const rr = radialOf(ref, 0), rl = radialOf(long, 0), rs = radialOf(short, 0);
  assert.ok(Math.abs(rl - rr) / rr < 0.05, `long ${rl} ref ${rr}`);
  assert.ok(rs < rr * 0.6, `short ${rs} ref ${rr}`);
  assert.ok(stemTop(ref) > 46 && stemTop(ref) < 52, String(stemTop(ref)));
  assert.ok(stemTop(long) > 90, String(stemTop(long)));
  assert.ok(stemTop(short) < 28, String(stemTop(short)));
  assert.ok(ref.userData.head.y > ref.userData.lilyState.length * 0.9);
  assert.ok(ref.userData.head.z > 0 || ref.userData.headPoints[0].p.z !== 0);
});

test('花头缩放只放大花，不把茎一起放大', () => {
  const a = buildPlant('lily', 48, 1, '#f4b6c8', 1, { opening: 0.8 });
  const b = buildPlant('lily', 48, 1, '#f4b6c8', 1.6, { opening: 0.8 });
  assert.ok(b.userData.headR > a.userData.headR * 1.4);
  assert.ok(Math.abs(b.userData.stemR - a.userData.stemR) < 1e-6);
  a.traverse(o => { if (o.isMesh) assert.equal(o.parent, a); });
});

test('三档画质三角形低于原百合预算，网格可以直接挂到根上', () => {
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    const g = buildPlant('lily', 48, 1, '#f7f5f2');
    const count = triangles(g);
    assert.ok(count < 40000, `${q} ${count}`);
    assert.ok(count > 4000, String(count));
    g.traverse(o => {
      if (!o.isMesh) return;
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    });
  }
  setPlantQuality(1);
});

test('白粉黄顶点色分开，自定义蓝不会被收成黄色', () => {
  const white = meanColor(buildPlant('lily', 48, 1, '#f7f5f2', 1, { opening: 1 }));
  const pink = meanColor(buildPlant('lily', 48, 1, '#f4b6c8', 1, { opening: 1 }));
  const yellow = meanColor(buildPlant('lily', 48, 1, '#f2c84a', 1, { opening: 1 }));
  assert.ok(yellow.b < pink.b, `yellow b ${yellow.b} pink b ${pink.b}`);
  assert.ok(white.r > yellow.r - 0.05 && white.g > pink.g);
  const blue = buildPlant('lily', 48, 1, '#2244cc', 1, { opening: 1 });
  const mb = meanColor(blue);
  assert.ok(mb.b > mb.r, `custom blue r ${mb.r} b ${mb.b}`);
  const buf = petalMeshes(blue, 0)[0].geometry.attributes.color.array;
  setPlantColor(blue, '#f7f5f2');
  assert.equal(petalMeshes(blue, 0)[0].geometry.attributes.color.array, buf);
  assert.ok(meanColor(blue).r > mb.r);
});

test('作品里的开放度只保留给百合，旧数据缺字段就用默认', () => {
  const w = validateWork({ vessel: 'bamboo', stems: [
    { type: 'lily', opening: 0, color: '#f7f5f2' },
    { type: 'lily', opening: 1.4 },
    { type: 'lily', opening: 'nope' },
    { type: 'rose', opening: 0.2, color: '#9e1b2c' },
    { type: 'manissa', opening: 0.1 },
  ] }, ctx);
  assert.equal(w.stems[0].opening, 0);
  assert.equal(w.stems[1].opening, 1);
  assert.equal(w.stems[2].opening, undefined);
  assert.equal(lilyOpenOf(w.stems[2]), LILY_OPEN_DEFAULT);
  assert.equal(w.stems[3].opening, undefined);
  assert.equal(w.stems[4].opening, undefined);
});

test('品种百合和玫瑰仍按原来的模型构建', () => {
  const rose = buildPlant('rose', 40, 2, '#9e1b2c');
  assert.equal(rose.userData.lilyParametric, undefined);
  const manissa = buildManissaPlant('manissa', 48, 1, '#d9b40a', modelDetail(1));
  assert.equal(manissa.userData.lilyParametric, undefined);
  assert.ok(manissa.userData.stats.open >= 1);
  const disposed = disposePlant(buildPlant('lily', 48, 1, '#f7f5f2'));
  assert.ok(disposed.mesh > 20);
  const again = buildPlant('lily', 48, 1, '#f7f5f2', 1, { opening: 0.1 });
  assert.equal(again.userData.lilyState.opening, 0.1);
  disposePlant(again);
});

// 绿色针菊（src/models3d/needleChrysanthemum.js）：注册、三档面数、花径、针瓣、直茎、深裂互生叶、换色。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { MODEL3D_TYPES } from '../../src/model-detail.js';
import { PHYS } from '../../src/physics.js';

const ID = 'needle_chrysanthemum';
const COLORS = PLANTS[ID].colors;

function triangles(group) {
  let n = 0;
  group.traverse((o) => {
    if (o.isMesh) n += o.geometry.index.count / 3;
  });
  return n;
}

function maxY(group) {
  let y = -Infinity;
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    y = Math.max(y, o.geometry.boundingBox.max.y);
  });
  return y;
}

function petalSamples(group) {
  const mat = group.userData.accent[0];
  let mesh = null;
  group.traverse((o) => {
    if (o.isMesh && o.material === mat) mesh = o;
  });
  const uv = mesh.geometry.attributes.uv;
  const col = mesh.geometry.attributes.color;
  const pos = mesh.geometry.attributes.position;
  let baseR = 0, baseB = 0, tipR = 0, tipB = 0, nb = 0, nt = 0, maxR = 0, minY = Infinity, maxYv = -Infinity;
  for (let i = 0; i < pos.count; i += 3) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    maxR = Math.max(maxR, Math.hypot(x, z));
    minY = Math.min(minY, y);
    maxYv = Math.max(maxYv, y);
    const v = uv.getY(i);
    if (v < 0.12) { baseR += col.getX(i); baseB += col.getZ(i); nb++; }
    else if (v > 0.9) { tipR += col.getX(i); tipB += col.getZ(i); nt++; }
  }
  return {
    baseR: baseR / nb, baseB: baseB / nb, tipR: tipR / nt, tipB: tipB / nt,
    diameter: maxR * 2, span: maxYv - minY,
  };
}

function withQuality(q, fn) {
  setPlantQuality(q);
  try { return fn(); } finally { setPlantQuality(1); }
}

test('绿色针菊登记为精细主花，并走画质分档', () => {
  const p = PLANTS[ID];
  assert.equal(p.name, '绿色针菊');
  assert.equal(p.tag, '精细建模');
  assert.equal(p.cat, 'main');
  assert.equal(p.defLen, 55);
  assert.deepEqual(p.colors, ['#c3dc55', '#9ecf78', '#e3ef86', '#7fb56a']);
  assert.ok(MODEL3D_TYPES.includes(ID));
  assert.ok(QUALITY_TYPES.has(ID));
  assert.equal(PHYS[ID].est, true);
  const g = buildPlant(ID, 55, 3, COLORS[0]);
  assert.equal(g.userData.type, ID);
  assert.equal(g.userData.modelDetail.tier, 'high');
  assert.equal(g.userData.stats.heads, 1);
});

test('多个种子都能构建：顶点有限、网格挂在根上、几百根针瓣、直茎、互生叶', () => {
  for (const seed of [1, 2, 5, 9]) {
    const g = buildPlant(ID, 55, seed, COLORS[seed % COLORS.length]);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      const arr = o.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i++) assert.ok(Number.isFinite(arr[i]), `seed ${seed}`);
    });
    const s = g.userData.stats;
    assert.equal(s.petals, 960, `petals ${s.petals}`);
    assert.ok(s.leaves >= 5, `leaves ${s.leaves}`);
    assert.ok(s.bracts >= 20, `bracts ${s.bracts}`);
    assert.ok(s.stemLean < 0.35, `stemLean ${s.stemLean}`);
    assert.ok(s.diameter >= 8 && s.diameter <= 12, `diameter ${s.diameter}`);
    assert.ok(s.petalSpan > s.diameter * 0.5 && s.petalSpan < s.diameter * 0.85, `span ${s.petalSpan} dia ${s.diameter}`);
    assert.ok(s.peakR < s.diameter * 0.12, `peakR ${s.peakR} dia ${s.diameter}`);
    assert.equal(s.dome, true);
    assert.ok(s.lenRatio > 1.03 && s.lenRatio < 1.2, `lenRatio ${s.lenRatio}`);
    assert.ok(s.maxLen / s.diameter <= 0.45, `len/dia ${s.maxLen / s.diameter}`);
    assert.ok(s.centerElev < 0.4, `centerElev ${s.centerElev}`);
    assert.ok(s.midElev > 0.55 && s.midElev < 1.05, `midElev ${s.midElev}`);
    assert.ok(s.outerElev > 1.45, `outerElev ${s.outerElev}`);
    assert.ok(s.minY < -0.3 && s.minY > -1.4, `underside ${s.minY}`);
    assert.ok(s.claspFrac > 0.7, `clasp ${s.claspFrac}`);
    assert.ok(s.hookFrac > 0.8, `hook ${s.hookFrac}`);
    assert.ok(s.maxTurn < 36, `turn ${s.maxTurn}`);
    assert.equal(s.lengthMonotone, true);
    assert.ok(s.centerTubeR > 0.09 && s.centerTubeR < 0.15, `center tube ${s.centerTubeR}`);
    assert.ok(s.tubeAspect > 0.85 && s.tubeAspect < 1.2, `tube ${s.tubeAspect}`);
    for (let i = 1; i < s.leafYaws.length; i++) {
      let d = Math.abs(s.leafYaws[i] - s.leafYaws[i - 1]);
      d = Math.min(d, Math.PI * 2 - d);
      assert.ok(d > 1.8 && d < 3.0, `phyllotaxy ${d}`);
    }
  }
});

test('三档三角形递减，针瓣数随档下降，低档小件不投影', () => {
  const rows = [1, 0.85, 0.6].map((q) => withQuality(q, () => {
    const g = buildPlant(ID, 55, 3, COLORS[0]);
    return { tris: triangles(g), petals: g.userData.stats.petals, tier: g.userData.modelDetail.tier, shadow: g.userData.modelDetail.castShadowSmall };
  }));
  const [high, medium, low] = rows;
  assert.equal(high.tier, 'high');
  assert.equal(medium.tier, 'medium');
  assert.equal(low.tier, 'low');
  assert.equal(high.petals, 960);
  assert.equal(medium.petals, 640);
  assert.equal(low.petals, 360);
  assert.ok(high.tris > medium.tris && medium.tris > low.tris, rows.map((r) => r.tris).join(' / '));
  assert.ok(high.tris < 190000, `high ${high.tris}`);
  assert.ok(low.tris < 55000, `low ${low.tris}`);
  assert.equal(low.shadow, false);
  withQuality(0.6, () => {
    const g = buildPlant(ID, 55, 3, COLORS[0]);
    let off = 0;
    g.traverse((o) => { if (o.isMesh && !o.castShadow) off++; });
    assert.ok(off > 0);
  });
});

test('花径 8–12 cm，瓣基偏青绿、瓣端偏黄绿', () => {
  const g = buildPlant(ID, 55, 4, COLORS[0]);
  const s = petalSamples(g);
  assert.ok(s.diameter >= 8 && s.diameter <= 12, `diameter ${s.diameter}`);
  assert.ok(s.tipR > s.baseR, `tipR ${s.tipR} baseR ${s.baseR}`);
  assert.ok(s.baseB > s.tipB + 0.12, `baseB ${s.baseB} tipB ${s.tipB}`);
  const m = g.userData.accent[0];
  assert.ok(m.sheen >= 0.5);
  assert.ok(m.roughness < 0.5);
});

test('四种绿色都能切换，茎色不动；花头缩放只放大 headR；高度跟随枝长', () => {
  const g = buildPlant(ID, 55, 3, COLORS[0]);
  const stemHex = g.userData.stemMat.color.getHex();
  for (const c of COLORS) {
    setPlantColor(g, c);
    const m = g.userData.accent[0];
    assert.equal('#' + m.color.getHexString(), c);
    assert.equal('#' + m.emissive.getHexString(), c);
    assert.ok(m.emissiveIntensity < 0.1);
    assert.equal(g.userData.stemMat.color.getHex(), stemHex);
  }
  const a = buildPlant(ID, 55, 3, COLORS[0], 1);
  const b = buildPlant(ID, 55, 3, COLORS[0], 1.5);
  assert.ok(b.userData.headR > a.userData.headR * 1.3, `${a.userData.headR} ${b.userData.headR}`);
  for (const L of [36, 55, 70]) {
    const y = maxY(buildPlant(ID, L, 3, COLORS[0]));
    assert.ok(y >= L - 3 && y <= L + 8, `L ${L} maxY ${y}`);
  }
});

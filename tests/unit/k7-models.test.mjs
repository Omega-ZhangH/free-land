// K7 瑞云殿：白、粉两款精细模型。不改已有小菊 / 乒乓菊 / 扫描菊。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANTS, buildPlant, setPlantColor } from '../../src/plants.js';
import { buildRuiyundianPlant } from '../../src/models3d/chrysRuiyundian.js';
import { modelDetail, TRIANGLE_BUDGET, MODEL3D_TYPES } from '../../src/model-detail.js';
import { PHYS, physEstimated, prepareDeform, applyDeform, Spine } from '../../src/physics.js';
import { libraryItems } from '../../src/app/library-groups.js';
import { flowerVisible, setFlowerData } from '../../src/shop.js';

setFlowerData(JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8')));

const IDS = ['ruiyundian_white', 'ruiyundian_pink'];
const DISC = { ruiyundian_white: 0xb4d24e, ruiyundian_pink: 0xd4de78 };

const tris = g => {
  let n = 0;
  g.traverse(o => {
    if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return n;
};

function petalMesh(g) {
  let mesh = null;
  g.traverse(o => { if (o.isMesh && o.material?.userData?.role === 'petal') mesh = o; });
  return mesh;
}

function petalExtent(g) {
  const head = g.userData.head;
  const pos = petalMesh(g).geometry.attributes.position;
  let rDome = 0, drop = 0, rise = -Infinity, eye = 0, nan = 0, waist = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (!Number.isFinite(x + y + z)) nan++;
    const r = Math.hypot(x - head.x, z - head.z);
    const dy = y - head.y;
    if (dy > -1.5) rDome = Math.max(rDome, r);
    drop = Math.max(drop, -dy);
    rise = Math.max(rise, dy);
    if (dy < -0.4 && dy > -2.2) waist = Math.max(waist, r);
    // 花盘高度的中心柱要空着，正面才露得出黄绿花心。
    if (r < 0.7 && dy > -0.15 && dy < 2.4) eye++;
  }
  const diameter = rDome * 2;
  let apexR = Infinity, outerHigh = -Infinity, skirt = 0;
  const skirtY = head.y - diameter * 0.45;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const r = Math.hypot(pos.getX(i) - head.x, pos.getZ(i) - head.z);
    const dy = y - head.y;
    if (dy > rise - 1.2) apexR = Math.min(apexR, r);
    if (r > rDome * 0.62) outerHigh = Math.max(outerHigh, dy);
    if (y < skirtY) skirt++;
  }
  const cover = coverOf(pos, head, diameter, rise);
  const shape = silhouetteOf(pos, head);
  return {
    diameter, drop, rise, eye, nan, apexR, outerHigh, waist,
    skirtFrac: skirt / pos.count, cover, ...shape,
  };
}

// 只看穹顶。裙边本来参差，不拿来判环带或缺口。
function silhouetteOf(pos, head) {
  const step = 0.4;
  const y0 = 0.4;
  const bins = Math.round(6.4 / step);
  const maxR = new Array(bins).fill(0);
  const cnt = new Array(bins).fill(0);
  const A = 24;
  const az = new Array(A).fill(0);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) - head.x;
    const y = pos.getY(i) - head.y;
    const z = pos.getZ(i) - head.z;
    const r = Math.hypot(x, z);
    const b = Math.floor((y - y0) / step);
    if (b >= 0 && b < bins) {
      maxR[b] = Math.max(maxR[b], r);
      cnt[b]++;
    }
    if (y >= 0.6 && y <= 3.4) {
      let th = Math.atan2(z, x);
      if (th < 0) th += Math.PI * 2;
      const k = Math.min(A - 1, (th / (Math.PI * 2) * A) | 0);
      az[k] = Math.max(az[k], r);
    }
  }
  let maxJump = 0;
  for (let b = 1; b < bins; b++) {
    if (!cnt[b] || !cnt[b - 1]) continue;
    maxJump = Math.max(maxJump, Math.abs(maxR[b] - maxR[b - 1]));
  }
  const present = az.filter(v => v > 0);
  return { maxJump, azRatio: Math.min(...present) / Math.max(...present) };
}

// 穹顶正视 / 侧视。内核应被管瓣盖住，裙边的空隙不计入。
function coverOf(pos, head, diameter, rise) {
  const N = 56;
  const rad = diameter * 0.5;
  const cy = rise * 0.35;
  const stamp = 0.45 / (rad * 2) * N;
  const grids = [new Uint8Array(N * N), new Uint8Array(N * N)];
  const sr = Math.ceil(stamp);
  for (let i = 0; i < pos.count; i += 2) {
    const x = pos.getX(i) - head.x;
    const y = pos.getY(i) - head.y;
    const z = pos.getZ(i) - head.z;
    if (y < -0.4) continue;
    const coords = [x, z];
    for (let g = 0; g < 2; g++) {
      const cx = (coords[g] / (rad * 2) + 0.5) * N;
      const py = ((y - cy) / (rad * 2) + 0.5) * N;
      const x0 = Math.max(0, Math.floor(cx - sr));
      const x1 = Math.min(N - 1, Math.ceil(cx + sr));
      const y0 = Math.max(0, Math.floor(py - sr));
      const y1 = Math.min(N - 1, Math.ceil(py + sr));
      for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
        if ((ix - cx) ** 2 + (iy - py) ** 2 <= stamp * stamp) grids[g][iy * N + ix] = 1;
      }
    }
  }
  const out = [];
  for (const grid of grids) {
    let inside = 0, hit = 0;
    const r2 = (N * 0.3) ** 2;
    const c = (N - 1) / 2;
    for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
      if ((ix - c) ** 2 + (iy - c) ** 2 > r2) continue;
      inside++;
      if (grid[iy * N + ix]) hit++;
    }
    out.push(hit / inside);
  }
  return out;
}

function colorSpan(g) {
  const col = petalMesh(g).geometry.attributes.color;
  let g0 = Infinity, g1 = -Infinity;
  for (let i = 0; i < col.count; i++) {
    const v = col.getY(i);
    if (v < g0) g0 = v;
    if (v > g1) g1 = v;
  }
  return g1 - g0;
}

test('K7 两个 id 登记为精细建模主花，能选，不进练习随机池', () => {
  for (const id of IDS) {
    const p = PLANTS[id];
    assert.ok(p, id);
    assert.equal(p.tag, '精细建模');
    assert.equal(p.cat, 'main');
    assert.equal(p.sample3d, true);
    assert.equal(p.defLen, 70);
    assert.equal(flowerVisible(id, PLANTS), true);
    assert.equal(p.thumb, `thumbs/${id}.png`);
  }
  assert.equal(PLANTS.ruiyundian_white.name, '瑞云殿（白）');
  assert.equal(PLANTS.ruiyundian_pink.name, '瑞云殿（粉）');
  assert.ok(!MODEL3D_TYPES.includes('ruiyundian_white') && !MODEL3D_TYPES.includes('ruiyundian_pink'));
});

test('K7 两款在主花里能单独选，不进菊组，乒乓菊仍是单张', () => {
  const items = libraryItems(PLANTS, 'main');
  assert.ok(!items.some(i => i.kind === 'group' && i.id === 'chrys'));
  for (const id of IDS) assert.ok(items.some(i => i.kind === 'single' && i.id === id), id);
  assert.ok(items.some(i => i.kind === 'single' && i.id === 'pompon'));
});

test('K7 不覆盖程序小菊、扫描小菊、乒乓菊', () => {
  assert.equal(PLANTS.chrysanthemum.tag, '程序建模');
  assert.equal(PLANTS.cindicum.tag, '实物扫描');
  assert.equal(PLANTS.pompon.tag, '实物扫描');
});

test('K7 能构建，花径、下垂和花心符合匙管大菊', () => {
  for (const id of IDS) {
    const g = buildPlant(id, 70, 4);
    assert.equal(g.userData.type, id);
    assert.equal(g.userData.detailTier, 'high');
    assert.ok(g.userData.head && g.userData.stemMat && g.userData.accent?.length >= 1);
    assert.equal(g.userData.accent[0].userData.role, 'petal');
    const ext = petalExtent(g);
    assert.equal(ext.nan, 0);
    assert.ok(ext.diameter >= 15 && ext.diameter <= 21, `${id} diameter ${ext.diameter}`);
    assert.ok(ext.rise / ext.diameter >= 0.38 && ext.rise / ext.diameter <= 0.58, `${id} 穹顶高/径 ${ext.rise / ext.diameter}`);
    assert.ok(ext.drop > ext.diameter * 0.7, `${id} 裙边太短 drop ${ext.drop} d ${ext.diameter}`);
    assert.ok(ext.drop < ext.diameter * 1.45, `${id} 裙边过长 drop ${ext.drop}`);
    assert.ok(ext.waist > ext.diameter * 0.35, `${id} 中腰空了 waist ${ext.waist}`);
    assert.ok(ext.skirtFrac > 0.05, `${id} 裙边占比 ${ext.skirtFrac}`);
    assert.equal(ext.eye, 0, `${id} 花心被瓣挡住`);
    assert.ok(ext.apexR < 2.2, `${id} 穹顶中心仍空 apexR ${ext.apexR}`);
    assert.ok(ext.outerHigh < ext.rise * 0.92, `${id} 外圈过高 outer ${ext.outerHigh} rise ${ext.rise}`);
    assert.ok(Math.min(...ext.cover) >= 0.78, `${id} 穹顶没盖住 ${ext.cover}`);
    assert.ok(ext.maxJump < 0.7, `${id} 穹顶有环带台阶 jump ${ext.maxJump}`);
    assert.ok(ext.azRatio > 0.85, `${id} 侧面有缺口 az ${ext.azRatio}`);
    assert.ok(g.userData.stats.petals >= 160, `${id} petals ${g.userData.stats.petals}`);
    assert.ok(g.userData.stats.droop >= 36 && g.userData.stats.droop <= 60, `${id} droop ${g.userData.stats.droop}`);
    assert.ok(g.userData.stats.longPetals >= 10, `${id} long ${g.userData.stats.longPetals}`);
    assert.equal(g.userData.stats.leaves, 6);
    assert.ok(g.userData.stats.topLeafGap >= 2 && g.userData.stats.topLeafGap <= 6, `${id} topLeaf ${g.userData.stats.topLeafGap}`);
    const count = tris(g);
    assert.ok(count > 15000 && count < 120000 && count < TRIANGLE_BUDGET, String(count));
  }
});

test('K7 画质分档：低 < 中 < 高，低档小叶和苞片不投影', () => {
  for (const id of IDS) {
    const counts = ['high', 'medium', 'low'].map(tier => {
      const q = tier === 'high' ? 1 : tier === 'medium' ? 0.85 : 0.6;
      const g = buildRuiyundianPlant(id, 70, 4, null, modelDetail(q));
      assert.equal(g.userData.detailTier, tier);
      return tris(g);
    });
    assert.ok(counts[2] < counts[1] && counts[1] < counts[0], `${id} ${counts}`);
  }
  const low = buildRuiyundianPlant('ruiyundian_pink', 70, 4, null, modelDetail(0.6));
  const off = [];
  low.traverse(o => { if (o.isMesh && o.castShadow === false) off.push(o); });
  assert.ok(off.length >= 1);
  assert.equal(low.userData.stats.leaves, 3);
  const mid = buildRuiyundianPlant('ruiyundian_pink', 70, 5, null, modelDetail(0.85));
  assert.equal(mid.userData.stats.leaves, 5);
});

test('K7 换色改花瓣，花心和茎保持原色，两枝互不影响', () => {
  const a = buildPlant('ruiyundian_white', 70, 2);
  const b = buildPlant('ruiyundian_white', 70, 3);
  const stem = a.userData.stemMat.color.getHex();
  const discA = a.userData.accent.find(m => m.userData?.part === 'disc');
  const discB = b.userData.accent.find(m => m.userData?.part === 'disc');
  assert.equal(discA.color.getHex(), DISC.ruiyundian_white);
  setPlantColor(a, '#ff00aa');
  assert.equal(a.userData.accent[0].color.getHex(), 0xff00aa);
  assert.equal(discA.color.getHex(), DISC.ruiyundian_white);
  assert.equal(a.userData.stemMat.color.getHex(), stem);
  assert.notEqual(b.userData.accent[0].color.getHex(), 0xff00aa);
  assert.equal(discB.color.getHex(), DISC.ruiyundian_white);
  const pink = buildPlant('ruiyundian_pink', 70, 2);
  const discP = pink.userData.accent.find(m => m.userData?.part === 'disc');
  assert.equal(discP.color.getHex(), DISC.ruiyundian_pink);
  setPlantColor(pink, '#2244ff');
  assert.equal(pink.userData.accent[0].color.getHex(), 0x2244ff);
  assert.equal(discP.color.getHex(), DISC.ruiyundian_pink);
  assert.ok(colorSpan(pink) > colorSpan(buildPlant('ruiyundian_white', 70, 2)) + 0.15);
  assert.ok(a.userData.accent[0].sheen > pink.userData.accent[0].sheen);
});

test('K7 花头缩放不抛错，物理弯曲能带动茎', () => {
  const g = buildPlant('ruiyundian_white', 70, 4, '#fbfaf7', 1.5);
  assert.ok(g.userData.headR > 12, String(g.userData.headR));
  assert.equal(g.userData.headScale, 1.5);
  for (const id of IDS) {
    assert.equal(PHYS[id].est, true);
    assert.equal(physEstimated(id), true);
  }
  const stem = buildPlant('ruiyundian_pink', 70, 4);
  const def = prepareDeform(stem);
  const spine = new Spine(70, 0.6, 0.15, def.ymax);
  applyDeform(def, spine, 0);
  let moved = 0;
  stem.traverse(o => {
    if (!o.isMesh || o.material?.userData?.role === 'petal') return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 40) if (Math.abs(p.getZ(i)) > 0.4 && p.getY(i) > 10 && p.getY(i) < 60) moved++;
  });
  assert.ok(moved > 0, '茎应被 Spine 弯出中轴');
});

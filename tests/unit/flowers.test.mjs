// 移植自 agent bc-1a982318 的 tests/flowers.test.js（v3 修订）。宿主里 PLANTS 已并入新花材，原「不覆盖原有键」改查 BASE_PLANTS；
// 原有花材的构建改用 buildBasePlant（宿主 buildPlant 会把花头压平给形变用）。textures.js 需要的 DOM 用最小垫片。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
  FLOWERS, ROSE_PALETTE, buildFlower, setHeadScale, setHeadColor, serializeStem, applyStemState,
  disposeFlower, countTriangles, setFlowerQuality, adaptLegacyPlant, flowerCatalog,
  HEAD_SCALE_MIN, HEAD_SCALE_MAX,
} from '../../src/flowers-next.js';
import { CATS, BASE_PLANTS as PLANTS, buildBasePlant as buildPlant } from '../../src/plants.js';

const IDS = Object.keys(FLOWERS);
const cats = new Set(CATS.map((c) => c[0]));

function nonHeadArrays(group) {
  const out = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
    let p = o.parent;
    let under = false;
    while (p) {
      if (p.userData?.role === 'head') under = true;
      p = p.parent;
    }
    if (!under) out.push(new Float32Array(o.geometry.attributes.position.array));
  });
  return out;
}
function sameArrays(a, b) {
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) {
    assert.equal(a[i].length, b[i].length);
    for (let j = 0; j < a[i].length; j++) assert.equal(a[i][j], b[i][j]);
  }
}
function checksum(group) {
  let s = 0;
  let n = 0;
  group.traverse((o) => {
    const a = o.geometry?.attributes?.position?.array;
    if (!a) return;
    n += a.length;
    for (let i = 0; i < a.length; i += 13) s += a[i];
  });
  return [n, s];
}
function rolesOf(root) {
  const roles = new Set();
  root.traverse((o) => {
    const list = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of list) if (m.userData?.role) roles.add(m.userData.role);
  });
  return roles;
}
function meshByRole(group, role) {
  let found = null;
  group.traverse((o) => {
    if (!found && o.material?.userData?.role === role) found = o;
  });
  return found;
}

describe('花材注册', () => {
  it('七种花、中文名、类别来自 CATS，且不覆盖原有 PLANTS 键', () => {
    assert.deepEqual(IDS, ['lily', 'mrose', 'carnation', 'daisy', 'sprayrose', 'bird', 'calla']);
    const names = IDS.map((id) => FLOWERS[id].name);
    assert.deepEqual(names, ['百合', '多色玫瑰', '康乃馨', '雏菊', '多头玫瑰', '鹤望兰', '马蹄莲']);
    for (const id of IDS) {
      assert.ok(cats.has(FLOWERS[id].cat), id);
      assert.equal(PLANTS[id], undefined);
      assert.ok(FLOWERS[id].colors.every((c) => /^#[0-9a-fA-F]{6}$/.test(c)));
    }
    assert.equal(ROSE_PALETTE.map((p) => p.name).join(','), '红色,粉色,香槟,白色,黄色,橙色,紫色,双色');
    const blob = JSON.stringify(flowerCatalog());
    assert.equal(blob.includes('价格'), false);
    assert.equal(blob.includes('瓶插'), false);
    assert.equal(blob.includes('季节'), false);
    assert.equal(JSON.parse(blob).length, 7);
    assert.equal(FLOWERS.calla.cat, 'main');
    assert.deepEqual(FLOWERS.calla.colorNames, ['白色', '黄色', '粉色', '紫色', '酒红']);
  });
});

describe('花头缩放与调色', () => {
  it('同一种子几何稳定，不同种子会变化', () => {
    const a = checksum(buildFlower('lily', 48, 7, '#f2c84a'));
    const b = checksum(buildFlower('lily', 48, 7, '#f2c84a'));
    const c = checksum(buildFlower('lily', 48, 8, '#f2c84a'));
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });

  it('百合 2–4 朵开苞加花蕾，开苞有雄蕊和雌蕊', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = buildFlower('lily', 48, seed, '#f2c84a');
      const open = g.userData.heads.filter((h) => h.userData.kind === 'open');
      const bud = g.userData.heads.filter((h) => h.userData.kind === 'bud');
      assert.ok(open.length >= 2 && open.length <= 4, 'seed ' + seed);
      assert.ok(bud.length >= 1, 'seed ' + seed);
      const roles = rolesOf(open[0]);
      assert.ok(roles.has('petal') && roles.has('stamen') && roles.has('pistil'));
    }
  });

  it('多头玫瑰至少两朵开苞和花蕾', () => {
    for (const seed of [1, 4, 6, 9]) {
      const g = buildFlower('sprayrose', 38, seed, '#e8879a');
      assert.ok(g.userData.heads.filter((h) => h.userData.kind === 'open').length >= 2);
      assert.ok(g.userData.heads.filter((h) => h.userData.kind === 'bud').length >= 2);
    }
  });

  it('缩放只改花头，茎网格与连接点不动，包围盒高度跟着变', () => {
    for (const id of IDS) {
      const g = buildFlower(id, FLOWERS[id].defLen, 3, FLOWERS[id].colors[0]);
      const before = nonHeadArrays(g);
      const h1 = g.userData.height;
      const anchor = g.userData.heads.map((h) => h.position.clone());
      const world1 = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
      setHeadScale(g, 1.8);
      sameArrays(before, nonHeadArrays(g));
      g.userData.heads.forEach((h, i) => {
        assert.ok(h.position.distanceTo(anchor[i]) < 1e-6);
        assert.ok(Math.abs(h.scale.x - h.userData.baseScale * 1.8) < 1e-4);
      });
      assert.ok(g.userData.height > h1, id + ' height ' + h1 + ' -> ' + g.userData.height);
      const world2 = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
      assert.ok(world2.y > world1.y, id);
      assert.equal(g.userData.headScale, 1.8);
      assert.ok(Math.abs(g.userData.headR - g.userData.headR0 * 1.8) < 1e-6);
      setHeadScale(g, 0.6);
      sameArrays(before, nonHeadArrays(g));
      assert.ok(g.userData.height < h1, id);
      const y = g.userData.height;
      g.position.set(20, 8, -4);
      g.rotation.y = 0.8;
      setHeadScale(g, 0.6);
      assert.equal(g.userData.height, y);
    }
  });

  it('缩放被限制在 0.5–2，重复设置不漂移', () => {
    const g = buildFlower('carnation', 40, 2, '#c4233a');
    assert.equal(setHeadScale(g, 0.01), HEAD_SCALE_MIN);
    assert.equal(setHeadScale(g, 9), HEAD_SCALE_MAX);
    setHeadScale(g, 1.25);
    const h = g.userData.height;
    setHeadScale(g, 1.25);
    assert.equal(g.userData.height, h);
  });

  it('调色只改花瓣，不动茎、叶、雄蕊、雏菊花盘、鹤望兰萼片', () => {
    const lily = buildFlower('lily', 48, 7, '#f2c84a');
    const stem = lily.userData.stemMat.color.getHexString();
    const stamen = meshByRole(lily, 'stamen').material.color.getHexString();
    const leafHex = meshByRole(lily, 'leaf').material.color.getHexString();
    setHeadColor(lily, '#d14b86');
    assert.equal(lily.userData.accent[0].color.getHexString(), 'd14b86');
    assert.equal(lily.userData.headColor, '#d14b86');
    assert.equal(lily.userData.stemMat.color.getHexString(), stem);
    assert.equal(meshByRole(lily, 'stamen').material.color.getHexString(), stamen);
    assert.equal(meshByRole(lily, 'leaf').material.color.getHexString(), leafHex);

    const daisy = buildFlower('daisy', 24, 1, '#ffffff');
    const disc = meshByRole(daisy, 'disc').material;
    const discHex = disc.color.getHexString();
    assert.ok(!daisy.userData.accent.includes(disc));
    setHeadColor(daisy, '#f7c4d4');
    assert.equal(daisy.userData.accent[0].color.getHexString(), 'f7c4d4');
    assert.equal(disc.color.getHexString(), discHex);
    const discMesh = meshByRole(daisy, 'disc');
    const col = discMesh.geometry.attributes.color;
    let yellow = false;
    for (let i = 0; i < col.count; i += 8) {
      if (col.getX(i) > col.getZ(i) + 0.2 && col.getY(i) > col.getZ(i) + 0.15) yellow = true;
    }
    assert.equal(yellow, true);

    const bird = buildFlower('bird', 68, 1, '#2450c8');
    const orange = meshByRole(bird, 'sepal').material.color.getHexString();
    const bract = meshByRole(bird, 'bract').material.color.getHexString();
    setHeadColor(bird, '#7a3cae');
    assert.equal(bird.userData.accent[0].color.getHexString(), '7a3cae');
    assert.equal(meshByRole(bird, 'sepal').material.color.getHexString(), orange);
    assert.equal(meshByRole(bird, 'bract').material.color.getHexString(), bract);
    assert.equal(meshByRole(bird, 'stamen').material.color.getHexString() !== '7a3cae', true);
  });

  it('马蹄莲喉部更浅，肉穗不跟着花瓣改色', () => {
    const g = buildFlower('calla', 52, 3, '#7a1e3a');
    const spathe = meshByRole(g, 'petal');
    const pos = spathe.geometry.attributes.position;
    const col = spathe.geometry.attributes.color;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const span = Math.max(0.001, maxY - minY);
    let throat = 0;
    let lip = 0;
    let nt = 0;
    let nl = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const y = (pos.getY(i) - minY) / span;
      const lum = col.getX(i) + col.getY(i) + col.getZ(i);
      if (y < 0.22) { throat += lum; nt++; }
      else if (y > 0.78) { lip += lum; nl++; }
    }
    assert.ok(nt > 0 && nl > 0);
    assert.ok(throat / nt > lip / nl, 'throat ' + (throat / nt) + ' lip ' + (lip / nl));
    const spadix = meshByRole(g, 'spadix');
    const yellow = spadix.material.color.getHexString();
    assert.ok(!g.userData.accent.includes(spadix.material));
    setHeadColor(g, '#3355aa');
    assert.equal(g.userData.accent[0].color.getHexString(), '3355aa');
    assert.equal(spadix.material.color.getHexString(), yellow);
    const state = JSON.parse(JSON.stringify(serializeStem(g)));
    const g2 = buildFlower('calla', 52, 3, '#f6f3ee');
    applyStemState(g2, state);
    assert.equal(g2.userData.headScale, 1);
    assert.equal(g2.userData.headColor, '#3355aa');
    assert.equal(g2.userData.accent[0].color.getHexString(), '3355aa');
    assert.equal(meshByRole(g2, 'spadix').material.color.getHexString(), yellow);
  });

  it('双色玫瑰是两套花瓣色，整枝状态可 JSON 往返', () => {
    const g = buildFlower('mrose', 32, 4, 'bicolour');
    const cols = g.userData.accent.map((m) => m.color.getHexString());
    assert.equal(cols.length, 2);
    assert.notEqual(cols[0], cols[1]);
    assert.equal(g.userData.preset, 'bicolour');
    const state = serializeStem(g);
    const back = JSON.parse(JSON.stringify(state));
    assert.deepEqual(back, state);
    assert.equal(typeof back.headScale, 'number');
    assert.match(back.headColor, /^#[0-9a-f]{6}$/);
    assert.ok(Array.isArray(back.bbox.min) && back.bbox.min.length === 3);
    const g2 = buildFlower('mrose', 32, 4, 'bicolour');
    applyStemState(g2, back);
    assert.notEqual(g2.userData.accent[0].color.getHexString(), g2.userData.accent[1].color.getHexString());
    setHeadScale(g, 0.6);
    setHeadColor(g, '#335577');
    const tuned = JSON.parse(JSON.stringify(serializeStem(g)));
    const g3 = buildFlower('mrose', 32, 4, 'bicolour');
    applyStemState(g3, tuned);
    assert.equal(g3.userData.headScale, 0.6);
    assert.equal(g3.userData.headColor, '#335577');
    assert.equal(g3.userData.preset, null);
    assert.equal(g3.userData.accent[0].color.getHexString(), '335577');
    assert.equal(g3.userData.accent[1].color.getHexString(), '335577');
    assert.equal(g3.userData.height, g.userData.height);
  });
});

describe('画质与释放', () => {
  it('低画质面数低于标准画质，且不多于现有斗南玫瑰', () => {
    const rose = countTriangles(buildPlant('rose', 32, 1, '#9e1b2c'));
    const full = {};
    for (const id of IDS) {
      full[id] = countTriangles(buildFlower(id, FLOWERS[id].defLen, 1, FLOWERS[id].colors[0]));
      assert.ok(full[id] < rose, id + ' ' + full[id] + ' vs rose ' + rose);
    }
    assert.equal(setFlowerQuality(0.5), true);
    try {
      for (const id of IDS) {
        const low = countTriangles(buildFlower(id, FLOWERS[id].defLen, 1, FLOWERS[id].colors[0]));
        assert.ok(low < full[id], id + ' low ' + low + ' full ' + full[id]);
      }
    } finally {
      setFlowerQuality(1);
    }
  });

  it('释放自有花瓣材质，保留共用茎材质', () => {
    const a = buildFlower('daisy', 24, 1, '#ffffff');
    const b = buildFlower('daisy', 24, 2, '#f7c4d4');
    assert.equal(a.userData.stemMat, b.userData.stemMat);
    assert.notEqual(a.userData.accent[0], b.userData.accent[0]);
    const shared = a.userData.stemMat;
    const petal = a.userData.accent[0];
    disposeFlower(a);
    assert.equal(petal.userData.disposed, true);
    assert.notEqual(shared.userData.disposed, true);
    assert.equal(shared.color.getHexString(), b.userData.stemMat.color.getHexString());
    assert.ok(b.userData.height > 5);
  });
});

describe('旧花材适配', () => {
  it('玫瑰茎顶点不动，花瓣放大后可还原，高度写进可序列化字段', () => {
    const g = buildPlant('rose', 32, 3, '#c8334a');
    let petal = null;
    let stem = null;
    g.traverse((o) => {
      if (!petal && o.isMesh && g.userData.accent.includes(o.material)) petal = o;
      if (!stem && o.isMesh && o.material === g.userData.stemMat) stem = o;
    });
    const petalOrig = new Float32Array(petal.geometry.attributes.position.array);
    const stemOrig = new Float32Array(stem.geometry.attributes.position.array);
    setHeadScale(g, 1);
    const h1 = g.userData.height;
    setHeadScale(g, 1.8);
    for (let i = 0; i < stemOrig.length; i++) assert.equal(stem.geometry.attributes.position.array[i], stemOrig[i]);
    let moved = false;
    const arr = petal.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i++) if (arr[i] !== petalOrig[i]) { moved = true; break; }
    assert.equal(moved, true);
    assert.ok(g.userData.height > h1);
    const state = JSON.parse(JSON.stringify(serializeStem(g)));
    assert.equal(state.headScale, 1.8);
    assert.match(state.headColor, /^#[0-9a-f]{6}$/);
    setHeadScale(g, 1);
    for (let i = 0; i < petalOrig.length; i++) assert.equal(petal.geometry.attributes.position.array[i], petalOrig[i]);
    setHeadColor(g, '#224466');
    assert.equal(g.userData.accent[0].color.getHexString(), '224466');
    assert.equal(g.userData.stemMat.color.getHexString(), new THREE.Color(0x55703c).getHexString());
  });

  it('蝴蝶兰分成多朵花头，洋桔梗式小菊和山茶也能缩放', () => {
    const orchid = buildPlant('orchid', 42, 1, '#f7f4f0');
    adaptLegacyPlant(orchid);
    assert.ok(orchid.userData.legacyClusters >= 3, 'clusters ' + orchid.userData.legacyClusters);
    const cam = buildPlant('camellia', 34, 2, '#b3222f');
    const mum = buildPlant('chrysanthemum', 30, 2, '#f4efe2');
    for (const g of [orchid, cam, mum]) {
      let stem = null;
      g.traverse((o) => { if (!stem && o.isMesh && o.material === g.userData.stemMat) stem = o; });
      const orig = stem ? new Float32Array(stem.geometry.attributes.position.array) : null;
      const h = g.userData.height ?? serializeStem(adaptLegacyPlant(g)).height;
      setHeadScale(g, 1.7);
      if (orig) {
        for (let i = 0; i < orig.length; i++) assert.equal(stem.geometry.attributes.position.array[i], orig[i]);
      }
      assert.equal(typeof g.userData.height, 'number');
      assert.ok(g.userData.bbox.min.length === 3);
      assert.notEqual(g.userData.height, h);
    }
  });
});
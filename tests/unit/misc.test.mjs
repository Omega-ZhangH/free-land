// 设置容错、作品格式、确定性种子、噪声缓存上限（node --test）
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSettings, loadSettings, DEFAULT_SETTINGS, SETTINGS_KEY } from '../../src/app/settings.js';
import { validateWork, removeWork, workKey } from '../../src/app/workformat.js';
import { mulberry32, hashSeed } from '../../src/app/seed.js';
import { GENS, noiseCacheSize, clearNoiseCache, LATTICE_CACHE_MAX, FBM_CACHE_MAX } from '../../src/texgen.js';

test('设置：损坏 JSON / 非对象回退默认并清除坏键', () => {
  for (const raw of ['{bad', '[1,2]', 'null', '42', '"x"']) {
    const r = parseSettings(raw);
    assert.deepEqual(r.value, { ...DEFAULT_SETTINGS }, raw);
  }
  assert.equal(parseSettings('{bad').ok, false);
  const r = parseSettings('{"light":"night","wind":true,"shadow":false,"quality":"low","x":1}');
  assert.deepEqual(r.value, { light: 'night', wind: true, shadow: false, quality: 'low' });
  assert.equal(parseSettings('{"quality":"ultra","wind":"yes"}').value.quality, null);
  const store = { m: { [SETTINGS_KEY]: '{oops' }, getItem(k) { return this.m[k] ?? null; }, removeItem(k) { delete this.m[k]; } };
  const s = loadSettings(store);
  assert.deepEqual(s, { ...DEFAULT_SETTINGS });
  assert.equal(store.m[SETTINGS_KEY], undefined, '坏键已清除');
  assert.deepEqual(loadSettings({ getItem() { throw new Error('denied'); } }), { ...DEFAULT_SETTINGS });
  assert.deepEqual(loadSettings(null), { ...DEFAULT_SETTINGS });
});

const ctx = { vessels: { bamboo: 1, glass: 1 }, plants: { rose: { defLen: 30, colors: ['#aa0000'] } }, templates: { rishin: 1 }, lights: { morning: 1 } };
test('作品格式：缺失 seed 用确定性哈希；字段钳制', () => {
  const d = { vessel: 'nope', stems: [{ type: 'rose' }, { type: 'rose', seed: 0 }, { type: 'tulip' }, { type: 'rose', seed: 5, tilt: 200, bend: 999, length: 1, color: 'red', role: 7 }], water: 3, template: 'x', light: 'night' };
  const a = validateWork(d, ctx), b = validateWork(JSON.parse(JSON.stringify(d)), ctx);
  assert.equal(a.vessel, 'bamboo'); assert.equal(a.stems.length, 3);
  assert.deepEqual(a.stems.map(s => s.seed), b.stems.map(s => s.seed), '导入两次种子相同');
  assert.ok(a.stems[0].seed > 0 && a.stems[0].seed !== a.stems[1].seed);
  assert.equal(a.stems[2].seed, 5); assert.equal(a.stems[2].tilt, 85); assert.equal(a.stems[2].bend, 90); assert.equal(a.stems[2].length, 4);
  assert.equal(a.stems[2].color, '#aa0000'); assert.equal(a.stems[2].role, undefined);
  assert.equal(a.water, 1); assert.equal(a.template, ''); assert.equal(a.light, null);
  assert.throws(() => validateWork({}, ctx), /格式/);
});
test('作品删除按 id / savedAt+名称，不依赖下标', () => {
  const list = [{ id: 'a', name: 'A' }, { savedAt: 't1', name: 'B' }, { id: 'c', name: 'C' }];
  let r = removeWork(list, workKey(list[1]));
  assert.equal(r.removed, true); assert.deepEqual(r.list.map(w => w.name), ['A', 'C']);
  assert.equal(list.length, 3, '不修改原数组');
  r = removeWork(r.list, 'zzz'); assert.equal(r.removed, false);
});
test('确定性随机数 / 哈希种子', () => {
  const a = mulberry32(42), b = mulberry32(42);
  const xs = Array.from({ length: 5 }, a), ys = Array.from({ length: 5 }, b);
  assert.deepEqual(xs, ys); assert.ok(xs.every(x => x >= 0 && x < 1));
  assert.equal(hashSeed('rose', 0), hashSeed('rose', 0)); assert.notEqual(hashSeed('rose', 0), hashSeed('rose', 1));
  assert.ok(hashSeed('x') >= 1 && hashSeed('x') <= 1e9);
});
test('texgen 噪声缓存有上限', () => {
  clearNoiseCache();
  for (const k of ['wood', 'leaf']) GENS[k]();
  const n = noiseCacheSize();
  assert.ok(n.lattices > 0 && n.lattices <= LATTICE_CACHE_MAX && n.fbm <= FBM_CACHE_MAX, JSON.stringify(n));
});

test('v3.0-D 作品格式：垂枝花材可保存 >85° 倾斜，其他花材仍钳到 85°', () => {
  const plants = { ...ctx.plants, eucalyptus: { defLen: 42, colors: ['#556b55'] } };
  const a = validateWork({ vessel: 'bamboo', stems: [{ type: 'eucalyptus', tilt: 140 }, { type: 'rose', tilt: 140 }, { type: 'eucalyptus', tilt: 200 }] }, { ...ctx, plants });
  assert.deepEqual(a.stems.map(s => s.tilt), [140, 85, 150]);
});

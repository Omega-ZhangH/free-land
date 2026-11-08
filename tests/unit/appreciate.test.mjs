// 赏花页只产生预览参数，不改作品；短百合在花瓶里仍按自己的枝长构建。
import test from 'node:test';
import assert from 'node:assert/strict';
import { appreciateCamera, appreciateSpec } from '../../src/app/appreciate-logic.js';
import { PLANTS, buildPlant } from '../../src/plants.js';
import { validateWork } from '../../src/app/workformat.js';
import { XZS_ARRANGEMENTS } from '../../src/xzs-arrangements.js';
import { lilyOpenOf } from '../../src/app/lily-open.js';

const ctx = { vessels: { bamboo: {}, glass: {}, guanyin: {} }, plants: PLANTS, templates: {}, lights: {} };

test('赏花参数不写回枝条，百合用参考枝长', () => {
  const stem = { type: 'lily', length: 20, color: '#f4b6c8', opening: 0.2, seed: 9, headScale: 1.4 };
  const before = JSON.stringify(stem);
  const spec = appreciateSpec({ type: 'lily', defLen: PLANTS.lily.defLen, colors: PLANTS.lily.colors, stem });
  assert.equal(JSON.stringify(stem), before);
  assert.equal(spec.length, 48);
  assert.equal(spec.opening, 0.2);
  assert.equal(spec.color, '#f4b6c8');
  assert.equal(spec.headScale, 1);
  assert.equal(spec.bloom, true);
  assert.equal(spec.seed, 9);
  const fresh = appreciateSpec({ type: 'lily', defLen: 48, colors: PLANTS.lily.colors, stem: null });
  assert.equal(fresh.color, '#f7f5f2');
  assert.equal(fresh.opening, 0.62);
});

test('其他花材没有开放度，缺字段的旧百合仍是盛开', () => {
  const rose = { type: 'rose', color: '#9e1b2c', length: 30 };
  const spec = appreciateSpec({ type: 'rose', defLen: 40, colors: ['#9e1b2c'], stem: rose });
  assert.equal(spec.bloom, false);
  assert.equal(spec.opening, null);
  assert.equal(spec.length, 40);
  assert.equal(rose.opening, undefined);
  const old = validateWork({ vessel: 'bamboo', stems: [{ type: 'lily', length: 27, color: '#f8f7ee' }] }, ctx);
  assert.equal(old.stems[0].opening, undefined);
  assert.equal(lilyOpenOf(old.stems[0]), 0.62);
  assert.equal(old.stems[0].length, 27);
});

test('新中式短百合能构建，赏花机位把花放在镜头前方', () => {
  for (const len of [20, 27]) {
    const g = buildPlant('lily', len, 3, '#f8f7ee', 1);
    let top = -Infinity;
    g.traverse((o) => {
      if (!o.isMesh || o.userData.lilyRole !== 'stem') return;
      const a = o.geometry.attributes.position.array;
      for (let i = 1; i < a.length; i += 3) if (a[i] > top) top = a[i];
    });
    assert.ok(top > len - 4 && top < len + 6, `${len} -> ${top}`);
    g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const m of g.userData.accent || []) m.dispose();
  }
  const front = appreciateCamera({ minY: 0, maxY: 52 }, { narrow: false, side: false });
  const side = appreciateCamera({ minY: 0, maxY: 52 }, { narrow: false, side: true });
  assert.ok(front.pos[2] > front.target[2]);
  assert.ok(Math.abs(side.pos[0] - side.target[0]) > Math.abs(front.pos[0] - front.target[0]));
  assert.equal(front.fov, 34);
  const narrow = appreciateCamera({ minY: 0, maxY: 52 }, { narrow: true });
  assert.equal(narrow.target[0], 0);
});

test('新中式复刻里的百合条目仍能通过作品校验', () => {
  const stems = [];
  for (const list of Object.values(XZS_ARRANGEMENTS)) {
    for (const row of list) {
      if (row[0] !== 'lily') continue;
      stems.push({ type: 'lily', x: row[1], z: row[2], length: row[3], tilt: row[4], rot: row[5], color: row[6], headScale: row[7] });
    }
  }
  assert.ok(stems.length >= 2);
  const work = validateWork({ vessel: 'glass', stems }, ctx);
  assert.equal(work.stems.length, stems.length);
  for (const s of work.stems) {
    assert.equal(s.type, 'lily');
    assert.equal(s.opening, undefined);
    assert.ok(s.length <= 30);
  }
});

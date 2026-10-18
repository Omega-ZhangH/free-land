import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { toResolveArgs, createPhysicsAdapter, widgetCfg, RING_PITCH_DEFAULT } from '../../src/app/insert-point/physics-adapter.js';
import { resolveStem, snapRing, snapKenzan, snapHex } from '../../src/app/insert-point/physics-api.js';
import { snapPoint, legalSpots, kenzanPins } from '../../src/app/insert-point/insert-point.js';
import { loadAppVessels } from './helpers/app-env.mjs';

const { loadSceneVessels, loadAppVessel, SCENES, PHYSICS_FIELDS, rose } = await loadAppVessels();
const V = loadSceneVessels();
const ringCfg = widgetCfg(V.ring, SCENES.ring.key);
const kenzanCfg = widgetCfg(V.kenzan, SCENES.kenzan.key);
const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const sha = path => createHash('sha256').update(readFileSync(new URL(path, import.meta.url))).digest('hex');

test('藤圈：控件用物理六角格（节距 1.8 cm），格点全部在合法半径内', () => {
  assert.equal(ringCfg.pitch, RING_PITCH_DEFAULT);
  assert.equal(ringCfg.pitch, 1.8);
  assert.equal(ringCfg.rings, undefined, '不再画同心环');
  assert.equal(ringCfg.sectors, undefined, '不再画扇区');
  const cells = legalSpots(ringCfg);
  assert.ok(cells.length > 20);
  for (const c of cells) {
    const grid = snapHex(c.x, c.z, 1.8);
    assert.ok(grid.x === c.x && grid.z === c.z, `不在六角格上 ${c.x},${c.z}`);
    const r = resolveStem({ stem: rose, vessel: V.ring, mechanic: 'ring', insertPoint: c, depth: 6 });
    assert.ok(close(r.insertPoint.x, c.x) && close(r.insertPoint.z, c.z), `物理把格点挪了 ${c.x},${c.z}`);
  }
  // 控件上点到瓶口外，也只会落在显示出的格点上
  const key = c => `${c.x},${c.z}`;
  const shown = new Set(cells.map(key));
  for (const [x, z] of [[9.2, 0], [0, -9.2], [6.5, 6.5], [-8, 4], [0.4, 0.5]]) {
    assert.ok(shown.has(key(snapPoint(x, z, ringCfg))), `${x},${z}`);
  }
});

test('藤圈：瓶口内的点，控件吸附结果与 snapRing 相同', () => {
  for (const [x, z] of [[0.3, 0.4], [3, -3], [-5.2, 1.1], [4.4, 5.1]]) {
    const p = snapPoint(x, z, ringCfg);
    const s = snapRing(x, z, V.ring, { type: 'ring' });
    assert.deepEqual([p.x, p.z], [s.x, s.z]);
  }
});

test('剑山：可选半径限制在物理 openR（3.6 cm）', () => {
  assert.equal(V.kenzan.openR, 3.6);
  assert.equal(kenzanCfg.legalR, 3.6);
  assert.equal(kenzanCfg.r, 4.2, '圆盘仍按针座 4.2 cm 画');
  const pins = legalSpots(kenzanCfg);
  assert.ok(pins.every(p => Math.hypot(p.x, p.z) <= 3.6 + 1e-9));
  assert.ok(kenzanPins({ r: 4.2, pitch: 0.5 }).some(p => Math.hypot(p.x, p.z) > 3.6), 't6 原针阵确有超出的针');
  const shown = new Set(pins.map(p => `${p.x},${p.z}`));
  for (const [x, z] of [[4.2, 0], [3, 3], [-0.13, -4.1], [0.1, 0.2]]) {
    const p = snapPoint(x, z, kenzanCfg);
    assert.ok(Math.hypot(p.x, p.z) <= 3.6 + 1e-6, `${x},${z} → ${p.x},${p.z}`);
    assert.ok(shown.has(`${p.x},${p.z}`), '只落在显示出的针上');
    const r = resolveStem({ stem: rose, vessel: V.kenzan, mechanic: 'kenzan', insertPoint: p, depth: 1.2 });
    assert.deepEqual([r.insertPoint.x, r.insertPoint.z], [p.x, p.z], '物理不再挪动');
  }
  for (const [x, z] of [[0.1, 0.2], [1.3, -0.7]]) {
    const p = snapPoint(x, z, kenzanCfg);
    const s = snapKenzan(x, z, V.kenzan);
    assert.deepEqual([p.x, p.z], [s.x, s.z], '半径内与 snapKenzan 相同');
  }
});

test('stemDirection：传了就用，不传沿插点方位朝外', () => {
  const detail = { x: 2, z: 0, depth: 10, mode: 'free' };
  const scene = { vessel: V.free, cfg: { mode: 'free', rimR: V.free.openR }, stem: rose };
  assert.equal(toResolveArgs(detail, scene).stem.rot, 90);
  assert.equal(toResolveArgs(detail, { ...scene, stemDirection: 200 }).stem.rot, 200);
  assert.equal(toResolveArgs(detail, { ...scene, stemDirection: 0 }).stem.rot, 0, '0 是有效方向，不是缺省');
  assert.equal(toResolveArgs(detail, { ...scene, stemDirection: -30 }).stem.rot, 330);

  const adapter = createPhysicsAdapter({ ...scene });
  const outward = adapter.update(detail);
  assert.equal(outward.resolved.rot, 90);
  adapter.setStemDirection(270);
  const inward = adapter.update(detail);
  assert.notEqual(inward, outward);
  assert.equal(inward.resolved.rot, 270);
  adapter.setStemDirection(undefined);
  assert.equal(adapter.update(detail).resolved.rot, 90);
  const fixed = createPhysicsAdapter({ ...scene, stemDirection: 45 });
  assert.equal(fixed.update(detail).resolved.rot, 45);
});

test('器皿参数：app-ref 是 vessels.js 原样副本，示例器皿取自它的构建结果', t => {
  const root = process.env.IKB_CODEX_DIR;
  for (const f of ['vessels.js', 'textures.js', 'texgen.js', 'texworker.js']) {
    const ref = root && pathToFileURL(`${root}/insert-point/app-ref/${f}`);
    if (ref && existsSync(ref)) assert.equal(sha(ref), sha(`../../src/${f}`), `${f} 与应用不一致`);
  }
  if (!root) t.diagnostic('skipped app-ref sha check: set IKB_CODEX_DIR to enable');
  for (const [mode, s] of Object.entries(SCENES)) {
    const fresh = loadAppVessel(s.app);
    for (const key of PHYSICS_FIELDS) {
      if (typeof fresh[key] === 'function') {
        for (const y of [0, 1.5, 5, 12, 25]) assert.equal(V[mode][key](y), fresh[key](y), `${mode}.${key}(${y})`);
      } else {
        assert.deepEqual(V[mode][key], fresh[key], `${mode}.${key}`);
      }
    }
  }
  // 与 vessels.js 源码里的公式逐项核对
  const ks = V.kenzan;
  assert.ok(close(ks.height, 1.0 + 0.9 + 1.6 * 0.7) && ks.openR === 4.2 - 0.6 && ks.bottomY === 1.9);
  assert.deepEqual(ks.kenzan, { pitch: 0.5, r: 4.2, mass: 380, y: 1.45 });
  assert.equal(ks.insertLen, 1.2);
  assert.equal(ks.pinned, true);
  const bb = V.window;
  assert.ok(close(bb.openR, 4.6 - 0.42 - 0.45) && close(bb.innerR(10), 4.6 - 0.42) && close(bb.baseR, 4.6 * 1.02));
  assert.deepEqual([bb.height, bb.bottomY, bb.insertLen, bb.mass], [25, 1.2, 17.5, 275]);
  const bk = V.ring;
  assert.deepEqual([bk.height, bk.openR, bk.bottomY, bk.insertLen, bk.baseR, bk.mass], [11.5, 9.2, 1, 7, 7.8, 650]);
  assert.ok(bk.foam && bk.pinned && close(bk.innerR(13), 11.4));
  const gl = V.free;
  assert.equal(gl.name, '玻璃瓶');
  assert.deepEqual([gl.height, gl.openR, gl.bottomY, gl.insertLen, gl.baseR, gl.mass], [26, 2.4, 1.1, 23, 4.2, 480]);
  assert.ok(close(gl.innerR(26), 3.25) && close(gl.innerR(15), 4.9));
});

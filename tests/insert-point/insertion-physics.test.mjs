import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveStem, recomputeArrangement, migrateStem, deriveLegacyInsertion,
  visibleLength, snapHex, snapKenzan, toSolverPose, dirOf, SHALLOW_FRACTION,
} from '../../src/app/insert-point/insertion-physics.js';

function interp(pts) {
  return (y) => {
    if (y <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (y <= pts[i][0]) {
        const [y0, r0] = pts[i - 1];
        const [y1, r1] = pts[i];
        return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
      }
    }
    return pts[pts.length - 1][1];
  };
}

const ceramic = {
  name: '陶瓶',
  height: 22,
  openR: 2.15,
  bottomY: 1.4,
  insertLen: 15,
  baseR: 4.0,
  mass: 950,
  kenzan: null,
  innerR: interp([[1.2, 0.5], [3, 5.0], [7.5, 5.9], [12, 5.6], [16.5, 3.8], [19.2, 2.5], [21, 2.6], [22, 3.15]]),
};

const bamboo = {
  name: '竹筒',
  height: 25,
  openR: 3.73,
  bottomY: 1.2,
  insertLen: 17.5,
  baseR: 4.69,
  mass: 275,
  innerR: () => 4.18,
};

const wide = {
  name: '宽口钵',
  height: 9,
  openR: 11,
  bottomY: 1,
  insertLen: 6.5,
  baseR: 8,
  mass: 900,
  innerR: () => 10.6,
};

const suiban = {
  name: '浅水盘 + 剑山',
  height: 3.02,
  openR: 3.6,
  bottomY: 1.9,
  insertLen: 1.2,
  baseR: 12.5,
  mass: 1600,
  pinned: true,
  kenzan: { pitch: 0.5, r: 4.2, mass: 380, y: 1.45 },
  innerR: () => 4.2,
};

const basket = {
  name: '藤编篮',
  height: 11.5,
  openR: 9.2,
  bottomY: 1,
  insertLen: 7,
  baseR: 7.8,
  mass: 650,
  pinned: true,
  foam: true,
  innerR: (y) => 7.6 + (y / 13) * 3.8,
};

function stem(over = {}) {
  return {
    id: 's', type: 'rose', length: 42, tilt: 0, rot: 0, x: 0, z: 0, headScale: 1, stemR: 0.3,
    ...over,
  };
}

test('露出长度等于茎长减深度', () => {
  const r = resolveStem({
    stem: stem({ length: 40 }),
    vessel: ceramic,
    mechanic: 'free',
    insertPoint: { x: 0, z: 0 },
    depth: 8,
  });
  assert.equal(r.visible, 32);
  assert.equal(r.visible, visibleLength(40, 8));
  assert.equal(r.length - r.depth, r.visible);
});

test('自由瓶：靠壁向外倾可以靠瓶口，正中宽口几乎不能倾', () => {
  const deep = 5;
  const rim = resolveStem({
    stem: stem({ tilt: 48, rot: 0, length: 36 }),
    vessel: wide,
    mechanic: 'free',
    insertPoint: { x: 0, z: 10.4 },
    depth: deep,
  });
  const center = resolveStem({
    stem: stem({ tilt: 48, rot: 0, length: 36 }),
    vessel: wide,
    mechanic: 'free',
    insertPoint: { x: 0, z: 0 },
    depth: deep,
  });
  assert.ok(rim.maxTilt > center.maxTilt + 25, `rim ${rim.maxTilt} center ${center.maxTilt}`);
  assert.ok(center.maxTilt < 12, `centered wide maxTilt ${center.maxTilt}`);
  assert.ok(center.tilt < 12, `centered actual ${center.tilt}`);
  assert.ok(rim.tilt > 30, `rim should keep a real lean, got ${rim.tilt}`);
  assert.ok(rim.contacts.some(c => c.kind === 'rim' || c.kind === 'wall'));
  assert.equal(rim.stability.reason, '靠瓶口支撑');
});

test('窄瓶靠壁向外倾时茎基抵住对壁', () => {
  const r = resolveStem({
    stem: stem({ tilt: 50, rot: 0, length: 40 }),
    vessel: bamboo,
    mechanic: 'free',
    insertPoint: { x: 0, z: 3.55 },
    depth: 14,
  });
  assert.ok(r.contacts.some(c => c.kind === 'wall'), JSON.stringify(r.contacts));
  assert.ok(r.contacts.some(c => c.kind === 'rim'));
  assert.equal(r.support, 'rim-wall');
  assert.equal(r.stability.reason, '靠瓶壁支撑');
  assert.ok(r.tilt < 50, 'tilt should be clamped by the far wall');
  const center = resolveStem({
    stem: stem({ tilt: 50, rot: 0, length: 40 }),
    vessel: bamboo,
    mechanic: 'free',
    insertPoint: { x: 0, z: 0 },
    depth: 14,
  });
  assert.ok(r.maxTilt > center.maxTilt + 8, `rim ${r.maxTilt} center ${center.maxTilt}`);
});

test('插得越深越稳，可见段越短；浅于器深四分之一则不稳', () => {
  const interior = ceramic.height - ceramic.bottomY;
  const shallow = interior * SHALLOW_FRACTION * 0.45;
  const deep = interior * 0.62;
  const a = resolveStem({
    stem: stem({ length: 48, tilt: 0 }),
    vessel: ceramic, mechanic: 'free',
    insertPoint: { x: 0, z: 0 }, depth: shallow,
  });
  const b = resolveStem({
    stem: stem({ length: 48, tilt: 0 }),
    vessel: ceramic, mechanic: 'free',
    insertPoint: { x: 0, z: 0 }, depth: deep,
  });
  assert.ok(shallow < interior * SHALLOW_FRACTION);
  assert.equal(a.stability.reason, '插得太浅，容易倒');
  assert.ok(a.shallow);
  assert.equal(a.stability.reason, '插得太浅，容易倒');
  assert.ok(b.stability.score > a.stability.score + 20);
  assert.ok(b.visible < a.visible);
  assert.equal(b.visible, 48 - b.depth);
  assert.notEqual(b.stability.reason, '插得太浅，容易倒');
});

test('瓶口外的点会被收到内沿以内', () => {
  const r = resolveStem({
    stem: stem(),
    vessel: ceramic, mechanic: 'free',
    insertPoint: { x: 0, z: 40 }, depth: 8,
  });
  assert.ok(Math.hypot(r.insertPoint.x, r.insertPoint.z) <= ceramic.openR + 1e-6);
});

test('剑山：针上可自由倾斜，浅于针长不稳，坐实后固定', () => {
  const loose = resolveStem({
    stem: stem({ tilt: 35, length: 30 }),
    vessel: suiban, mechanic: 'kenzan',
    insertPoint: { x: 0.31, z: 0.22 }, depth: 0.4,
  });
  const seated = resolveStem({
    stem: stem({ tilt: 35, length: 30 }),
    vessel: suiban, mechanic: 'kenzan',
    insertPoint: { x: 0.31, z: 0.22 }, depth: 5,
  });
  assert.equal(loose.stability.reason, '插得太浅，容易倒');
  assert.ok(loose.depth < suiban.insertLen);
  assert.equal(seated.depth, suiban.insertLen);
  assert.equal(seated.stability.reason, '剑山固定');
  assert.ok(seated.stability.score > loose.stability.score + 20);
  assert.ok(seated.maxTilt >= 80);
  assert.equal(seated.tilt, 35);
  assert.ok(seated.contacts.some(c => c.kind === 'pin'));
  assert.equal(seated.support, 'pin');
  // 茎基钉在针上，瓶口交点随倾斜离开针位
  assert.ok(Math.hypot(seated.base.x - seated.pivot.x, seated.base.z - seated.pivot.z) < 1e-6);
  assert.ok(Math.hypot(seated.entry.x - seated.pivot.x, seated.entry.z - seated.pivot.z) > 0.2);
  const freeCenter = resolveStem({
    stem: stem({ tilt: 35, length: 30 }),
    vessel: wide, mechanic: 'free',
    insertPoint: { x: 0, z: 0 }, depth: 5,
  });
  assert.ok(seated.maxTilt > freeCenter.maxTilt + 40);
});

test('剑山网格与 solver.js 同一公式', () => {
  const a = snapHex(0.3, 0.2, 0.5, 3.6);
  assert.deepEqual({ x: a.x, z: a.z }, { x: 0.5, z: 0 });
  const b = snapKenzan(0, 0.5, suiban);
  assert.equal(b.z, +(1 * 0.5 * 0.866).toFixed(3));
  assert.equal(b.x, 0.25);
});

test('重花头远离瓶心时稳定性下降，重心出了支撑面就标明', () => {
  const farLight = resolveStem({
    stem: stem({ type: 'hydrangea', headScale: 1, length: 70, tilt: 60, rot: 0 }),
    vessel: suiban, mechanic: 'kenzan',
    insertPoint: { x: 0, z: 3.2 }, depth: 1.2,
  });
  const farHeavy = resolveStem({
    stem: stem({ type: 'hydrangea', headScale: 4, length: 70, tilt: 60, rot: 0 }),
    vessel: suiban, mechanic: 'kenzan',
    insertPoint: { x: 0, z: 3.2 }, depth: 1.2,
  });
  const nearHeavy = resolveStem({
    stem: stem({ type: 'hydrangea', headScale: 4, length: 70, tilt: 0, rot: 0 }),
    vessel: suiban, mechanic: 'kenzan',
    insertPoint: { x: 0, z: 0 }, depth: 1.2,
  });
  assert.ok(farHeavy.stability.score < farLight.stability.score, `${farHeavy.stability.score} vs ${farLight.stability.score}`);
  assert.ok(farHeavy.stability.score < nearHeavy.stability.score);
  assert.equal(farHeavy.stability.reason, '重心偏出瓶口');
  assert.ok(farHeavy.com.r > farHeavy.supportRadius);
  assert.notEqual(nearHeavy.stability.reason, '重心偏出瓶口');
  assert.equal(nearHeavy.stability.reason, '剑山固定');
});

test('竹筒开窗：茎穿过窗弧，深插抵对壁，方位超出窗洞会被收到窗边', () => {
  const deep = resolveStem({
    stem: stem({ tilt: 62, rot: 10, length: 36 }),
    vessel: bamboo, mechanic: 'window',
    insertPoint: { x: 0.2, z: 4 }, depth: 14,
  });
  assert.equal(deep.mechanic, 'window');
  assert.ok(deep.contacts.some(c => c.kind === 'window'));
  assert.ok(deep.contacts.some(c => c.kind === 'wall'), `depth ${deep.depth} tilt ${deep.tilt} contacts ${JSON.stringify(deep.contacts)}`);
  assert.equal(deep.stability.reason, '靠瓶壁支撑');
  assert.ok(deep.entry.y < bamboo.height - 1, 'entry sits on the side window, not the top mouth');
  const specAz = Math.atan2(deep.entry.x, deep.entry.z);
  assert.ok(Math.abs(specAz) <= 0.65 + 1e-6);

  const outside = resolveStem({
    stem: stem({ tilt: 60, length: 36 }),
    vessel: bamboo, mechanic: 'window',
    insertPoint: { x: 8, z: -1 }, depth: 8,
  });
  const az = Math.atan2(outside.entry.x, outside.entry.z);
  assert.ok(Math.abs(Math.abs(az) - 0.65) < 1e-6, `snapped azimuth ${az}`);
  assert.equal(outside.contacts.find(c => c.kind === 'window').edge, 'jamb');

  const interior = bamboo.height - bamboo.bottomY;
  const shallow = resolveStem({
    stem: stem({ tilt: 60, length: 36 }),
    vessel: bamboo, mechanic: 'window',
    insertPoint: { x: 0, z: 4 }, depth: interior * SHALLOW_FRACTION * 0.4,
  });
  assert.equal(shallow.stability.reason, '插得太浅，容易倒');
});

test('藤圈：茎吸入圈心，倾斜被圈限住，仍比宽口自由瓶正中更大', () => {
  const ring = resolveStem({
    stem: stem({ tilt: 50, rot: 20, length: 32 }),
    vessel: wide, mechanic: 'ring',
    insertPoint: { x: 1.1, z: 0.4 }, depth: 5,
  });
  const freeCenter = resolveStem({
    stem: stem({ tilt: 50, rot: 20, length: 32 }),
    vessel: wide, mechanic: 'free',
    insertPoint: { x: 0, z: 0 }, depth: 5,
  });
  const kenzan = resolveStem({
    stem: stem({ tilt: 50, length: 32 }),
    vessel: suiban, mechanic: 'kenzan',
    insertPoint: { x: 0, z: 0 }, depth: 1.2,
  });
  assert.ok(ring.contacts.some(c => c.kind === 'ring'));
  assert.equal(ring.support, 'ring');
  assert.equal(ring.stability.reason, '藤圈限位');
  assert.ok(ring.maxTilt < 40, `ring max ${ring.maxTilt}`);
  assert.ok(ring.maxTilt > freeCenter.maxTilt + 5, `ring ${ring.maxTilt} free ${freeCenter.maxTilt}`);
  assert.ok(ring.maxTilt < kenzan.maxTilt - 30);
  assert.ok(ring.tilt <= ring.maxTilt + 1e-6);
  assert.ok(Math.hypot(ring.insertPoint.x, ring.insertPoint.z) < 2);
  // 不在圈心上的点会被吸到最近的圈
  assert.ok(Math.hypot(ring.insertPoint.x - 1.1, ring.insertPoint.z - 0.4) > 0.05);
});

test('重算整盆：同一瓶口位置算碰撞，相向倾斜算交叉', () => {
  const same = recomputeArrangement([
    stem({ id: 'a', tilt: 0, insertPoint: { x: 0, z: 0 }, depth: 6 }),
    stem({ id: 'b', tilt: 0, insertPoint: { x: 0, z: 0.1 }, depth: 6 }),
  ], ceramic, 'free');
  assert.equal(same.collisions.length, 1);
  assert.equal(same.collisions[0].a, 'a');
  assert.equal(same.collisions[0].b, 'b');

  const apart = recomputeArrangement([
    stem({ id: 'a', tilt: 0, insertPoint: { x: 0, z: 0 }, depth: 6 }),
    stem({ id: 'b', tilt: 0, insertPoint: { x: 0, z: 1.6 }, depth: 6 }),
  ], ceramic, 'free');
  assert.equal(apart.collisions.length, 0);

  const crossed = recomputeArrangement([
    stem({ id: 'a', tilt: 50, rot: 0, length: 40, insertPoint: { x: 0, z: 0 }, depth: 1.2 }),
    stem({ id: 'b', tilt: 50, rot: 180, length: 40, insertPoint: { x: 0, z: 1.732 }, depth: 1.2 }),
  ], suiban, 'kenzan');
  assert.equal(crossed.collisions.length, 0);
  assert.ok(crossed.crossings.length >= 1, JSON.stringify(crossed.crossings));
  assert.equal(crossed.crossings[0].a, 'a');
  assert.equal(crossed.crossings[0].b, 'b');

  // 改一枝之后另一枝的茎基不变，碰撞随之消失
  const baseB = crossed.stems[1].base;
  const moved = recomputeArrangement([
    stem({ id: 'a', tilt: 0, rot: 0, length: 40, insertPoint: { x: 2, z: 0 }, depth: 1.2 }),
    stem({ id: 'b', tilt: 50, rot: 180, length: 40, insertPoint: { x: 0, z: 1.732 }, depth: 1.2 }),
  ], suiban, 'kenzan');
  assert.equal(moved.crossings.length, 0);
  assert.ok(Math.hypot(moved.stems[1].base.x - baseB.x, moved.stems[1].base.z - baseB.z) < 1e-6);
});

test('迁移：由旧茎基反推，露出长度不变，再求一次姿态重合', () => {
  const old = { id: 'old', type: 'camellia', length: 36, tilt: 28, rot: 15, x: 0.2, z: -0.3, bend: 8 };
  const legacy = deriveLegacyInsertion(old, ceramic);
  assert.ok(legacy.insertPoint.z > ceramic.openR * 0.8, `mouth should slide toward the rim, z=${legacy.insertPoint.z}`);
  assert.ok(legacy.depth > 3);

  const migrated = migrateStem(old, ceramic);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.legacy, true);
  assert.equal(migrated.length - migrated.depth, old.length);
  assert.equal(migrated.migration.visible, old.length);
  assert.ok(Math.hypot(migrated.migration.base.x - legacy.base.x, migrated.migration.base.z - legacy.base.z) < 1e-6);

  const again = resolveStem({
    stem: migrated, vessel: ceramic, mechanic: 'free',
    insertPoint: migrated.insertPoint, depth: migrated.depth,
  });
  assert.ok(Math.abs(again.visible - old.length) < 1e-6);
  assert.ok(Math.abs(again.mouth.x - legacy.mouth.x) < 0.02);
  assert.ok(Math.abs(again.mouth.z - legacy.mouth.z) < 0.02);
  assert.ok(Math.abs(again.base.x - legacy.base.x) < 0.05, `${again.base.x} vs ${legacy.base.x}`);
  assert.ok(Math.abs(again.base.y - legacy.base.y) < 0.05);
  assert.ok(Math.abs(again.base.z - legacy.base.z) < 0.05);
  assert.ok(Math.abs(again.tilt - legacy.tilt) < 0.6);

  const twice = migrateStem(migrated, ceramic);
  assert.equal(twice.migrated, false);
  assert.equal(twice.length, migrated.length);

  const fromBase = deriveLegacyInsertion({ ...old, base: legacy.base }, ceramic);
  assert.ok(Math.abs(fromBase.depth - legacy.depth) < 0.05);
  assert.ok(Math.abs(fromBase.insertPoint.x - legacy.mouth.x) < 0.05);
  assert.ok(Math.abs(fromBase.insertPoint.z - legacy.mouth.z) < 0.05);
});

test('花泥藤篮迁移不先滑到篮沿，深度不超过花泥', () => {
  const old = { id: 'f', type: 'rose', length: 22, tilt: 18, rot: 30, x: 0, z: 0 };
  const d = deriveLegacyInsertion(old, basket);
  assert.ok(Math.hypot(d.insertPoint.x, d.insertPoint.z) < 0.6, JSON.stringify(d.insertPoint));
  assert.ok(d.depth <= basket.insertLen + 1e-6);
  assert.ok(d.depth + 1e-6 >= Math.min(3.5, basket.insertLen));
});

test('剑山旧作品迁移后瓶口仍在针上，画面用 legacy 茎基', () => {
  const old = { id: 'k', type: 'rose', length: 24, tilt: 22, rot: 90, x: 0.3, z: 0.2 };
  const d = deriveLegacyInsertion(old, suiban);
  const pin = snapKenzan(0.3, 0.2, suiban);
  assert.equal(d.insertPoint.x, pin.x);
  assert.equal(d.insertPoint.z, pin.z);
  assert.equal(d.depth, suiban.insertLen);
  const migrated = migrateStem(old, suiban);
  const pose = resolveStem({
    stem: migrated, vessel: suiban, mechanic: 'kenzan',
    insertPoint: migrated.insertPoint, depth: migrated.depth,
  });
  assert.ok(Math.abs(pose.entry.x - d.mouth.x) < 1e-6);
  assert.ok(Math.abs(pose.entry.z - d.mouth.z) < 1e-6);
  assert.ok(Math.abs(pose.base.x - d.base.x) < 1e-6);
  assert.ok(Math.abs(pose.base.z - d.base.z) < 1e-6);
  assert.equal(pose.visible, old.length);
});

test('toSolverPose 能接上 applyTransform 用的 lin / 入口', () => {
  const r = resolveStem({
    stem: stem({ tilt: 12, bend: 6, length: 30 }),
    vessel: ceramic, mechanic: 'free',
    insertPoint: { x: 0.4, z: 0.2 }, depth: 9,
  });
  const pose = toSolverPose(r, stem({ tilt: 12, bend: 6 }));
  assert.equal(pose.lin, r.depth);
  assert.equal(pose.info.lin, r.depth);
  assert.equal(pose.x, r.entry.x);
  assert.equal(pose.z, r.entry.z);
  assert.equal(pose.y, ceramic.height);
  assert.equal(pose.thB, 6);
  assert.equal(pose.rest.kind, 'rim');
  const dir = dirOf(r.tilt, r.rot);
  assert.ok(Math.abs(r.base.x - (r.entry.x - dir[0] * r.depth)) < 1e-9);
  assert.ok(Math.abs(r.tip.y - (r.entry.y + dir[1] * r.visible)) < 1e-9);
});

test('深度超过茎长时可见长度为 0，且不会得到负深度', () => {
  const r = resolveStem({
    stem: stem({ length: 10, tilt: 0 }),
    vessel: ceramic, mechanic: 'free',
    insertPoint: { x: 0, z: 0 }, depth: 40,
  });
  assert.ok(r.depth <= 10 + 1e-9);
  assert.equal(r.visible, 0);
  assert.ok(r.depth >= 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THRESHOLDS, physicsMechanic, leanRot, toResolveArgs, stabilityLevel, stabilityHints, contactNames,
  widgetDepthLimit, createPhysicsAdapter,
} from '../../src/app/insert-point/physics-adapter.js';
import { mechanicFromVessel } from '../../src/app/insert-point/insert-point.js';
import { loadAppVessels } from './helpers/app-env.mjs';

const { loadSceneVessels, rose } = await loadAppVessels();
const V = loadSceneVessels();

/** Cursor 截图 insertion_*.png 用的宽口钵（Cursor 示例 src/demo.js）。不在 vessels.js 里，只用于对照截图数值。 */
const cursorDemoBowl = {
  name: '宽口钵', height: 14, openR: 7.6, bottomY: 1.2, insertLen: 10, baseR: 5.8, mass: 820,
  innerR: y => (y < 2.2 ? 5.4 : y < 5 ? 7.2 : 7.9),
};

/** 只含 stabilityHints / stabilityLevel 用到的字段的物理结果。 */
function fake(over = {}) {
  return {
    id: 'active', mechanic: 'free', insertPoint: { x: 0, z: 0 }, entry: { x: 0, y: 14, z: 0 },
    depth: 5, visible: 30, tilt: 10, maxTilt: 30, requestedTilt: 10, contacts: [],
    stability: { score: 90, reason: '插得够深' }, shallow: false, comOut: false,
    ...over,
  };
}
const request = (over = {}) => ({ insertPoint: { x: 0, z: 0 }, depth: 5, ...over });
const codes = hints => hints.map(h => `${h.level}:${h.code}`);

test('机制映射：控件 mode → 物理 mechanic，开窗角度转弧度', () => {
  assert.deepEqual(physicsMechanic({ mode: 'free', rimR: 3 }), { type: 'free' });
  assert.deepEqual(physicsMechanic({ mode: 'kenzan', r: 4.2, pitch: 0.5 }), { type: 'kenzan' });
  assert.deepEqual(physicsMechanic({ mode: 'ring', rimR: 9.2 }), { type: 'ring' });
  assert.deepEqual(physicsMechanic({ mode: 'whatever' }), { type: 'free' });
  const w = physicsMechanic({ mode: 'window', angleDeg: 90, widthDeg: 70 });
  assert.equal(w.type, 'window');
  assert.ok(Math.abs(w.azimuth - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(w.halfArc - (35 * Math.PI) / 180) < 1e-12);
});

test('倾向：朝外沿插点方位，正中朝前，数值归一到 0–360', () => {
  assert.equal(leanRot(0, 2), 0);
  assert.equal(leanRot(2, 0), 90);
  assert.equal(leanRot(0, -2), 180);
  assert.equal(leanRot(-2, 0), 270);
  assert.equal(leanRot(0.01, 0.02), 0);
  assert.equal(leanRot(2, 0, undefined), 90);
  assert.equal(leanRot(2, 0, 'outward'), 90);
  assert.equal(leanRot(2, 0, -90), 270);
  assert.equal(leanRot(2, 0, 400), 40);
});

test('控件 detail → resolveStem 参数：点、深度原样传，去掉 legacy 和旧 mechanic', () => {
  const args = toResolveArgs(
    { x: 1, z: 2, depth: 3.5, mode: 'free' },
    { vessel: V.free, cfg: { mode: 'kenzan' }, stem: { ...rose, legacy: true, mechanic: 'ring' } },
  );
  assert.deepEqual(args.insertPoint, { x: 1, z: 2 });
  assert.equal(args.depth, 3.5);
  assert.deepEqual(args.stem.insertPoint, { x: 1, z: 2 });
  assert.equal(args.stem.depth, 3.5);
  assert.equal(args.stem.legacy, undefined);
  assert.equal(args.stem.mechanic, undefined);
  assert.equal(args.stem.tilt, 42);
  assert.ok(Math.abs(args.stem.rot - (Math.atan2(1, 2) * 180) / Math.PI) < 1e-9);
  assert.deepEqual(args.mechanic, { type: 'kenzan' });
  assert.equal(args.vessel, V.free);
});

test('深度滑块上限：剑山用针长（浅水盘器内只有 1.12 cm），其余用器内深度', () => {
  assert.ok(Math.abs(V.kenzan.height - V.kenzan.bottomY - 1.12) < 1e-9);
  assert.equal(widgetDepthLimit(V.kenzan, { mode: 'kenzan' }), 1.2);
  assert.ok(Math.abs(widgetDepthLimit(V.free, { mode: 'free' }) - 24.9) < 1e-9);
  assert.ok(Math.abs(widgetDepthLimit(V.window, { mode: 'window' }) - 23.8) < 1e-9);
});

test('稳定等级阈值', () => {
  const lvl = (score, over) => stabilityLevel(fake({ stability: { score, reason: '' }, ...over }));
  assert.equal(THRESHOLDS.scoreDanger, 45);
  assert.equal(THRESHOLDS.scoreWarn, 70);
  assert.equal(lvl(44), 'danger');
  assert.equal(lvl(45), 'warn');
  assert.equal(lvl(69), 'warn');
  assert.equal(lvl(70), 'ok');
  assert.equal(lvl(95, { shallow: true }), 'danger');
  assert.equal(lvl(95, { comOut: true }), 'danger');
});

test('第一条提示是物理模块的原因原文', () => {
  const r = fake({ shallow: true, stability: { score: 26, reason: '插得太浅，容易倒' } });
  const [first] = stabilityHints(r, request());
  assert.deepEqual(first, { level: 'danger', code: 'physics', text: '插得太浅，容易倒' });
});

test('倾斜被夹小 ≥1° 才提示；开窗被抬高给说明', () => {
  const clipped = stabilityHints(fake({ requestedTilt: 42, tilt: 4.3, maxTilt: 4.3 }), request());
  assert.equal(clipped[1].text, '这里最多只能倾 4°（想要 42°）');
  assert.equal(clipped[1].level, 'warn');
  assert.equal(stabilityHints(fake({ requestedTilt: 10.5, tilt: 10 }), request()).length, 1);
  const raised = stabilityHints(fake({ mechanic: 'window', requestedTilt: 10, tilt: 26, entry: { x: 0, y: 9, z: 3 } }),
    request({ insertPoint: { x: 0, z: 3 } }));
  assert.equal(raised[1].text, '茎要从窗洞向外穿出，倾斜改为 26°');
});

test('入深被截短：剑山为说明，其余为警告；露出不足 1 cm 警告', () => {
  const ken = stabilityHints(fake({ mechanic: 'kenzan', depth: 1.2 }), request({ depth: 3 }));
  assert.deepEqual(codes(ken), ['ok:physics', 'info:depth']);
  assert.equal(ken[1].text, '剑山针长 1.2 cm，多出的部分不算入深');
  const free = stabilityHints(fake({ depth: 8.15 }), request({ depth: 8.7 }));
  assert.equal(free[1].text, '这里最多插到 8.2 cm，再深会碰到瓶壁或瓶底');
  assert.equal(stabilityHints(fake({ depth: 4.96 }), request({ depth: 5 })).length, 1);
  const buried = stabilityHints(fake({ visible: 0.5 }), request());
  assert.deepEqual(codes(buried), ['ok:physics', 'warn:visible']);
});

test('物理吸附偏离控件点超过 0.25 cm 才提示；开窗只比方位角', () => {
  const moved = stabilityHints(fake({ insertPoint: { x: 0, z: 0.3 } }), request());
  assert.equal(moved[1].text, '物理接口把插点移到「居中」（偏 0.3 cm）');
  assert.equal(stabilityHints(fake({ insertPoint: { x: 0, z: 0.2 } }), request()).length, 1);
  const sameAz = fake({ mechanic: 'window', entry: { x: 0, y: 9, z: 3.78 }, insertPoint: { x: 0, z: 3.78 } });
  assert.equal(stabilityHints(sameAz, request({ insertPoint: { x: 0, z: 2.4 } })).length, 1);
  const turned = fake({ mechanic: 'window', entry: { x: 2, y: 9, z: 2 }, insertPoint: { x: 2, z: 2 } });
  assert.equal(stabilityHints(turned, request({ insertPoint: { x: 0, z: 2 } }))[1].text, '窗洞方位被收到 45°（偏 45°）');
});

test('整盆：只报和当前枝有关的碰撞与交叉，危险排在前面', () => {
  const layout = {
    collisions: [{ a: 'ref', b: 'active' }, { a: 'x', b: 'y' }],
    crossings: [{ a: 'active', b: 'y' }],
  };
  const names = new Map([['ref', '参照枝'], ['y', '叶']]);
  const hints = stabilityHints(fake({ requestedTilt: 20, tilt: 8 }), request(), layout, names);
  assert.deepEqual(codes(hints), ['ok:physics', 'danger:collision', 'warn:tilt', 'warn:crossing']);
  assert.equal(hints[1].text, '和「参照枝」插在同一处');
  assert.equal(hints[3].text, '和「叶」的茎交叉');
});

test('接触点中文名去重', () => {
  const r = fake({ contacts: [{ kind: 'rim' }, { kind: 'wall' }, { kind: 'rim' }] });
  assert.deepEqual(contactNames(r), ['瓶口', '瓶壁']);
});

test('真实接口：复现 Cursor 截图里的瓶心浅插和靠瓶口深插', () => {
  const cfg = mechanicFromVessel(cursorDemoBowl, 'free');
  const adapter = createPhysicsAdapter({ vessel: cursorDemoBowl, cfg, stem: rose });
  const center = adapter.update({ x: 0, z: 0, depth: 1.8, mode: 'free' });
  assert.equal(center.layout, null);
  assert.equal(center.resolved.stability.score, 26);
  assert.equal(Math.round(center.resolved.tilt), 4);
  assert.equal(center.level, 'danger');
  assert.equal(center.hints[0].text, '插得太浅，容易倒');
  assert.ok(Math.abs(center.resolved.visible - 42.2) < 1e-9);
  const rim = adapter.update({ x: 0, z: 7.37, depth: 8.7, mode: 'free' });
  assert.equal(rim.resolved.stability.score, 96);
  assert.equal(Math.round(rim.resolved.tilt), 42);
  assert.equal(rim.hints[0].text, '靠瓶口支撑');
  assert.equal(rim.level, 'ok');
});

test('适配器：有其他花枝时走 recomputeArrangement，输入不变不重算', () => {
  const cfg = mechanicFromVessel(V.ring, 'basket');
  const ref = { id: 'ref', name: '参照枝', type: 'rose', length: 30, tilt: 0, insertPoint: { x: 0, z: 0 }, depth: 6 };
  const adapter = createPhysicsAdapter({ vessel: V.ring, cfg, stem: { ...rose, tilt: 10 }, others: [ref] });
  const detail = { x: 0, z: 0, depth: 6, mode: 'ring' };
  const first = adapter.update(detail);
  assert.equal(first.layout.stems.length, 2);
  assert.equal(first.resolved.id, 'active');
  assert.ok(first.hints.some(h => h.code === 'collision' && h.text === '和「参照枝」插在同一处'));
  assert.equal(adapter.update({ ...detail }), first);
  adapter.setOthers([]);
  const alone = adapter.update(detail);
  assert.notEqual(alone, first);
  assert.equal(alone.layout, null);
  adapter.setScene({ cfg });
  assert.notEqual(adapter.update(detail), alone);
});

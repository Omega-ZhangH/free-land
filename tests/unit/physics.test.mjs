// physics.js 纯函数单元测试（node --test，无浏览器）
import test from 'node:test';
import assert from 'node:assert/strict';
import { thetaAt, Spine, spinePts, toWorld, segSeg, stabilityOf, droopDeg, insertSamples, PHYS, DROOP_MAX } from '../../src/physics.js';

const D2R = Math.PI / 180;
const near = (a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} expected ${b}, got ${a}`);

test('thetaAt：入口以下不弯、端点值、零 / 负长度不产生 NaN', () => {
  assert.equal(thetaAt(0, 30, 1, 1), 0);
  assert.equal(thetaAt(-5, 30, 1, 1), 0);
  near(thetaAt(30, 30, 0.5, 0.2), 0.7);
  near(thetaAt(60, 30, 0.5, 0.2), 0.7, 1e-12, '超出 L 保持末端角');
  near(thetaAt(15, 30, 0.4, 0), 0.2, 1e-12, '均匀弯曲线性');
  for (const L of [0, -3]) { const v = thetaAt(1, L, 0.3, 0.1); assert.ok(Number.isFinite(v)); near(v, 0.4); }
  assert.equal(thetaAt(NaN, 30, 1, 1), 0);
});

test('Spine：直茎 = 直线；弧长守恒；末端外推方向正确', () => {
  const s = new Spine(40, 0, 0, 41);
  for (const y of [0, 10, 40]) { const o = s.sample(y); near(o.cy, y, 1e-9); near(o.cz, 0, 1e-9); }
  const b = new Spine(40, 60 * D2R, 0, 41, 400);
  // 中点积分：点间距离 ≈ 步长 → 总弧长 ≈ 40
  let len = 0, p = b.sample(0), prev = { cy: p.cy, cz: p.cz };
  for (let i = 1; i <= 400; i++) { const q = b.sample(40 * i / 400); len += Math.hypot(q.cy - prev.cy, q.cz - prev.cz); prev = { cy: q.cy, cz: q.cz }; }
  near(len, 40, 0.05, '弧长');
  const end = { ...b.sample(41) }, far = { ...b.sample(51) };
  near(Math.atan2(far.cz - end.cz, far.cy - end.cy), 60 * D2R, 1e-6, '外推沿末端切向');
  // 圆弧：均匀曲率 θB 时末端 = (L sinθ/θ, L(1−cosθ)/θ)
  const th = 60 * D2R, o = b.sample(40);
  near(o.cy, 40 * Math.sin(th) / th, 0.05); near(o.cz, 40 * (1 - Math.cos(th)) / th, 0.05);
});

test('Spine.point：横向偏移沿法线', () => {
  const s = new Spine(20, 90 * D2R, 0, 21, 200);
  const v = s.point({ x: 1, y: 20, z: 0.5 });
  const o = s.sample(20);
  near(v.x, 1); near(v.y, o.cy - 0.5 * o.s, 1e-9); near(v.z, o.cz + 0.5 * o.c, 1e-9);
});

test('spinePts：u 升序、首点为入口、与 Spine 一致', () => {
  const pts = spinePts(30, 40 * D2R, 10 * D2R, [0, 0.5, 1]);
  assert.equal(pts.length, 3);
  assert.deepEqual(pts[0], [0, 0, 0]);
  const s = new Spine(30, 40 * D2R, 10 * D2R, 31, 640);
  const e = s.sample(30);
  near(pts[2][1], e.cy, 0.05); near(pts[2][2], e.cz, 0.05);
  assert.ok(pts[1][1] > 0 && pts[1][1] < pts[2][1]);
  // u 超过 1 时补末端点
  assert.equal(spinePts(10, 0, 0, [0.2, 2, 3]).length, 3);
});

test('toWorld：倾斜 / 朝向与 YXZ 欧拉一致', () => {
  const P = [1, 2, 3];
  assert.deepEqual(toWorld([0, 10, 0], P, 0, 0).map(v => +v.toFixed(9)), [1, 12, 3]);
  const w = toWorld([0, 10, 0], P, 90 * D2R, 0); near(w[0], 1); near(w[1], 2); near(w[2], 13);
  const w2 = toWorld([0, 10, 0], P, 90 * D2R, 90 * D2R); near(w2[0], 11); near(w2[1], 2); near(w2[2], 3);
  const out = [0, 0, 0]; assert.equal(toWorld([0, 1, 0], P, 0, 0, out), out, 'out 复用');
});

test('segSeg：相交 / 平行 / 退化为点', () => {
  let r = segSeg([-1, 0, 0], [1, 0, 0], [0, -1, 1], [0, 1, 1]);
  near(r.d, 1); near(r.s, 0.5); near(r.t, 0.5);
  r = segSeg([0, 0, 0], [10, 0, 0], [0, 2, 0], [10, 2, 0]);
  near(r.d, 2, 1e-9, '平行');
  r = segSeg([0, 0, 0], [0, 0, 0], [3, 4, 0], [3, 4, 0]);
  near(r.d, 5, 1e-9, '两点');
  assert.ok(Number.isFinite(r.s) && Number.isFinite(r.t));
  r = segSeg([0, 0, 0], [10, 0, 0], [12, 1, 0], [20, 1, 0]);
  near(r.d, Math.hypot(2, 1), 1e-9, '端点最近');
});

test('stabilityOf：居中稳定、偏出会倒、零质量 / 零半径返回 valid:false', () => {
  const sup = { r: 4, m: 500, y: 5 };
  let s = stabilityOf([], sup);
  assert.equal(s.valid, true); near(s.off, 0); near(s.margin, 1); assert.equal(s.tips, false); near(s.mass, 500);
  s = stabilityOf([{ m: 500, x: 10, y: 20, z: 0 }], sup);
  near(s.com[0], 5); near(s.off, 5); assert.equal(s.tips, true); assert.ok(s.margin < 0);
  for (const bad of [{ r: 0, m: 100, y: 0 }, { r: -1, m: 100, y: 0 }, { r: 4, m: 0, y: 0 }]) {
    const z = stabilityOf([], bad);
    assert.equal(z.valid, false); assert.equal(z.tips, false);
    for (const v of [z.off, z.margin, ...z.com]) assert.ok(Number.isFinite(v));
  }
  assert.equal(stabilityOf([{ m: NaN, x: 0, y: 0, z: 0 }], sup).valid, false);
});

test('droopDeg：重花头更垂、越水平越垂、范围', () => {
  assert.ok(droopDeg('hydrangea', 60) > droopDeg('rose', 60));
  assert.ok(droopDeg('rose', 80) > droopDeg('rose', 10));
  near(droopDeg('hydrangea', 90), PHYS.hydrangea.w * DROOP_MAX);
  near(droopDeg('hydrangea', 200), droopDeg('hydrangea', 90), 1e-12, '倾斜截断到 90°');
  assert.ok(droopDeg('unknown', 45) > 0);
});

test('insertSamples：随插入深度增加，10–48', () => {
  assert.equal(insertSamples(0), 10);
  assert.equal(insertSamples(15), 10);
  assert.ok(insertSamples(23) > 10);
  assert.equal(insertSamples(1000), 48);
  assert.equal(insertSamples(NaN), 10);
  let prev = 0; for (let l = 0; l < 100; l += 3) { const n = insertSamples(l); assert.ok(n >= prev); prev = n; assert.ok(l / n <= 1.5 || n === 48); }
});

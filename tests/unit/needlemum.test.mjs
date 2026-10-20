// 真 3D 绿针菊（src/models3d/needlemum.js）：注册、形态（完整球、放射、钩瓣、花托相连）、三档面数、换色。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class {
  postMessage() {}
};
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { NEEDLEMUM, petalLayout, tubePetals, HEAD_R, HEAD_C } from '../../src/models3d/needlemum.js';
import { rng } from '../../src/geom.js';

const BUDGET = { 1: 150000, 0.85: 110000, 0.6: 70000 };
const triangles = (g) => {
  let n = 0;
  g.traverse((o) => {
    if (o.isMesh) n += o.geometry.index.count / 3;
  });
  return n;
};

test('注册为精细模型，进 QUALITY_TYPES', () => {
  assert.equal(PLANTS.needlemum, NEEDLEMUM.needlemum);
  assert.equal(PLANTS.needlemum.tag, '精细建模');
  assert.ok(QUALITY_TYPES.has('needlemum'));
  const g = buildPlant('needlemum', 50, 3, PLANTS.needlemum.colors[0]);
  assert.equal(g.userData.type, 'needlemum');
  assert.equal(g.userData.modelDetail.tier, 'high');
  // 颜色是绿色：G 通道最大
  const c = new THREE.Color(PLANTS.needlemum.colors[0]);
  assert.ok(c.g > c.r && c.g > c.b);
});

test('多个种子：顶点有限、一枝一头、数百枚花瓣、少量叶', () => {
  for (const seed of [1, 2, 5, 9]) {
    const g = buildPlant('needlemum', 50, seed, '#a8d414');
    g.traverse((o) => {
      if (!o.isMesh) return;
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    });
    assert.equal(g.userData.stats.heads, 1);
    assert.ok(g.userData.stats.petals >= 400);
    assert.ok(g.userData.stats.leaves >= 5 && g.userData.stats.leaves <= 8);
  }
});

// 形态在花头局部坐标里检查（花托中心为原点，+Y 为花轴，球心在 (0, HEAD_C, 0)）
function headPoints() {
  const list = petalLayout(540, rng(7));
  const geo = tubePetals(list, 18, 6);
  const p = geo.attributes.position;
  const C = new THREE.Vector3(0, HEAD_C, 0);
  const v = new THREE.Vector3();
  const pts = [];
  for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).clone().sub(C));
  return { list, pts };
}

test('花头是完整的球：各方向外缘半径一致，高宽比接近 1（不是平顶圆柱 / 碗）', () => {
  const { pts } = headPoints();
  // 按方向分 12 个极角带，取每带最远点
  const far = new Array(12).fill(0);
  for (const q of pts) {
    const th = Math.acos(Math.max(-1, Math.min(1, q.y / q.length())));
    const k = Math.min(11, Math.floor((th / Math.PI) * 12));
    far[k] = Math.max(far[k], q.length());
  }
  // 0°–135° 每个带都要到球面附近（顶部不平、下半球不空）
  for (let k = 0; k < 9; k++) assert.ok(far[k] > HEAD_R * 0.85 && far[k] < HEAD_R * 1.15, `band ${k}: ${far[k].toFixed(2)}`);
  const box = new THREE.Box3().setFromPoints(pts);
  const s = box.getSize(new THREE.Vector3());
  const ratio = s.y / Math.max(s.x, s.z);
  assert.ok(ratio > 0.82 && ratio < 1.1, `高宽比 ${ratio.toFixed(2)}`);
  // 不是散须烟花：外缘半径的离散度小
  const rs = pts.map((q) => q.length()).sort((a, b) => a - b);
  assert.ok(rs[rs.length - 1] < HEAD_R * 1.25);
});

test('v2：花心短瓣更密，外圈伸出长度错开（边缘不是整齐圆剪影）', () => {
  const { list } = headPoints();
  const center = list.filter((o) => o.yellow);
  assert.ok(center.length >= 140, `花心瓣 ${center.length}`);
  const outer = list.filter((o) => !o.yellow && o.theta > 1.0).map((o) => o.len);
  const m = outer.reduce((a, b) => a + b, 0) / outer.length;
  const sd = Math.sqrt(outer.reduce((a, b) => a + (b - m) ** 2, 0) / outer.length);
  assert.ok(sd / m > 0.05, `外圈长度变异 ${(sd / m).toFixed(3)}`);
});

test('花瓣从花心放射且彼此相连：起点都在花托 / 球心附近，没有脱离的中心球', () => {
  const { list } = headPoints();
  for (const o of list) {
    const r = o.p0.clone().sub(new THREE.Vector3(0, HEAD_C, 0)).length();
    assert.ok(r < 3.6, `起点离球心 ${r.toFixed(2)}`);
    assert.ok(o.p0.y > 0.5, '起点在花托以上');
  }
  // 下半球瓣（极角 > 100°）的起点贴近花托
  const low = list.filter((o) => o.theta > 2.0);
  assert.ok(low.length > 40);
  for (const o of low) assert.ok(o.p0.y < HEAD_C, '下半球瓣从花托边出发');
});

test('瓣尖弯成钩：每枚都有末段卷曲，转角 ≥ 100°', () => {
  const { list } = headPoints();
  for (const o of list) {
    assert.ok(o.curl >= 1.75, `curl ${o.curl}`);
    assert.ok(o.hook > 0.1 && o.hook < 0.65);
    assert.ok(Math.abs(o.bendDir.dot(o.d)) < 1e-6 + 1e-3);
  }
});

test('三档三角形在预算内且逐档递减（高档 ≤ 15 万）', () => {
  const n = {};
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    try {
      n[q] = triangles(buildPlant('needlemum', 50, 3, '#a8d414'));
    } finally {
      setPlantQuality(1);
    }
    assert.ok(n[q] <= BUDGET[q], `q=${q}: ${n[q]}`);
  }
  assert.ok(n[1] > n[0.85] && n[0.85] > n[0.6]);
  console.log('needlemum triangles', JSON.stringify(n));
});

test('换色只改花瓣，花托 / 叶不变；花头缩放可用', () => {
  const g = buildPlant('needlemum', 50, 3, '#a8d414');
  const others = g.children.filter((m) => !g.userData.accent.includes(m.material)).map((m) => m.material.color.getHex());
  for (const c of PLANTS.needlemum.colors) {
    setPlantColor(g, c);
    assert.equal(g.userData.accent[0].color.getHexString(), new THREE.Color(c).getHexString());
  }
  assert.deepEqual(g.children.filter((m) => !g.userData.accent.includes(m.material)).map((m) => m.material.color.getHex()), others);
  const h = buildPlant('needlemum', 50, 3, '#a8d414', 1.3);
  assert.ok(Math.abs(h.userData.headScale - 1.3) < 1e-6);
});

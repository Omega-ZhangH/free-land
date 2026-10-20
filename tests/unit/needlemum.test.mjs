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
  const list = petalLayout(620, rng(7));
  const geo = tubePetals(list, 13, 6);
  const p = geo.attributes.position;
  const C = new THREE.Vector3(0, HEAD_C, 0);
  const v = new THREE.Vector3();
  const pts = [];
  for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).clone().sub(C));
  return { list, pts };
}

test('侧形：偏扁半球 + 外圈，厚度 = 宽度 0.75–0.85（防平顶圆柱 / 碗 / 散须烟花）', () => {
  const { pts } = headPoints();
  const box = new THREE.Box3().setFromPoints(pts);
  const s = box.getSize(new THREE.Vector3());
  const W = Math.max(s.x, s.z);
  const ratio = s.y / W;
  assert.ok(ratio >= 0.75 && ratio <= 0.85, `高宽比 ${ratio.toFixed(3)}`);
  // 按到花轴的水平距离分环，取每环最高点 → 顶部轮廓
  const topAt = (r0, r1) => {
    let m = -Infinity;
    for (const q of pts) {
      const r = Math.hypot(q.x, q.z);
      if (r >= r0 && r < r1) m = Math.max(m, q.y);
    }
    return m;
  };
  const yMax = box.max.y;
  const top0 = topAt(0, 1.2);
  const topMid = topAt(0.55 * (W / 2), 0.7 * (W / 2));
  const topEdge = topAt(0.85 * (W / 2), W);
  // 防碗形：花心不凹，中央就是最高处附近
  assert.ok(top0 > yMax - 0.6, `花心 ${top0.toFixed(2)} vs 最高 ${yMax.toFixed(2)}`);
  // 防平顶圆柱：从中心到边缘逐步下降成穹顶
  assert.ok(top0 - topMid > 0.8, `穹顶落差（中） ${(top0 - topMid).toFixed(2)}`);
  assert.ok(topMid - topEdge > 0.8, `穹顶落差（边） ${(topMid - topEdge).toFixed(2)}`);
  // 防散须烟花：没有远远伸出去的须，外缘都在半宽 1.4 倍以内
  const rs = pts.map((q) => q.length());
  assert.ok(Math.max(...rs) < HEAD_R * 1.4, `最远 ${Math.max(...rs).toFixed(2)}`);
  // 上半部密：中心线以上的点数多于以下
  const above = pts.filter((q) => q.y > 0).length;
  assert.ok(above > pts.length * 0.55, `上半部占比 ${(above / pts.length).toFixed(2)}`);
});

test('v3：下部露出花托和一截花茎（花托下方轴心附近没有花瓣）', () => {
  const { pts } = headPoints();
  // 局部坐标里花托中心在 y = -HEAD_C；花托下沿及以下 1.6 cm 半径内应为空
  const blocked = pts.filter((q) => q.y + HEAD_C < 0.6 && Math.hypot(q.x, q.z) < 1.6).length;
  assert.equal(blocked, 0);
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
  // 外圈平伸瓣从花托上沿出发
  const low = list.filter((o) => o.droop > 0);
  assert.ok(low.length > 40, `外圈瓣 ${low.length}`);
  for (const o of low) assert.ok(o.p0.y < HEAD_C, '外圈瓣从花托上沿出发');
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

test('v4：外圈瓣向下 10°–35°、微弯，长度与角度错开（不是水母裙边）', () => {
  const { list } = headPoints();
  const ring = list.filter((o) => o.tilt > 0);
  assert.ok(ring.length > 40, `外圈 ${ring.length}`);
  const deg = ring.map((o) => (o.tilt * 180) / Math.PI);
  for (const a of deg) assert.ok(a >= 10 && a <= 35, `下倾 ${a.toFixed(1)}°`);
  for (const o of ring) {
    assert.ok(o.droop < 0.1, `下垂率 ${o.droop}`);
    assert.ok(o.len < 5, `外圈长 ${o.len.toFixed(2)}（v3 为 4.8–6.6）`);
  }
  const sd = (xs) => {
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
  };
  assert.ok(sd(deg) > 5, `角度离散 ${sd(deg).toFixed(1)}°`);
  assert.ok(sd(ring.map((o) => o.len)) > 0.4, '长度错开');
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

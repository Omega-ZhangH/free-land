// P1-8：整束花的包围球取景后，每枝最高点都落在画布内（横向、纵向同时满足）。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { frameSpherePose, sphereFromAabb } from '../../src/app/framing.js';
import { lengthForProportion, PROP_LO, PROP_HI, PROP_TARGET } from '../../src/app/stem-length.js';

function project(pose, aspect, point) {
  const cam = new THREE.PerspectiveCamera(pose.fov, aspect, 0.1, 8000);
  cam.position.set(...pose.pos);
  cam.lookAt(...pose.target);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return new THREE.Vector3(...point).project(cam);
}

/** 一组花枝最高点 + 器皿盒子 → 包围球 → 各视角投影 */
function frameTips(tips, aspect, view, extra = {}) {
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of tips) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  // 器皿占住桌面附近，避免球只包住花尖
  min = [Math.min(min[0], -8), Math.min(min[1], 0), Math.min(min[2], -8)];
  max = [Math.max(max[0], 8), Math.max(max[1], 25), Math.max(max[2], 8)];
  const sph = sphereFromAabb(min, max, 1.04);
  const pose = frameSpherePose(view, { ...sph, aspect, margin: 0.24, ...extra });
  return { sph, pose, ndc: tips.map(p => project(pose, aspect, p)) };
}

test('包围球取景：所有花枝最高点的投影都在画布内', () => {
  // 五枝高低不一，最高点故意偏到画面一侧（朝镜头的花头最容易被上沿裁掉）
  const tips = [
    [4, 104, -6],
    [-16, 92, 18],
    [20, 86, 10],
    [-8, 64, -14],
    [12, 52, 16],
  ];
  for (const aspect of [1440 / 844, 1.6, 0.85, 390 / 700, 0.5]) {
    for (const view of ['front', 'side', 'top']) {
      const { ndc } = frameTips(tips, aspect, view);
      for (const v of ndc) {
        assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1, `${view} aspect ${aspect.toFixed(2)} ndc ${v.x.toFixed(3)},${v.y.toFixed(3)}`);
        assert.ok(v.z < 1, '点在近裁面之后');
      }
    }
  }
});

test('包围球取景：宽花束靠横向拉远，高花束靠纵向拉远', () => {
  const wide = frameTips([[-48, 30, 0], [48, 36, 4], [0, 28, 20]], 0.55, 'front');
  const tall = frameTips([[0, 120, 0], [6, 40, 4]], 1.5, 'front');
  assert.ok(wide.pose.dist > tall.pose.dist * 0.5);
  // 宽花束的左右端点不能出画
  for (const v of wide.ndc) assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
  for (const v of tall.ndc) assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
  // 工作室视角（fov 32）同样把最高点留在画布内
  const studio = frameTips([[0, 110, 0], [14, 70, -10]], 1.3, 'front', { fov: 32 });
  for (const v of studio.ndc) assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
});

test('包围球取景：可用 az 覆盖正面方位角', () => {
  const pose = frameSpherePose('front', { center: [0, 20, 0], radius: 20, az: 0 });
  assert.ok(Math.abs(pose.pos[0]) < 1e-9);
  assert.ok(pose.pos[2] > 0);
});

test('默认枝长按 1.5–2× 估算，并夹在花材枝长范围内', () => {
  // 25 cm 竹筒、多头花头余量 12 cm：不采用模型真实茎长 110
  const lily = lengthForProportion({ ratioBase: 25, entryY: 25, tiltDeg: 18, headCm: 12, min: 4, max: 110 });
  assert.ok(lily < 40 && lily >= 4, `lily ${lily}`);
  const cos = Math.cos(18 * Math.PI / 180);
  const lilyRatio = (25 + (lily + 12) * cos) / 25;
  assert.ok(lilyRatio >= PROP_LO - 0.05 && lilyRatio <= PROP_HI + 0.05, `lily ratio ${lilyRatio}`);
  // 切花玫瑰花头余量小，仍然落在带内，且不是 60 cm 的真实茎长
  const rose = lengthForProportion({ ratioBase: 25, entryY: 25, tiltDeg: 18, headCm: 4, min: 4, max: 110 });
  assert.ok(rose < 60 && rose > lily);
  const roseRatio = (25 + (rose + 4) * cos) / 25;
  assert.ok(roseRatio >= PROP_LO - 0.05 && roseRatio <= PROP_HI + 0.05, `rose ratio ${roseRatio}`);
  // 扫描枝真实长度更短：夹到上限，不把模型拉长
  assert.equal(lengthForProportion({ ratioBase: 25, entryY: 25, headCm: 2, min: 6, max: 12 }), 12);
  // 目标短于下限时停在下限
  assert.equal(lengthForProportion({ ratioBase: 8, entryY: 8, headCm: 20, min: 4, max: 110 }), 4);
  assert.equal(PROP_TARGET, 1.7);
});

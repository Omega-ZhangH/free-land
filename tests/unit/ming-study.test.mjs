import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildQuanYi, buildHangingScroll, buildLatticeDoors } from '../../src/stage/ming-study.js';

test('圈椅：深色木、连续椅圈、藤屉、比例像明式圈椅', () => {
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2014 });
  const chair = buildQuanYi(wood);
  const named = {};
  chair.traverse((o) => { if (o.isMesh) named[o.name] = (named[o.name] || 0) + 1; });
  assert.equal(named['ming-chair-back'], 1, '椅圈是一整条');
  assert.ok(named['ming-chair-leg'] >= 6, '四腿，后腿一木连到椅圈');
  assert.ok(named['ming-chair-splat'] >= 1);
  assert.ok(named['ming-chair-seat'] === 1);
  const box = new THREE.Box3().setFromObject(chair);
  const size = box.getSize(new THREE.Vector3());
  assert.ok(size.y > 94 && size.y < 104, `通高约 1 m ${size.y}`);
  assert.ok(size.x > 58 && size.x < 72, `宽 ${size.x}`);
  assert.ok(size.z > 48 && size.z < 64, `深 ${size.z}`);
  let back = null;
  chair.traverse((o) => { if (o.name === 'ming-chair-back') back = o; });
  assert.equal(back.material, wood, '椅圈和书案同一种深色木');
  // 椅圈前端是扶手高度，后中是搭脑，中间没有折角
  const pos = back.geometry.attributes.position;
  let frontY = Infinity, backY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) > 20) frontY = Math.min(frontY, pos.getY(i));
    if (Math.abs(pos.getX(i)) < 3) backY = Math.max(backY, pos.getY(i));
  }
  assert.ok(frontY > 62 && frontY < 72, `扶手高 ${frontY}`);
  assert.ok(backY > 94, `搭脑高 ${backY}`);
  chair.traverse((o) => { if (o.isMesh) assert.equal(o.castShadow, false, o.name); });
});

test('立轴与格扇的结构', () => {
  const s = buildHangingScroll(82, 232);
  const names = new Set();
  s.traverse((o) => names.add(o.name));
  for (const n of ['ming-hanging', 'ming-hanging-silk', 'ming-hanging-roller']) assert.ok(names.has(n), n);
  const silk = s.children.find((o) => o.name === 'ming-hanging-silk');
  assert.equal(silk.geometry.parameters.width, 82);
  assert.equal(silk.geometry.parameters.height, 232);
  const doors = buildLatticeDoors(150, 290);
  let bars = 0, paper = 0;
  doors.traverse((o) => { if (o.name === 'ming-casement-bar') bars++; if (o.name === 'ming-casement-paper') paper++; });
  assert.equal(paper, 3, '三扇');
  assert.ok(bars > 30, bars);
});

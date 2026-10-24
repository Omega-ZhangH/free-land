import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildMingRoom, buildPhotoStage, MING_ROOM, STAGE_B } from '../../src/stage/photo-stages.js';

test('default study furniture has no pairwise Box3 overlap', () => {
  const room = buildMingRoom();
  room.updateMatrixWorld(true);
  const furniture = [];
  room.traverse((node) => {
    if (node.name === 'ming-desk' || node.name === 'ming-chair') {
      furniture.push({ name: node.name, box: new THREE.Box3().setFromObject(node) });
    }
  });
  assert.ok(furniture.length >= 2);
  const tolerance = 0.25;
  for (let i = 0; i < furniture.length; i++) {
    for (let j = i + 1; j < furniture.length; j++) {
      const a = furniture[i].box, b = furniture[j].box;
      const overlapX = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const overlapY = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
      const overlapZ = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      assert.ok(!(overlapX > tolerance && overlapY > tolerance && overlapZ > tolerance), `${furniture[i].name}/${furniture[j].name} overlap`);
    }
  }
});

test('几架贴真后墙：无 hero 墙，台面后沿到 backZ 缝隙 8–20cm', () => {
  const room = buildMingRoom();
  let hero = null;
  room.traverse((o) => { if (o.name === 'ming-hero-wall') hero = o; });
  assert.equal(hero, null);

  const photo = buildPhotoStage('chinese_ming_table');
  assert.equal(photo.stand.group.position.x, MING_ROOM.standX);
  assert.equal(photo.stand.group.position.z, MING_ROOM.standZ);
  const backEdge = MING_ROOM.standZ - STAGE_B.topD / 2;
  const gap = backEdge - MING_ROOM.backZ;
  assert.ok(gap >= 8 && gap <= 20, `gap=${gap}`);
  assert.equal(MING_ROOM.standGap, gap);
});

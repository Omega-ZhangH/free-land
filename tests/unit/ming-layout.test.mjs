import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildMingRoom } from '../../src/stage/photo-stages.js';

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

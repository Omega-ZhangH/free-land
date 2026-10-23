import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlant } from '../../src/plants.js';

test('程序梅枝能过瓶口，小花沿枝散开', () => {
  const g = buildPlant('plumtwig', 108, 4, '#6e5640');
  assert.ok(g.userData.stemR <= 0.45, g.userData.stemR);
  assert.ok(g.userData.stats.blossoms >= 12, g.userData.stats.blossoms);
  assert.ok(g.userData.head.y > 80, g.userData.head.y);
  g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
});

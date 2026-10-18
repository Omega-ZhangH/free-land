import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANTS, buildPlant, setPlantColor } from '../../src/plants.js';
import { dataKeyOf, fieldOf, flowerVisible, setFlowerData } from '../../src/shop.js';

const data = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
const triangles = group => { let total = 0; group.traverse(o => { if (o.isMesh) total += o.geometry.index.count / 3; }); return total; };

setFlowerData(data);

test('rose cut is registered and visible', () => {
  assert.ok(PLANTS.rose_cut);
  assert.equal(flowerVisible('rose_cut', PLANTS), true);
});

test('rose cut maps to rose data', () => {
  assert.equal(dataKeyOf('rose_cut'), 'rose');
});

test('rose cut season is pending confirmation', () => {
  const season = fieldOf('rose_cut', 'season');
  assert.ok(season.value === '待确认' || season.source, 'season needs confirmation or a source');
});

test('rose cut has the requested plant parts', () => {
  const stats = buildPlant('rose_cut', 60, 3, '#c8102e').userData.stats;
  assert.ok(stats.petals >= 25);
  assert.equal(stats.leaves, 3);
  assert.equal(stats.leaflets, 15);
  assert.ok(stats.thorns <= 3);
});

test('rose cut stays within the triangle budget', () => {
  const count = triangles(buildPlant('rose_cut', 60, 3, '#c8102e'));
  assert.ok(count >= 8000 && count <= 40000, String(count));
});

test('rose cut height follows its default stem length', () => {
  const group = buildPlant('rose_cut', 60, 3, '#c8102e');
  let maxY = -Infinity;
  group.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); maxY = Math.max(maxY, o.geometry.boundingBox.max.y); } });
  assert.ok(maxY >= 60 && maxY <= 72, String(maxY));
});

test('recolour changes the accent while preserving the stem material', () => {
  const group = buildPlant('rose_cut', 60, 3, '#c8102e');
  const stemColour = group.userData.stemMat.color.getHex();
  setPlantColor(group, '#00ff00');
  assert.equal(group.userData.accent[0].color.getHex(), 0x00ff00);
  assert.equal(group.userData.stemMat.color.getHex(), stemColour);
});

test('rose cut is excluded from practice random sampling', () => {
  assert.equal(PLANTS.rose_cut.sample3d, true);
});

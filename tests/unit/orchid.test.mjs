// 蝴蝶兰重做：花朵数量、无叶、正面朝向轴、细节分级与单朵尺寸。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOrchidPlant } from '../../src/models3d/orchid.js';

const tris = (g) => { let n = 0; g.traverse(o => { if (o.isMesh) { const ge = o.geometry; n += (ge.index ? ge.index.count : ge.attributes.position.count) / 3; } }); return n; };

test('蝴蝶兰：5–10 朵开花、≥2 花苞、无叶、有 faceAxis', () => {
  const p = buildOrchidPlant('orchid', 42, 3, '#f7f4f0');
  const s = p.userData.stats;
  assert.ok(s.open >= 5 && s.open <= 10, `open=${s.open}`);
  assert.ok(s.buds >= 2);
  assert.equal(s.leaves, 0);
  assert.deepEqual(p.userData.faceAxis, [-1, 0, 0]);
});

test('蝴蝶兰：高细节三角形多于低细节且在预算内', () => {
  const hi = tris(buildOrchidPlant('orchid', 42, 3, '#fff', { tier: 'high', petalScale: 1, quality: 1 }));
  const lo = tris(buildOrchidPlant('orchid', 42, 3, '#fff', { tier: 'low', petalScale: 0.5, quality: 0.5 }));
  assert.ok(hi > lo, `${hi} vs ${lo}`);
  assert.ok(hi < 120000, `hi=${hi}`);
});

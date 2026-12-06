import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlant, PLANTS, refreshPlantOpening, setPlantColor } from '../../src/plants.js';
import { applyDeform, prepareDeform, Spine } from '../../src/physics.js';
import { validateWork } from '../../src/app/workformat.js';
import { appreciateColors, appreciateSpec } from '../../src/app/appreciate-logic.js';

const samples = [
  ['peony', 0.5, 40_000],
  ['treepeony', 0.5, 40_000],
  ['dahlia', 0.85, 30_000],
];

for (const [type, initial, limit] of samples) {
  test(`${type} 枝形、开放度和换色复用渲染缓冲`, () => {
    const entry = PLANTS[type];
    const g = buildPlant(type, entry.defLen, 1);
    assert.equal(entry.cat, 'main');
    assert.equal(refreshPlantOpening(g, { opening: initial }).pose, false);
    if (type === 'dahlia') assert.equal(entry.colors[0], '#c23882');

    const meshes = g.children.map(m => ({
      m, geometry: m.geometry, attrs: { ...m.geometry.attributes },
      index: m.geometry.index, instances: m.instanceMatrix,
    }));
    const def = prepareDeform(g);
    const widestPart = meshes.reduce((a, b) => a.attrs.position.count > b.attrs.position.count ? a : b);
    const pos = widestPart.attrs.position.array;
    const rest = def.meshes.find(({ m }) => m === widestPart.m).p0;
    assert.deepEqual(rest, pos);

    assert.equal(refreshPlantOpening(g, { opening: 0 }, def).pose, true);
    const budRadius = g.userData.headR;
    const budPose = pos.slice();
    applyDeform(def, new Spine(entry.defLen, 0.2, 0.1, def.ymax + 1), 0.4);
    assert.notDeepEqual(pos, budPose);
    assert.equal(refreshPlantOpening(g, { opening: 1 }, def).pose, true);
    assert.ok(g.userData.headR > budRadius * 1.5);
    assert.notDeepEqual(pos, budPose);
    assert.deepEqual(rest, pos);
    for (const { m, a0 } of def.inst) assert.deepEqual(a0, m.instanceMatrix.array);

    const colors = widestPart.attrs.color.array;
    const original = colors.slice();
    const full = pos.slice();
    const matrices = def.inst.map(({ a0 }) => a0.slice());
    setPlantColor(g, entry.colors[1]);
    assert.notDeepEqual(colors, original);
    const preset = colors.slice();
    setPlantColor(g, '#2244cc');
    assert.notDeepEqual(colors, preset);
    assert.deepEqual(pos, full);
    for (const [i, { m }] of def.inst.entries()) assert.deepEqual(m.instanceMatrix.array, matrices[i]);

    let triangles = 0;
    assert.equal(g.children.length, meshes.length);
    for (const { m, geometry, attrs, index, instances } of meshes) {
      assert.equal(m.parent, g);
      assert.equal(m.geometry, geometry);
      assert.equal(m.geometry.index, index);
      assert.equal(m.instanceMatrix, instances);
      for (const [name, attr] of Object.entries(attrs)) {
        assert.equal(m.geometry.getAttribute(name), attr);
      }
      assert.ok(attrs.position.array.every(Number.isFinite));
      triangles += (index?.count ?? attrs.position.count) / 3 * (m.isInstancedMesh ? m.count : 1);
    }
    assert.ok(triangles > 0 && triangles <= limit, String(triangles));
  });

  test(`${type} 的开放度通过作品校验和赏花参数`, () => {
    const ctx = { vessels: { bamboo: {} }, plants: PLANTS, templates: {}, lights: {} };
    const { stems } = validateWork({ vessel: 'bamboo', stems: [
      { type, opening: 0 }, { type, opening: 0.516 }, { type, opening: 'nope' },
    ] }, ctx);
    assert.deepEqual(stems.map(s => s.opening), [0, 0.52, undefined]);
    const { defLen, colors } = PLANTS[type];
    const spec = stem => appreciateSpec({ type, defLen, colors, stem });
    assert.equal(spec(stems[0]).bloom, true);
    assert.equal(spec(stems[0]).opening, 0);
    assert.equal(spec(stems[2]).opening, initial);
    assert.equal(spec().color, colors[0]);
    assert.deepEqual(appreciateColors(type).map(c => c.hex), colors);
  });
}

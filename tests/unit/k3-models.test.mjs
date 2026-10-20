// K3 鹤望兰精细模型：能建、有厚度、三角形在预算内、换色只动蓝色花瓣、画质分档、花头缩放不拉动茎。
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality } from '../../src/plants.js';
import { TRIANGLE_BUDGET } from '../../src/model-detail.js';

const tris = (g) => {
  let n = 0;
  g.traverse((o) => { if (o.isMesh) n += o.geometry.index ? o.geometry.index.count / 3 : 0; });
  return n;
};
const meshByRole = (g, role) => {
  let found = null;
  g.traverse((o) => { if (!found && o.isMesh && o.material?.userData?.role === role) found = o; });
  if (!found) throw new Error('missing ' + role);
  return found;
};
const bboxOf = (mesh) => {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox;
};
const dispose = (g) => {
  g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  for (const m of g.userData.accent || []) m.dispose();
};

test('鹤望兰注册为精细建模，沿用原来的蓝 / 青 / 紫', () => {
  const p = PLANTS.bird;
  assert.equal(p.name, '鹤望兰');
  assert.equal(p.tag, '精细建模');
  assert.equal(p.cat, 'line');
  assert.equal(p.defLen, 68);
  assert.deepEqual(p.colors, ['#2450c8', '#148a78', '#7a3cae']);
  assert.deepEqual(p.colorNames, ['蓝色', '青色', '紫色']);
});

test('能建出船形苞、橙色萼片和箭头花瓣，侧面像鸟头', () => {
  setPlantQuality(1);
  const g = buildPlant('bird', 68, 1, '#2450c8');
  assert.equal(g.userData.modelDetail.tier, 'high');
  assert.equal(g.userData.stats.spathe, 1);
  assert.ok(g.userData.stats.sepals >= 3);
  assert.ok(g.userData.stats.petals >= 2);
  assert.equal(g.userData.accent[0].userData.role, 'petal');
  assert.equal(g.userData.accent[0].color.getHexString(), '2450c8');

  const bract = bboxOf(meshByRole(g, 'bract'));
  const beak = bract.max.z - bract.min.z;
  const across = bract.max.x - bract.min.x;
  const deep = bract.max.y - bract.min.y;
  assert.ok(beak > 12, 'spathe should stick out sideways, z-span ' + beak);
  assert.ok(beak > across, 'spathe is a beak, not a disc');
  assert.ok(beak > deep * 3, 'spathe lies horizontal, not drooping, y-span ' + deep);
  assert.ok(deep > 1.2, 'spathe has vertical body, y-span ' + deep);

  const petal = meshByRole(g, 'petal');
  const pp = petal.geometry.attributes.position;
  let ax = pp.getX(0), ay = pp.getY(0), az = pp.getZ(0), far = -1;
  const pcx = (bboxOf(petal).max.x + bboxOf(petal).min.x) / 2;
  const pcy = (bboxOf(petal).max.y + bboxOf(petal).min.y) / 2;
  const pcz = (bboxOf(petal).max.z + bboxOf(petal).min.z) / 2;
  for (let i = 0; i < pp.count; i++) {
    const d = (pp.getX(i) - pcx) ** 2 + (pp.getY(i) - pcy) ** 2 + (pp.getZ(i) - pcz) ** 2;
    if (d > far) { far = d; ax = pp.getX(i); ay = pp.getY(i); az = pp.getZ(i); }
  }
  far = -1;
  let bx = ax, by = ay, bz = az;
  for (let i = 0; i < pp.count; i++) {
    const d = (pp.getX(i) - ax) ** 2 + (pp.getY(i) - ay) ** 2 + (pp.getZ(i) - az) ** 2;
    if (d > far) { far = d; bx = pp.getX(i); by = pp.getY(i); bz = pp.getZ(i); }
  }
  const arrowLen = Math.sqrt(far);
  const vx = bx - ax, vy = by - ay, vz = bz - az;
  let rad = 0;
  for (let i = 0; i < pp.count; i += 2) {
    const qx = pp.getX(i) - ax, qy = pp.getY(i) - ay, qz = pp.getZ(i) - az;
    const t = (qx * vx + qy * vy + qz * vz) / far;
    rad = Math.max(rad, Math.hypot(qx - t * vx, qy - t * vy, qz - t * vz));
  }
  assert.ok(arrowLen > 5.2, 'arrow reaches forward, length ' + arrowLen);
  assert.ok(rad < 1.05 && arrowLen > rad * 6, `arrow is a slender pair, length ${arrowLen} radius ${rad}`);

  const stem = bboxOf(meshByRole(g, 'stem'));
  const sepal = bboxOf(meshByRole(g, 'sepal'));
  assert.ok(sepal.max.y > stem.max.y + 3, 'orange sepals stand above the stem');
  assert.ok(stem.max.x - stem.min.x < 2.2 && stem.max.z - stem.min.z < 2.2, 'stem stays thick and straight');
  assert.ok(g.userData.stemR >= 0.5, 'stem is thick');

  const col = meshByRole(g, 'bract').geometry.attributes.color;
  let purple = 0;
  let green = 0;
  for (let i = 0; i < col.count; i += 5) {
    if (col.getX(i) > col.getY(i) + 0.08) purple++;
    if (col.getY(i) > col.getX(i) + 0.12) green++;
  }
  assert.ok(purple > 8 && green > 8, 'bract keeps a green body and a purple rim');
  dispose(g);
});

test('花瓣、萼片、苞片有厚度', () => {
  const g = buildPlant('bird', 68, 1, '#2450c8');
  for (const role of ['bract', 'sepal', 'petal']) {
    const mesh = meshByRole(g, role);
    const p = mesh.geometry.attributes.position;
    const n = mesh.geometry.attributes.normal;
    const step = Math.max(1, Math.floor(p.count / 24));
    let hits = 0;
    for (let i = 0; i < p.count; i += step) {
      const ix = p.getX(i), iy = p.getY(i), iz = p.getZ(i);
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      for (let j = 0; j < p.count; j++) {
        const d = Math.hypot(p.getX(j) - ix, p.getY(j) - iy, p.getZ(j) - iz);
        if (d < 0.03 || d > 0.42) continue;
        const nd = n.getX(j) * nx + n.getY(j) * ny + n.getZ(j) * nz;
        if (nd < -0.4) { hits++; break; }
      }
    }
    assert.ok(hits >= 4, role + ' thickness hits ' + hits);
  }
  dispose(g);
});

test('换色只改蓝色花瓣，萼片、苞片、雄蕊、茎不动', () => {
  const g = buildPlant('bird', 68, 1, '#2450c8');
  const sepal = meshByRole(g, 'sepal').material.color.getHexString();
  const bract = meshByRole(g, 'bract').material.color.getHexString();
  const stamen = meshByRole(g, 'stamen').material.color.getHexString();
  const stem = g.userData.stemMat.color.getHex();
  assert.equal(sepal, 'ff7424');
  setPlantColor(g, '#148a78');
  assert.equal(g.userData.accent[0].color.getHexString(), '148a78');
  assert.equal(g.userData.headColor, '#148a78');
  setPlantColor(g, '#7a3cae');
  assert.equal(g.userData.accent[0].color.getHexString(), '7a3cae');
  assert.equal(meshByRole(g, 'sepal').material.color.getHexString(), sepal);
  assert.equal(meshByRole(g, 'bract').material.color.getHexString(), bract);
  assert.equal(meshByRole(g, 'stamen').material.color.getHexString(), stamen);
  assert.equal(g.userData.stemMat.color.getHex(), stem);
  assert.notEqual(stamen, '7a3cae');
  dispose(g);
});

test('三角形在预算内，高中低画质递减', () => {
  setPlantQuality(1);
  const high = buildPlant('bird', 68, 2, '#2450c8');
  const hi = tris(high);
  setPlantQuality(0.85);
  const mid = buildPlant('bird', 68, 2, '#2450c8');
  const md = tris(mid);
  setPlantQuality(0.6);
  const low = buildPlant('bird', 68, 2, '#2450c8');
  const lo = tris(low);
  assert.ok(hi > md && md > lo, `tris high ${hi} mid ${md} low ${lo}`);
  assert.ok(hi >= 4000 && hi <= 60000, String(hi));
  assert.ok(hi < TRIANGLE_BUDGET);
  assert.equal(low.userData.modelDetail.tier, 'low');
  assert.equal(low.userData.modelDetail.castShadowSmall, false);
  let stamenShadow = false;
  low.traverse((o) => {
    if (o.isMesh && o.material?.userData?.role === 'stamen' && o.castShadow) stamenShadow = true;
  });
  assert.equal(stamenShadow, false);
  dispose(high); dispose(mid); dispose(low);
  setPlantQuality(1);
});

test('花头放大只胀花，茎的顶点不动', () => {
  setPlantQuality(1);
  const a = buildPlant('bird', 68, 4, '#2450c8', 1);
  const b = buildPlant('bird', 68, 4, '#2450c8', 1.6);
  const sig = (g) => {
    const p = meshByRole(g, 'stem').geometry.attributes.position;
    let s = 0;
    for (let i = 0; i < p.count; i += 7) s += p.getY(i);
    return s;
  };
  assert.equal(sig(a), sig(b));
  const span = (g) => {
    const box = bboxOf(meshByRole(g, 'petal'));
    return Math.hypot(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
  };
  assert.ok(span(b) > span(a) * 1.35, `petal span ${span(a)} -> ${span(b)}`);
  assert.ok(b.userData.headR > a.userData.headR);
  dispose(a); dispose(b);
});

const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.ImageData ??= class ImageData { constructor(data, width, height) { this.data = data; this.width = width; this.height = height; } };
import test from 'node:test';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { MODEL3D_TYPES } from '../../src/model-detail.js';
import { ORCHID } from '../../src/models3d/orchid.js';

test('orchid registration and deterministic flower metadata', () => {
  assert.equal(PLANTS.orchid, ORCHID.orchid); assert.ok(QUALITY_TYPES.has('orchid')); assert.ok(MODEL3D_TYPES.includes('orchid'));
  const a = buildPlant('orchid', 42, 9, '#f7f4f0'); const b = buildPlant('orchid', 42, 9, '#f7f4f0');
  assert.deepEqual(a.userData.orchid, b.userData.orchid);
  const meta = a.userData.orchid;
  assert.ok(meta.flowers >= 6 && meta.flowers <= 8, `flowers ${meta.flowers}`);
  assert.equal(meta.open + meta.buds, meta.flowers);
  assert.equal(meta.flowerStats.length, meta.flowers);
  assert.ok(meta.stemLength > 30);
  for (let i = 0; i < meta.open; i++) {
    const ratio = meta.flowerStats[i].diameter / meta.stemLength;
    assert.ok(ratio >= 1 / 6 && ratio <= 1 / 5, `flower ${i} diameter/stem=${ratio.toFixed(3)}`);
  }
  assert.ok(meta.flowerStats.every((x, i, ar) => i === 0 || x.size < ar[i - 1].size));
  assert.ok(a.userData.orchid.tip.y < a.userData.orchid.apex.y, 'arch tip should hang below apex');
  let leaves = 0; a.traverse(o => { if (o.isMesh && /leaf/i.test(o.name)) leaves++; }); assert.equal(leaves, 0);
});

test('orchid tiers and color switching', () => {
  const tri = g => { let n = 0; g.traverse(o => { if (o.isMesh && o.geometry.index) n += o.geometry.index.count / 3; }); return n; };
  setPlantQuality(1); const hi = buildPlant('orchid', 42, 2, '#f7f4f0'); setPlantQuality(0.6); const lo = buildPlant('orchid', 42, 2, '#f7f4f0'); setPlantQuality(1);
  assert.ok(tri(hi) > tri(lo) && tri(hi) < 60000); setPlantColor(hi, '#f2b6cf'); assert.ok(hi.userData.accent.some(m => m.color.getHexString() === 'f2b6cf'));
});

test('orchid flowers stay at pedicel tips after head scaling', () => {
  const g = buildPlant('orchid', 42, 9, '#f7f4f0', 1.4);
  g.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  for (const stat of g.userData.orchid.flowerStats) {
    const tip = g.localToWorld(stat.pedicelTip.clone());
    let best = Infinity; const box = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh || !o.name.startsWith(`orchid-${stat.index}-`) || o.name.endsWith('pedicel')) return;
      box.union(new THREE.Box3().setFromObject(o));
      const pos = o.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) best = Math.min(best, v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld).distanceTo(tip));
    });
    // 花朵（或花苞）的网格必须贴着花梗末端，且花梗末端落在花朵包围盒内
    assert.ok(best < 1.5, `flower ${stat.index} detached: ${best}`);
    assert.ok(box.expandByScalar(0.3).containsPoint(tip), `flower ${stat.index} tip outside flower`);
  }
});

test('orchid open flower faces the +Z front camera', () => {
  const g = buildPlant('orchid', 42, 3, '#f7f4f0');
  g.updateMatrixWorld(true);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  for (let i = 0; i < g.userData.orchid.open; i++) {
    const n = new THREE.Vector3(); let area = 0;
    g.traverse(o => {
      if (!o.isMesh || !new RegExp(`orchid-${i}-.*(?:sepal|petal|lip)$`).test(o.name)) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      for (let k = 0; k < idx.count; k += 3) {
        p.fromBufferAttribute(pos, idx.getX(k)).applyMatrix4(o.matrixWorld);
        q.fromBufferAttribute(pos, idx.getX(k + 1)).applyMatrix4(o.matrixWorld);
        r.fromBufferAttribute(pos, idx.getX(k + 2)).applyMatrix4(o.matrixWorld);
        const c = q.clone().sub(p).cross(r.clone().sub(p));
        const a = c.length() * 0.5; if (a) n.addScaledVector(c.normalize(), a), area += a;
      }
    });
    assert.ok(area > 0 && n.normalize().z > 0.8, `flower ${i} normal z=${n.z}`);
  }
});

test('orchid consecutive open flower centres have readable spacing', () => {
  const g = buildPlant('orchid', 42, 9, '#f7f4f0');
  const stats = g.userData.orchid.flowerStats.filter(s => s.open);
  for (let i = 1; i < stats.length; i++) {
    const distance = stats[i].center.distanceTo(stats[i - 1].center);
    const avg = 0.5 * (stats[i].diameter + stats[i - 1].diameter);
    assert.ok(distance >= 0.72 * avg && distance <= 1.18 * avg, `flowers ${i - 1}/${i} spacing ${distance.toFixed(2)} vs diameter ${avg.toFixed(2)}`);
  }
});

test('orchid flower parts hang on the flower group near the sepals and petals', () => {
  const g = buildPlant('orchid', 42, 9, '#f7f4f0');
  g.updateMatrixWorld(true);
  const centerOf = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  for (const stat of g.userData.orchid.flowerStats) {
    const parts = [];
    g.traverse(o => {
      if (!o.isMesh || !o.name.startsWith(`orchid-${stat.index}-`) || /pedicel/.test(o.name)) return;
      parts.push(o);
    });
    const groupName = stat.open ? `orchid-${stat.index}-flower` : `orchid-${stat.index}-budgroup`;
    assert.ok(parts.length >= 1, `flower ${stat.index} has no parts`);
    for (const o of parts) assert.equal(o.parent?.name, groupName, `${o.name} parent`);
    if (!stat.open) continue;
    const sepals = parts.filter(o => /-sepal-\d$/.test(o.name));
    const petals = parts.filter(o => /-petal-\d$/.test(o.name));
    const sepalC = sepals.reduce((a, o) => a.add(centerOf(o)), new THREE.Vector3()).multiplyScalar(1 / sepals.length);
    const petalC = petals.reduce((a, o) => a.add(centerOf(o)), new THREE.Vector3()).multiplyScalar(1 / petals.length);
    const lim = 0.35 * stat.diameter;
    for (const o of parts) {
      const c = centerOf(o);
      const ds = c.distanceTo(sepalC), dp = c.distanceTo(petalC);
      assert.ok(ds <= lim && dp <= lim, `${o.name} dSep=${ds.toFixed(3)} dPet=${dp.toFixed(3)} lim=${lim.toFixed(3)}`);
    }
  }
});

function pedicelShape(mesh) {
  const pos = mesh.geometry.attributes.position;
  const p0 = new THREE.Vector3().fromBufferAttribute(pos, 0);
  let radial = 0;
  for (let k = 3; k < 40; k++) {
    if (new THREE.Vector3().fromBufferAttribute(pos, k).distanceTo(p0) < 1e-3) { radial = k; break; }
  }
  const ring = radial + 1;
  const centers = [];
  const radii = [];
  for (let start = 0; start + ring <= pos.count && centers.length < 40; start += ring) {
    const c = new THREE.Vector3();
    const pts = [];
    for (let j = 0; j < ring; j++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, start + j).applyMatrix4(mesh.matrixWorld);
      pts.push(p); c.add(p);
    }
    c.multiplyScalar(1 / ring);
    const step = centers.length ? c.distanceTo(centers[centers.length - 1]) : 0;
    if (centers.length && step > 0.8) break;
    centers.push(c);
    radii.push(pts.reduce((sum, p) => sum + p.distanceTo(c), 0) / pts.length);
  }
  let length = 0;
  for (let i = 1; i < centers.length; i++) length += centers[i].distanceTo(centers[i - 1]);
  return { length, radii, centers };
}

test('orchid pedicels are short, thin, light green, and stay in front of the stem', () => {
  const g = buildPlant('orchid', 42, 9, '#f7f4f0');
  g.updateMatrixWorld(true);
  let stem = null;
  g.traverse(o => { if (!stem && o.isMesh && o.name === 'orchid-stem') stem = o; });
  const pedicels = [];
  g.traverse(o => { if (o.isMesh && /pedicel/.test(o.name)) pedicels.push(o); });
  assert.ok(pedicels.length >= 6 && pedicels.length <= 8);
  for (const mesh of pedicels) {
    const [r, gv, b] = mesh.material.color.getHexString().match(/../g).map(h => parseInt(h, 16) / 255);
    const stemG = parseInt(stem.material.color.getHexString().slice(2, 4), 16) / 255;
    assert.ok(gv > 0.8 && gv > r + 0.05 && gv > b + 0.05, `${mesh.name} color ${mesh.material.color.getHexString()}`);
    assert.ok(gv > stemG + 0.2, mesh.name);
    assert.equal(mesh.parent?.isGroup && /^orchid-(?:\d+|tip)-node$/.test(mesh.parent.name), true, mesh.name);
    const { length, radii, centers } = pedicelShape(mesh);
    assert.ok(length >= 2 && length <= 3.5, `${mesh.name} length ${length.toFixed(2)}`);
    assert.ok(Math.min(...radii) >= 0.12 && Math.max(...radii) <= 0.15, `${mesh.name} radius ${Math.min(...radii).toFixed(3)}-${Math.max(...radii).toFixed(3)}`);
    assert.ok(centers.every(p => p.z >= -0.05), `${mesh.name} slips behind the stem`);
    assert.ok(centers[centers.length - 1].z > centers[0].z + 1, `${mesh.name} does not point toward the camera`);
  }
  for (const stat of g.userData.orchid.flowerStats) {
    const node = g.getObjectByName(`orchid-${stat.index}-node`);
    const off = stat.center.clone().sub(node.position);
    assert.ok(off.z > 1, `flower ${stat.index} pedicel z ${off.z.toFixed(2)}`);
    assert.ok(off.y < -0.7, `flower ${stat.index} pedicel does not droop (${off.y.toFixed(2)})`);
    assert.equal(Math.sign(off.x), 1, `flower ${stat.index} is not on the shared outer side`);
  }
});

test('orchid face points at the camera, lip forward-down, petals thin from the side', () => {
  const g = buildPlant('orchid', 42, 6, '#f7f4f0');
  g.updateMatrixWorld(true);
  const centerOf = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  for (const stat of g.userData.orchid.flowerStats) {
    if (!stat.open) continue;
    const petals = [];
    let lip = null;
    g.traverse(o => {
      if (!o.isMesh) return;
      if (new RegExp(`^orchid-${stat.index}-petal-\\d$`).test(o.name)) petals.push(o);
      if (o.name === `orchid-${stat.index}-lip`) lip = o;
    });
    assert.equal(petals.length, 2);
    const petalC = petals.reduce((a, o) => a.add(centerOf(o)), new THREE.Vector3()).multiplyScalar(1 / petals.length);
    const lipC = centerOf(lip);
    assert.ok(lipC.y < petalC.y - 0.02 * stat.diameter, `flower ${stat.index} lip not below the face`);
    assert.ok(lipC.z > petalC.z + 0.01 * stat.diameter, `flower ${stat.index} lip not in front of the face`);
    for (const o of petals) {
      const depth = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).z;
      const ratio = depth / stat.diameter;
      assert.ok(ratio >= 0.012 && ratio <= 0.08, `${o.name} side depth/diameter=${ratio.toFixed(3)}`);
    }
  }
});

test('orchid front is a moth orchid: wide side petals, Y sepals, lip and yellow callus', () => {
  const g = buildPlant('orchid', 42, 4, '#f7f4f0');
  g.updateMatrixWorld(true);
  const centerOf = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  const sizeOf = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  for (let i = 0; i < g.userData.orchid.open; i++) {
    const petals = [], sepals = [];
    let lip = null, callus = null;
    g.traverse(o => {
      if (!o.isMesh) return;
      if (new RegExp(`^orchid-${i}-petal-\\d$`).test(o.name)) petals.push(o);
      if (new RegExp(`^orchid-${i}-sepal-\\d$`).test(o.name)) sepals.push(o);
      if (o.name === `orchid-${i}-lip`) lip = o;
      if (o.name === `orchid-${i}-callus`) callus = o;
    });
    assert.equal(petals.length, 2);
    assert.equal(sepals.length, 3);
    petals.sort((a, b) => centerOf(a).x - centerOf(b).x);
    const left = centerOf(petals[0]), right = centerOf(petals[1]);
    const d0 = g.userData.orchid.flowerStats[i].diameter;
    assert.ok(left.x < right.x - 0.15 * d0, `flower ${i} petals are not left and right`);
    sepals.sort((a, b) => centerOf(b).y - centerOf(a).y);
    const dorsalSize = sizeOf(sepals[0]);
    assert.ok(dorsalSize.y > dorsalSize.x * 2, `dorsal sepal is not a narrow upright piece`);
    for (const petal of petals) assert.ok(sizeOf(petal).x > dorsalSize.x * 3, `${petal.name} is not much wider than the sepal`);
    const dorsal = centerOf(sepals[0]), lowA = centerOf(sepals[1]), lowB = centerOf(sepals[2]);
    assert.ok(dorsal.y > lowA.y && dorsal.y > lowB.y, `flower ${i} dorsal sepal is not the top of the Y`);
    assert.ok((lowA.x - dorsal.x) * (lowB.x - dorsal.x) < 0, `flower ${i} lower sepals are not on opposite sides`);
    const d = d0;
    const lipC = centerOf(lip), callusC = centerOf(callus);
    const petalC = left.clone().add(right).multiplyScalar(0.5);
    assert.ok(lipC.y < petalC.y, `flower ${i} lip is not below the petals`);
    assert.ok(Math.abs(lipC.x - petalC.x) < 0.12 * d, `flower ${i} lip is not centered`);
    assert.ok(callusC.z > petalC.z + 0.04 * d, `flower ${i} callus is hidden behind the petals`);
    const [r, gv, b] = callus.material.color.getHexString().match(/../g).map(h => parseInt(h, 16) / 255);
    assert.ok(r > 0.75 && gv > 0.45 && r > b + 0.25 && gv > b, `callus color ${callus.material.color.getHexString()}`);
    const callusSize = sizeOf(callus);
    assert.ok(callusSize.x > 0.05 * d && callusSize.y > 0.025 * d, `flower ${i} callus too small to read`);
  }
});

test('orchid lip is about 0.3 diameters, trilobed, and lit like the petals', () => {
  const g = buildPlant('orchid', 42, 4, '#f2b6cf');
  g.updateMatrixWorld(true);
  for (let i = 0; i < g.userData.orchid.open; i++) {
    let petal = null;
    const lobes = [];
    g.traverse(o => {
      if (!o.isMesh || !o.name.startsWith(`orchid-${i}-`)) return;
      if (/-petal-0$/.test(o.name)) petal = o;
      if (/-lip$/.test(o.name) || /-lip-lobe-\d$/.test(o.name) || /-lip-tendril-\d$/.test(o.name)) lobes.push(o);
    });
    assert.equal(lobes.filter(o => /-lip$/.test(o.name)).length, 1);
    assert.equal(lobes.filter(o => /-lip-lobe-\d$/.test(o.name)).length, 2);
    assert.equal(lobes.filter(o => /-lip-tendril-\d$/.test(o.name)).length, 2);
    const box = new THREE.Box3();
    for (const o of lobes) {
      assert.equal(o.material, petal.material, `${o.name} shares petal lighting`);
      if (!/tendril/.test(o.name)) box.union(new THREE.Box3().setFromObject(o));
    }
    const span = Math.max(...box.getSize(new THREE.Vector3()).toArray());
    const ratio = span / g.userData.orchid.flowerStats[i].diameter;
    assert.ok(ratio > 0.25 && ratio < 0.36, `flower ${i} lip/diameter=${ratio.toFixed(3)}`);
  }
});

test('orchid flowers alternate along the arch without overlapping, tip buds shrink', () => {
  const g = buildPlant('orchid', 42, 9, '#f7f4f0');
  g.updateMatrixWorld(true);
  const headBox = (id) => {
    const box = new THREE.Box3();
    g.traverse(o => {
      if (o.isMesh && o.name.startsWith(`orchid-${id}-`) && !/pedicel/.test(o.name)) box.union(new THREE.Box3().setFromObject(o));
    });
    return box;
  };
  const stats = g.userData.orchid.flowerStats;
  const ids = stats.map(s => s.index);
  let prevArc = -1;
  for (const id of ids) {
    const node = g.getObjectByName(`orchid-${id}-node`);
    assert.ok(node.userData.arc > prevArc, `node ${id} not further along the arch`);
    prevArc = node.userData.arc;
  }
  for (const stat of stats) {
    const node = g.getObjectByName(`orchid-${stat.index}-node`);
    const off = stat.center.clone().sub(node.position);
    assert.equal(Math.sign(off.x), 1, `flower ${stat.index} left the shared side`);
    assert.ok(off.y < -0.7 && off.z > 1, `flower ${stat.index} is threaded on the arch`);
    if (!stat.open) continue;
    let petal = null;
    g.traverse(o => { if (o.isMesh && o.name === `orchid-${stat.index}-petal-0`) petal = o; });
    const petalC = new THREE.Box3().setFromObject(petal).getCenter(new THREE.Vector3());
    const nodeW = node.getWorldPosition(new THREE.Vector3());
    assert.ok(petalC.y < nodeW.y - 0.2 * stat.diameter, `flower ${stat.index} does not hang below the stem`);
    assert.ok(petalC.z > nodeW.z + 0.08 * stat.diameter, `flower ${stat.index} is not outside the stem`);
    const dist = petalC.distanceTo(nodeW);
    assert.ok(dist < 0.85 * stat.diameter, `flower ${stat.index} hangs too far from the stem (${dist.toFixed(2)})`);
  }
  const openIds = stats.filter(s => s.open).map(s => s.index);
  for (let i = 1; i < openIds.length; i++) {
    const a = headBox(openIds[i - 1]), b = headBox(openIds[i]);
    const gap = Math.max(b.min.x - a.max.x, a.min.x - b.max.x, b.min.y - a.max.y, a.min.y - b.max.y, b.min.z - a.max.z, a.min.z - b.max.z);
    const avg = 0.5 * (stats[openIds[i]].diameter + stats[openIds[i - 1]].diameter);
    assert.ok(gap <= 0.4 * avg && gap >= -0.35 * avg, `${openIds[i - 1]}/${openIds[i]} gap ${gap.toFixed(2)} avg ${avg.toFixed(2)}`);
  }
  const budIds = stats.filter(s => !s.open).map(s => s.index);
  assert.ok(budIds.length >= 2 && budIds.length <= 3);
  const height = (id) => new THREE.Box3().setFromObject(g.getObjectByName(`orchid-${id}-bud`)).getSize(new THREE.Vector3()).y;
  for (let i = 1; i < budIds.length; i++) assert.ok(height(budIds[i]) < height(budIds[i - 1]) - 0.08, `bud ${budIds[i]} h=${height(budIds[i]).toFixed(2)} prev=${height(budIds[i - 1]).toFixed(2)}`);
});

test('orchid flowers have 3 sepals, 2 petals, lip with side lobes + tendrils, column; buds shrink toward tip', () => {
  const g = buildPlant('orchid', 42, 5, '#f7f4f0');
  const { open, flowerStats } = g.userData.orchid;
  for (let i = 0; i < open; i++) {
    const names = []; g.traverse(o => { if (o.isMesh && o.name.startsWith(`orchid-${i}-`)) names.push(o.name); });
    assert.equal(names.filter(n => /-sepal-\d$/.test(n)).length, 3);
    assert.equal(names.filter(n => /-petal-\d$/.test(n)).length, 2);
    assert.ok(names.includes(`orchid-${i}-lip`));
    assert.equal(names.filter(n => /-lip-lobe-\d$/.test(n)).length, 2);
    assert.equal(names.filter(n => /-lip-tendril-\d$/.test(n)).length, 2);
    assert.ok(names.includes(`orchid-${i}-column`) && names.includes(`orchid-${i}-callus`));
  }
  const buds = flowerStats.filter(s => !s.open);
  assert.ok(buds.length >= 2);
  assert.ok(buds.every((b, k) => k === 0 || b.size < buds[k - 1].size));
  assert.ok(Math.max(...buds.map(b => b.size)) < Math.min(...flowerStats.filter(s => s.open).map(s => s.size)));
});

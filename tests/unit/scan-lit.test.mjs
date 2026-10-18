// P1-3：扫描网格受光照、能接收阴影。不下载 GLB，用一个最小的假场景。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { instantiateScanStem } from '../../src/scan/loadScanStem.js';

function tri() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]), 3));
  geo.setIndex([0, 1, 2]);
  return geo;
}

test('整枝没有花头节点时也换成标准材质并接收阴影', () => {
  const map = new THREE.DataTexture(new Uint8Array([200, 180, 160, 255]), 1, 1);
  const mat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, name: 'bark' });
  const mesh = new THREE.Mesh(tri(), mat);
  mesh.name = 'stem_trunk';
  const root = new THREE.Group();
  root.userData.ikebanaScanStem = { slug: 'pompon', heightCm: 20, version: 1 };
  root.add(mesh);
  const g = instantiateScanStem({ scene: new THREE.Group().add(root) }, {});
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 1);
  const m = meshes[0];
  assert.equal(m.receiveShadow, true);
  assert.equal(m.castShadow, true);
  assert.equal(m.material.isMeshStandardMaterial, true);
  assert.equal(m.material.isMeshBasicMaterial, undefined);
  assert.ok(m.material.roughness >= 0.9);
  assert.equal(m.material.metalness, 0);
  assert.equal(m.material.toneMapped, true);
  assert.equal(m.material.map, map);
  assert.ok(m.geometry.getAttribute('normal'));
});

test('花头逐枝新建受光材质，并挂上着色', () => {
  const map = new THREE.DataTexture(new Uint8Array([240, 230, 220, 255]), 1, 1);
  const mat = new THREE.MeshBasicMaterial({ map, side: THREE.FrontSide });
  mat.name = 'petal';
  const trunk = new THREE.Mesh(tri(), mat);
  trunk.name = 'stem_trunk';
  const headGeo = tri();
  headGeo.setAttribute('_base_t', new THREE.BufferAttribute(new Float32Array([0.1, 0.5, 0.9]), 1));
  const head = new THREE.Mesh(headGeo, mat);
  head.name = 'head_0';
  head.userData.ikebanaScanStem = { role: 'flower_head', index: 0, tintLumRef: 0.45, kind: 'bloom' };
  const root = new THREE.Group();
  root.userData.ikebanaScanStem = { slug: 'taiwan-lily', heightCm: 30, version: 2 };
  root.add(trunk, head);
  const g = instantiateScanStem({ scene: new THREE.Group().add(root) }, { receiveShadow: true });
  let tinted = null;
  g.traverse((o) => {
    if (o.isMesh) {
      assert.equal(o.receiveShadow, true);
      assert.equal(o.material.isMeshStandardMaterial, true);
      if (o.material.userData.tint) tinted = o.material;
    }
  });
  assert.ok(tinted, '花头材质带着色 uniform');
  assert.equal(tinted.customProgramCacheKey(), 'ikebana-scan-stem-tint-natural-v2-lit');
  assert.equal(tinted.roughness, 0.92);
});

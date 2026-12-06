import * as THREE from 'three';
import { bloomSample } from './bloom/registry.js';
import { clampPlantOpening } from '../app/plant-opening.js';

const descriptions = {
  peony: { en: 'Paeonia lactiflora', defLen: 51, stemR: 0.076 },
  treepeony: { en: 'Paeonia suffruticosa', defLen: 53, stemR: 0.078 },
  dahlia: { en: 'Decorative dahlia', defLen: 48, stemR: 0.07 },
};

export const BLOOM_PLANTS = Object.fromEntries(Object.entries(descriptions).map(([type, def]) => {
  const { meta } = bloomSample(type);
  return [type, {
    name: meta.name, en: def.en, defLen: def.defLen, cat: 'main', tag: '程序建模',
    colors: meta.colors.map(({ hex }) => hex),
    colorNames: meta.colors.map(({ label }) => label), note: meta.subtitle,
  }];
}));

function sampleColor(meta, color) {
  const hex = typeof color === 'string' ? color.toLowerCase() : null;
  return meta.colors.find(c => c.hex === hex)?.id ?? hex ?? meta.colors[0].id;
}

function copyPose({ source, mesh }, transform, instance) {
  transform.copy(source.matrixWorld);
  mesh.visible = source.visible;
  if (mesh.isInstancedMesh) {
    for (let i = 0; i < mesh.count; i++) {
      source.getMatrixAt(i, instance);
      mesh.setMatrixAt(i, instance.premultiply(transform));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingBox = null;
    mesh.boundingSphere = null;
    return;
  }
  const attrs = mesh.geometry.attributes;
  for (const key of ['position', 'normal']) {
    attrs[key].array.set(source.geometry.attributes[key].array);
  }
  mesh.geometry.applyMatrix4(transform);
  mesh.geometry.boundingBox = null;
  mesh.geometry.computeBoundingSphere();
}

function copyColor({ source, mesh }) {
  const color = mesh.geometry.attributes.color;
  if (!color) return;
  color.array.set(source.geometry.attributes.color.array);
  color.needsUpdate = true;
}

export function buildBloomPlant(type, length, color, headScale, opening) {
  const { meta, create } = bloomSample(type);
  const state = { opening: clampPlantOpening(type, opening), color: sampleColor(meta, color) };
  const sample = create(THREE, state);
  const group = new THREE.Group();
  const sourceRoot = sample.group;
  const scale = length / sourceRoot.userData.stemTip.y;
  const mainHead = sourceRoot.getObjectByName('head');
  mainHead.scale.multiplyScalar(THREE.MathUtils.clamp(headScale, 0.5, 2));
  sourceRoot.scale.setScalar(scale);

  // Keep sample-local buffers as the source of truth. The solver bends the
  // separate, root-local render buffers in place.
  const parts = [];
  const materials = new Set();
  sourceRoot.traverse(source => {
    if (!source.isMesh) return;
    const mesh = source.isInstancedMesh
      ? new THREE.InstancedMesh(source.geometry.clone(), source.material, source.count)
      : new THREE.Mesh(source.geometry.clone(), source.material);
    mesh.name = source.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    parts.push({ source, mesh, dynamic: source.parent !== sourceRoot });
    materials.add(source.material);
  });
  const stem = parts[0].source;
  const stemMat = stem.material.clone();
  const stemColor = stem.geometry.attributes.color;
  if (stemColor) stemMat.color.fromBufferAttribute(stemColor, 0);
  stemMat.vertexColors = false;
  materials.add(stemMat);
  const head = new THREE.Vector3();
  const headBox = new THREE.Box3();
  const headSize = new THREE.Vector3();
  const transform = new THREE.Matrix4();
  const instance = new THREE.Matrix4();
  group.userData = { type, head, stemR: descriptions[type].stemR * scale, stemMat, accent: [...materials] };

  function updatePose(entries) {
    sourceRoot.updateMatrixWorld(true);
    for (const entry of entries) copyPose(entry, transform, instance);
    headBox.setFromObject(mainHead);
    headBox.getCenter(head);
    headBox.getSize(headSize);
    group.userData.headR = Math.max(headSize.x, headSize.y, headSize.z) / 2;
  }
  updatePose(parts);
  const dynamic = parts.filter(entry => entry.dynamic);
  const dynamicMeshes = new Set(dynamic.map(({ mesh }) => mesh));

  group.userData.refreshBloom = (options, def) => {
    const nextOpening = options.opening == null ? state.opening : clampPlantOpening(type, options.opening);
    const nextColor = options.color == null ? state.color : sampleColor(meta, options.color);
    const pose = nextOpening !== state.opening;
    const recolor = nextColor !== state.color;
    if (recolor) sample.setColor(nextColor);
    if (pose) sample.setOpening(nextOpening);
    if (pose || recolor) dynamic.forEach(copyColor);
    if (pose) {
      updatePose(dynamic);
      if (def) syncDeformRest(def, dynamicMeshes);
    }
    state.opening = nextOpening;
    state.color = nextColor;
    return { pose, paint: recolor };
  };
  return group;
}

function syncDeformRest(def, changed) {
  let ymax = 0;
  for (const { m, p0, n0 } of def.meshes) {
    if (changed.has(m)) {
      p0.set(m.geometry.attributes.position.array);
      n0?.set(m.geometry.attributes.normal.array);
    }
    for (let i = 1; i < p0.length; i += 3) ymax = Math.max(ymax, p0[i]);
  }
  for (const { m, a0 } of def.inst) {
    if (changed.has(m)) a0.set(m.instanceMatrix.array);
    for (let i = 13; i < a0.length; i += 16) ymax = Math.max(ymax, a0[i]);
  }
  def.ymax = ymax;
}

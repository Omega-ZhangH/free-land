// 新中式摄影场景：深灰无缝弧墙与黑色明式小几。
import * as THREE from 'three';

export const XINZHONGSHI = Object.freeze({ id: 'xinzhongshi', topY: 62, topW: 58, topD: 46, height: 62 });

/**
 * 新中式摄影场景的取景包围盒（世界坐标，台面高度为 0）。
 * groundFraction 只保留台面到地面的一小段，让腿脚落在画面外。
 */
export function xinzhongshiFrameBounds({ tabletopY = 0, groundY = -62, vesselTop = 36, bouquetTop = vesselTop, bouquetRadius = 12, tableHalfW = 29, tableHalfD = 23, groundFraction = 0.35 } = {}) {
  const top = Math.max(tabletopY, vesselTop, bouquetTop);
  const bottom = tabletopY + (groundY - tabletopY) * groundFraction;
  const halfW = Math.max(Math.abs(tableHalfW), Math.abs(bouquetRadius));
  const halfD = Math.max(Math.abs(tableHalfD), Math.abs(bouquetRadius));
  const center = [0, (top + bottom) * 0.5, 0];
  const radius = 0.5 * Math.hypot(halfW * 2, top - bottom, halfD * 2);
  return { top, bottom, halfW, halfD, center, radius };
}

function mat(color, roughness = 0.72, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function apronShape(width, height, depth) {
  const s = new THREE.Shape();
  const w = width / 2;
  s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, height);
  s.lineTo(-w, height); s.closePath();
  // 以圆弧切出壸门开口，保留两端回卷的牙板。
  const hole = new THREE.Path();
  hole.moveTo(-w * 0.72, 0); hole.lineTo(w * 0.72, 0);
  hole.absarc(0, height * 0.05, w * 0.72, 0, Math.PI, false);
  hole.lineTo(-w * 0.72, 0); s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function buildXinzhongshiStage() {
  const root = new THREE.Group(); root.name = 'xinzhongshi-stage';
  const black = mat(0x17191a, 0.38);
  const edge = mat(0x242627, 0.3);
  const top = new THREE.Mesh(new THREE.BoxGeometry(58, 2.8, 46), edge);
  top.position.y = 62; top.name = 'xinzhongshi-tabletop'; top.castShadow = top.receiveShadow = true; root.add(top);
  const waist = new THREE.Mesh(new THREE.BoxGeometry(51, 4, 39), black);
  waist.position.y = 58.6; waist.name = 'xinzhongshi-waist'; waist.castShadow = waist.receiveShadow = true; root.add(waist);
  for (const side of [-1, 1]) {
    const g = apronShape(51, 12, 1.8); const m = new THREE.Mesh(g, black);
    m.position.set(0, 45, side * 20.2); m.rotation.y = side < 0 ? Math.PI : 0;
    m.name = 'xinzhongshi-apron'; m.castShadow = m.receiveShadow = true; root.add(m);
  }
  for (const side of [-1, 1]) {
    const g = apronShape(39, 12, 1.8); const m = new THREE.Mesh(g, black);
    m.position.set(side * 28.1, 45, 0); m.rotation.y = Math.PI / 2 * side;
    m.name = 'xinzhongshi-apron'; m.castShadow = m.receiveShadow = true; root.add(m);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(3.2, 44, 3.2), black);
    leg.position.set(x * 24.5, 22, z * 18.5); leg.name = 'xinzhongshi-leg'; leg.castShadow = leg.receiveShadow = true; root.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 4), black);
    foot.position.set(x * 24.5, 1.1, z * 18.5); foot.name = 'xinzhongshi-hoof'; foot.castShadow = foot.receiveShadow = true; root.add(foot);
  }
  return { group: root, topY: 62, halfW: 29, halfD: 23 };
}

export function buildXinzhongshiCyclorama() {
  const group = new THREE.Group(); group.name = 'xinzhongshi-cyclorama';
  const material = mat(0x34383b, 0.96);
  // 一个沿 X 方向挤出的截面：前方地面 → 四分之一圆弧 → 后方竖墙。
  // 这样地面、弧面和墙没有接缝，也不会从默认机位看到背景外的空色。
  const width = 360, half = width / 2, radius = 42;
  const profile = [];
  for (let i = 0; i <= 24; i++) profile.push({ y: 0, z: -150 + i * (192 / 24) });
  for (let i = 1; i <= 24; i++) {
    const a = i / 24 * Math.PI / 2;
    profile.push({ y: radius * (1 - Math.cos(a)), z: 42 + radius * Math.sin(a) });
  }
  for (let i = 1; i <= 22; i++) profile.push({ y: radius + i * (160 / 22), z: 84 });
  const verts = [];
  for (const x of [-half, half]) for (const p of profile) verts.push(x, p.y, p.z);
  const n = profile.length, indices = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i, b = i + 1, c = n + i + 1, d = n + i;
    indices.push(a, b, d, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const cyc = new THREE.Mesh(geometry, material);
  cyc.name = 'xinzhongshi-wall'; cyc.receiveShadow = true; group.add(cyc);
  return group;
}

export function disposeXinzhongshiStage(built) {
  const roots = [built?.group, built?.cyc]; const gs = new Set(); const ms = new Set();
  roots.forEach(r => r?.traverse(o => { if (o.geometry) gs.add(o.geometry); if (o.material) ms.add(o.material); }));
  gs.forEach(g => g.dispose?.()); ms.forEach(m => m.dispose?.());
  roots.forEach(r => r?.removeFromParent?.());
}

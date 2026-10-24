// 扫描花头 + 程序花茎（feat/scan-head-procedural-stem）
// 扫描整枝的茎是一段固定长度的网格，没法调高度。这里保留扫描的花头（连同花颈下 keepCm 的一小段真茎、
// 能分开的叶片），把下面的扫描茎切掉，换成一根直的程序茎：长度随「枝长」，弯度 / 下垂交给 app 的
// 统一变形（prepareDeform / applyDeform，与精细建模花材同一套参数）。
// 接缝：切口处按扫描茎实测的中心、走向与半径对齐；程序茎顶端伸进扫描茎 overlap cm，
// 并在接缝处加一圈很浅的茎节（略鼓），盖住切口；茎从下往上微微收细，颜色取扫描茎的平均色。
import * as THREE from 'three';
import { deinterleaveGeometry } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 纯计算：程序茎半径剖面（y = 0 入口 → top = 接缝）。rCut = 扫描茎切口半径 */
export function procStemRadius(y, top, rCut, { taper = 0.14, node = 0.13, nodeW = 0.35 } = {}) {
  const t = top > 0 ? Math.min(1, Math.max(0, y / top)) : 1;
  const base = rCut * (1 + taper * (1 - t));
  const bump = Math.exp(-(((y - top) / nodeW) ** 2));
  return base * (1 + node * bump);
}
/** 纯计算：切口高度（扫描模型 cm，从剪口量起）与程序茎长度（入口 → 接缝）。L = 枝长（入口 → 花颈） */
export function procStemLayout(neckY, keepCm, L) {
  const cutH = Math.max(0.5, neckY - keepCm);
  return { cutH, stemTop: Math.max(1, L - (neckY - cutH)) };
}

function worldPts(meshes) {
  const out = [], v = new THREE.Vector3();
  for (const m of meshes) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()); }
  return out;
}
/** 切片中心：取 y±h 切片包围盒的中点（扫描网格顶点分布不均，用平均值会偏向密的一侧） */
function sliceCenter(pts, y, h = 0.3) {
  const b = new THREE.Box3(); let n = 0;
  for (const p of pts) if (Math.abs(p.y - y) < h) { b.expandByPoint(p); n++; }
  return n ? b.getCenter(new THREE.Vector3()).setY(y) : null;
}
function bakeGeo(m, T) {
  const geo = m.geometry.clone(); deinterleaveGeometry(geo);
  for (const name of ['position', 'normal', 'tangent']) {
    const a = geo.getAttribute(name);
    if (!a || (a.array instanceof Float32Array && !a.normalized)) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(T, m.matrixWorld));
  return geo;
}
/** 去掉全部在 y < yCut 的三角形；跨切口的三角形把下面的顶点沿茎轴（+Y）推到切口平面 */
function clipBelow(geo, yCut) {
  const p = geo.attributes.position.array, n = geo.attributes.position.count;
  const idx = geo.index ? geo.index.array : Array.from({ length: n }, (_, i) => i);
  const keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (p[a * 3 + 1] < yCut && p[b * 3 + 1] < yCut && p[c * 3 + 1] < yCut) continue;
    keep.push(a, b, c);
  }
  for (let i = 0; i < n; i++) if (p[i * 3 + 1] < yCut) p[i * 3 + 1] = yCut;
  geo.setIndex(keep);
  geo.attributes.position.needsUpdate = true;
  return keep.length / 3;
}

/**
 * parts.all: [{ m, role, idx, name }]（buildScanPlant 分好的扫描网格，世界矩阵已更新）
 * 返回 Group（网格都直接挂在根下、单位矩阵，供 app 变形）
 */
export function buildProcStemPlant(t, L, sp, parts, accent, procMat) {
  const cfg = sp.procStem;
  const { cutH, stemTop } = procStemLayout(sp.neckY, cfg.keepCm, L);
  const trunkPts = worldPts(parts.all.filter(p => p.role === 'trunk').map(p => p.m));
  const c = sliceCenter(trunkPts, cutH) || new THREE.Vector3(0, cutH, 0);
  const cLow = sliceCenter(trunkPts, cutH - cfg.dirSpan) || new THREE.Vector3(0, cutH - 1, 0);
  const dir = c.clone().sub(cLow).normalize();
  // 切口半径：切片顶点到中心、垂直于茎轴的中位距离
  const ds = [];
  for (const p of trunkPts) if (Math.abs(p.y - cutH) < 0.4) { const d = p.clone().sub(c); d.addScaledVector(dir, -d.dot(dir)); ds.push(d.length()); }
  ds.sort((a, b) => a - b);
  const rCut = Math.min(0.6, Math.max(0.12, ds.length ? ds[Math.floor(ds.length / 2)] : 0.25));
  const q = new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(0, 1, 0));
  const T = new THREE.Matrix4().makeTranslation(0, stemTop, 0).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  const g = new THREE.Group(), headBox = new THREE.Box3(), tmp = new THREE.Box3();
  let headMeshes = 0; const leaves = [], droppedLeaves = [];
  for (const { m, role, idx, name } of parts.all) {
    let geo;
    if (role === 'leaf') {
      // 叶：按它在原茎上的着生高度，保持「离切口的距离」挂到程序茎上；挂点低于入口 1.5 cm 的不要
      const wp = worldPts([m]); let lowY = Infinity; for (const p of wp) lowY = Math.min(lowY, p.y);
      const below = cutH - lowY;
      if (below > 0 && stemTop - below < cfg.minLeafY) { droppedLeaves.push(name); continue; }
      const a = sliceCenter(trunkPts, Math.max(0.3, lowY + 0.3), 0.6) || c;
      const TL = below > 0 ? new THREE.Matrix4().makeTranslation(0, stemTop - below + 0.3, 0).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z)) : T;
      geo = bakeGeo(m, TL); leaves.push(name);
    } else {
      geo = bakeGeo(m, T);
      if (role === 'trunk' || role === 'peduncle' || role === 'stem') { if (!clipBelow(geo, stemTop)) { geo.dispose(); continue; } }
      else if (role === 'head' && idx) {
        // 侧花头：花颈低于切口的跟着扫描茎一起去掉（台湾百合只有 head_0）
        geo.computeBoundingBox(); if (geo.boundingBox.min.y < stemTop - 0.5) { geo.dispose(); continue; }
      }
    }
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, m.material);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = name || ''; mesh.userData.scanRole = role;
    if (role === 'head' && idx != null) mesh.userData.scanHead = idx;
    if (m.material) m.material.toneMapped = true;
    if (role === 'head') { accent.push(m.material); if (idx === 0) { geo.computeBoundingBox(); headBox.union(tmp.copy(geo.boundingBox)); headMeshes++; } }
    g.add(mesh);
  }
  // 程序茎：入口 → 接缝（伸进扫描茎 overlap），段数随长度，弯曲变形才顺滑
  const top = stemTop + cfg.overlap, seg = Math.max(16, Math.round(top * 1.5)), radial = 12;
  const pos = [], nrm = [], col = [], uv = [], ix = [];
  const cTop = new THREE.Color(cfg.colorTop ?? sp.stemColor), cBot = new THREE.Color(cfg.colorBottom ?? sp.stemColor), cc = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const y = (i / seg) * top, r = procStemRadius(y, stemTop, rCut, cfg);
    // 接缝处颜色取扫描茎实测色，往下渐变到更绿一点的茎色
    cc.copy(cBot).lerp(cTop, Math.min(1, Math.max(0, (y - stemTop + 6) / 6)));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a);
      pos.push(cx * r, y, sz * r); nrm.push(cx, 0, sz); uv.push(j / radial, y * 0.15);
      const streak = 1 + 0.05 * Math.sin(a * 5 + 1.3); // 细纵纹
      col.push(cc.r * streak, cc.g * streak, cc.b * streak);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(ix);
  sg.computeBoundingSphere();
  const stem = new THREE.Mesh(sg, procMat); stem.name = 'proc_stem'; stem.castShadow = true; stem.receiveShadow = true; stem.userData.scanRole = 'procStem';
  g.add(stem);
  const head = headMeshes ? headBox.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, L, 0);
  const hsz = headMeshes ? headBox.getSize(new THREE.Vector3()) : new THREE.Vector3(2, 2, 2);
  return { g, head, headR: Math.max(1, Math.max(hsz.x, hsz.y, hsz.z) / 2), stemR: rCut * (1 + cfg.taper), rCut, cutH, stemTop, leaves, droppedLeaves };
}

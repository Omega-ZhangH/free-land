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

/**
 * 纯计算：台湾百合叶序（花艺师反馈）。叶为窄线形，互生、螺旋排列，从茎基到茎顶都有，
 * 越靠近花越短、越稀，花下 bareCm 光秃。y0 → yTop（植株局部 cm，入口 = 0）。
 * 返回 [{ y, angle, scale, t }]：angle = 黄金角螺旋（加一点确定性抖动），scale = 相对基部叶长，
 * 间距从基部 gap0 往上逐渐拉大（density taper）；叶数超过 maxN 时整体放稀（手机三角面预算）。
 */
export function procLeafLayout(y0, yTop, { gap0 = 1.5, gapGrow = 1.8, lenTaper = 0.6, maxN = 22, seed = 7 } = {}) {
  const span = yTop - y0; if (!(span > 0.2)) return [];
  const walk = g0 => { const ys = []; let y = y0; while (y <= yTop + 1e-6) { ys.push(y); const t = (y - y0) / span; y += g0 * (1 + gapGrow * t * t); } return ys; };
  let g0 = gap0, ys = walk(g0);
  for (let k = 0; k < 20 && ys.length > maxN; k++) { g0 *= ys.length / maxN; ys = walk(g0); }
  const GOLD = Math.PI * (3 - Math.sqrt(5)); let r = seed >>> 0;
  const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  return ys.map((y, i) => { const t = (y - y0) / span; return { y, t, angle: i * GOLD + (rnd() - 0.5) * 0.35, scale: Math.max(0.3, 1 - lenTaper * Math.pow(t, 1.3)) * (0.92 + 0.16 * rnd()) }; });
}
/**
 * 程序叶片：台湾百合的窄线形叶。着生点在原点，沿 +X 伸出：基部斜上（离茎约 phi0），向外缓缓拱弯到叶尖（phi1，
 * 角度从竖直量起），叶基略收窄、中部最宽、渐尖；中脉一条浅色、略下凹（V 形截面）。每段 4 个三角形，带顶点色。
 */
export function bladeGeo(len, w, { seg = 10, phi0 = 0.6, phi1 = 1.25, color = 0x4d6526, rib = 0x7c8f45, twist = 0.25 } = {}) {
  const pos = [], col = [], ix = [], c0 = new THREE.Color(color), c1 = new THREE.Color(rib), tipC = new THREE.Color(color).offsetHSL(0.01, -0.05, 0.05);
  let x = 0, y = 0; const ds = len / seg;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, phi = phi0 + (phi1 - phi0) * u * u;
    const hw = w * 0.5 * (u < 0.15 ? 0.55 + 3 * u : Math.pow(Math.max(0, 1 - (u - 0.15) / 0.85), 0.8) * (1 - 0.1 * u)) + 0.01;
    const tw = twist * u, cz = Math.cos(tw) * hw, cy = Math.sin(tw) * hw;
    pos.push(x, y + cy, -cz, x, y - 0.12 * hw, 0, x, y - cy, cz);
    const e = c0.clone().lerp(tipC, u);
    col.push(e.r, e.g, e.b, c1.r, c1.g, c1.b, e.r, e.g, e.b);
    x += ds * Math.sin(phi); y += ds * Math.cos(phi);
  }
  for (let i = 0; i < seg; i++) { const a = i * 3; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}
let bladeMat = null; // 程序叶共用材质（双面、顶点色；不随单枝释放）
const bladeMatOf = () => bladeMat || (bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }));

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
  let headMeshes = 0; const leaves = [], droppedLeaves = [], leafSrc = [];
  for (const { m, role, idx, name } of parts.all) {
    let geo;
    if (role === 'leaf') {
      // 扫描叶不再按原位挂回（长茎上会全挤在一处）：只收集当作模板，下面按叶序重新分布
      leafSrc.push({ m, name, geo: bakeGeo(m, T) });
      continue;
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
  const lf = placeLeaves(g, leafSrc, L, stemTop, rCut, cfg);
  leaves.push(...lf.names); for (const x of leafSrc) { droppedLeaves.push(x.name); x.geo.dispose(); }
  const head = headMeshes ? headBox.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, L, 0);
  const hsz = headMeshes ? headBox.getSize(new THREE.Vector3()) : new THREE.Vector3(2, 2, 2);
  return { g, head, headR: Math.max(1, Math.max(hsz.x, hsz.y, hsz.z) / 2), stemR: rCut * (1 + cfg.taper), rCut, cutH, stemTop, leaves, droppedLeaves, leafTemplate: lf.template, leafTris: lf.tris };
}

/**
 * 叶片重新分布（花艺师反馈）：台湾百合的叶是窄线形、互生螺旋、全茎都有、越往上越短越稀、花下几 cm 光秃。
 * 扫描叶网格是卷曲、残缺的几片（离开原茎看起来像碎纸），且按原位挂在长茎上会挤成一团 —— 所以默认改用
 * 程序叶片（bladeGeo，颜色取扫描叶的绿），按 procLeafLayout 的螺旋叶序逐片放到程序茎表面。
 * cfg.leaves.useScan = true 时改用最长的一片扫描叶做模板（网格 + 贴图原样复用）。每片叶独立网格：水线检查按片摘除。
 */
function placeLeaves(g, leafSrc, L, stemTop, rCut, cfg) {
  const lc = cfg.leaves || {}, v = new THREE.Vector3();
  let tpl = null, tplLen = 0, info = null;
  if (lc.useScan) for (const x of leafSrc) {
    const p = x.geo.attributes.position; if (!p || p.count < 3) continue;
    let ai = 0, ad = Infinity;
    for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)); if (d < ad) { ad = d; ai = i; } }
    const A = new THREE.Vector3().fromBufferAttribute(p, ai); let tip = A, td = 0;
    for (let i = 0; i < p.count; i++) { const d = v.fromBufferAttribute(p, i).distanceTo(A); if (d > td) { td = d; tip = v.clone(); } }
    if (td > tplLen) { tplLen = td; tpl = x; info = { A, tip }; }
  }
  let base = null;
  if (tpl && tplLen > 1) {
    base = tpl.geo.clone(); const dir = info.tip.clone().sub(info.A);
    base.translate(-info.A.x, -info.A.y, -info.A.z); base.rotateY(Math.atan2(dir.z, dir.x));
  }
  const target = Math.min(lc.maxLen ?? 13, Math.max(lc.minLen ?? 6, lc.len ?? 10));
  const y0 = cfg.minLeafY ?? 1.5, yTop = Math.min(L - (lc.bareCm ?? 5), stemTop + 1);
  const lay = procLeafLayout(y0, yTop, lc);
  const names = []; let tris = 0;
  const S = new THREE.Matrix4(), R = new THREE.Matrix4(), M = new THREE.Matrix4();
  lay.forEach(({ y, t, angle, scale }, i) => {
    let geo, mat;
    if (base) { const k = (target / tplLen) * scale; geo = base.clone().applyMatrix4(S.makeScale(k, k, Math.sqrt(k))); mat = tpl.m.material; }
    else { geo = bladeGeo(target * scale, (lc.width ?? 0.8) * Math.sqrt(scale), { ...lc.blade, twist: (lc.blade?.twist ?? 0.25) * (i % 2 ? 1 : -1) }); mat = bladeMatOf(); }
    geo.applyMatrix4(R.makeRotationZ((lc.raise ?? 0.3) * t)); // 上部叶更贴茎
    const r = procStemRadius(Math.min(y, stemTop), stemTop, rCut, cfg) * 0.6;
    geo.applyMatrix4(M.makeRotationY(-angle).setPosition(Math.cos(angle) * r, y, Math.sin(angle) * r));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat); mesh.name = `leaf_p${i}`; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.scanRole = 'leaf';
    g.add(mesh); names.push(mesh.name); tris += geo.index.count / 3;
  });
  base?.dispose();
  return { names, tris, template: base ? { name: tpl.name, len: +tplLen.toFixed(2) } : { name: 'procBlade', len: target } };
}

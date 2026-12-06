// v3.2 扫描花枝（台湾百合 / 小菊 c-indicum）接入 app 的花枝系统。
// GLB 来自 ikebana-codex/scan-stems/out-v2（1 unit = 1 cm，茎底剪口在原点，+Y = 插入轴，花朝 +Z）。
// 懒加载：只有第一次把扫描花枝放进作品时才下载 GLB（≈1.3 / 1.6 MB）+ basis 转码器；下载完成前先显示一根细茎占位。
// 每一枝都是独立实例：几何体逐枝克隆（app 的弯曲 / 下垂变形会原地改写顶点），花头材质逐枝新建（换色互不影响），
// 茎叶材质与 KTX2 贴图在实例之间共用（不随单枝释放）。
import * as THREE from 'three';
import { deinterleaveGeometry } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildProcStemPlant } from './scanProcStem.js';
// 加载器（GLTFLoader + KTX2Loader + meshopt）也懒加载：单独打包成一个 chunk，第一次用扫描花时才下载
let LS = null; // loadScanStem.js 模块
const loadLoader = () => LS ? Promise.resolve(LS) : import('./loadScanStem.js').then(m => (LS = m));
const scanStemGltf = url => (LS ? LS.scanStemGltf(url) : null);

const BASE = import.meta.env?.BASE_URL ?? './';
/**
 * 扫描花材的静态说明（只写扫描本身可以量到的东西；季节、物理手感等一律「待确认」，不在这里编数值）。
 * neckY：head_0 的花颈高度（cm，从剪口量，GLB extras）；app 的「枝长」= 入口到 head_0 花颈的长度。
 */
export const SCAN_SPECS = {
  twlily: {
    url: 'scans/taiwan-lily.glb', slug: 'taiwan-lily', neckY: 16.9751, heightCm: 31.35, headD: 13.13,
    stemColor: 0x6f7c47, placeholderHead: 0xf3efe4,
    // 扫描花头 + 程序茎：保留花颈下 keepCm 的真茎（扫描茎在花颈下 3–9 cm 粗细均匀，半径约 0.29 cm）；colorTop = 接缝处扫描茎的渲染实测色，下面换成程序茎（枝长 / 弯度与精细建模花材一致）
    procStem: { keepCm: 4, dirSpan: 3, overlap: 0.6, taper: 0.14, node: 0.3, nodeW: 0.22, minLeafY: 1.5,
      // 叶序（花艺师反馈）：窄线形叶互生螺旋、全茎分布，向上渐短渐稀，花下 bareCm 光秃；水线以下的叶由 solver.scanWaterStrip 摘除
      leaves: { len: 10, minLen: 6, maxLen: 13, bareCm: 5, gap0: 1.5, gapGrow: 1.8, lenTaper: 0.6, maxN: 22, raise: 0.3 },
      colorTop: 0x616221, colorBottom: 0x5c6a2c },
  },
  cindicum: {
    url: 'scans/c-indicum.glb', slug: 'c-indicum', neckY: 14.3221, heightCm: 15.56, headD: 2.6,
    stemColor: 0x5d6b3a, placeholderHead: 0xe9c23c,
  },
  // 花材库第二、三批（batch23）：floraZia CC0 扫描，减面约 2 万面，整枝无独立花头节点（不支持换色 / 花头缩放，只有扫描原色）。
  // neckY = 全高（枝长 = 入口到枝顶）。来源与比例依据见 GLB extras.ikebanaScanStem 与 ikebana-codex/batch23/。
  plum: {
    url: 'scans/plum.glb', slug: 'plum', neckY: 21.12, heightCm: 21.12, headD: 2.5,
    stemColor: 0x5a4030, placeholderHead: 0xf3ece2, batch23: true,
  },
  pine: {
    url: 'scans/pine.glb', slug: 'pine', neckY: 16.41, heightCm: 16.41, headD: 4,
    stemColor: 0x6b5136, placeholderHead: 0x3f5a2c, batch23: true, pick: true,
  },
  snowwillow: {
    url: 'scans/snowwillow.glb', slug: 'snowwillow', neckY: 36.27, heightCm: 36.27, headD: 1.5,
    stemColor: 0x6a5038, placeholderHead: 0xf1eee2, batch23: true,
  },
  wheat: {
    url: 'scans/wheat.glb', slug: 'wheat', neckY: 43.56, heightCm: 43.56, headD: 2,
    stemColor: 0x9a9a5a, placeholderHead: 0xc8b878, batch23: true,
  },
  lotuspod_scan: {
    url: 'scans/lotuspod_scan.glb', slug: 'lotuspod_scan', neckY: 30.88, heightCm: 30.88, headD: 8,
    stemColor: 0x9aa060, placeholderHead: 0xb9c27a, batch23: true,
  },
  pompon: {
    url: 'scans/pompon.glb', slug: 'pompon', neckY: 35.22, heightCm: 35.22, headD: 4,
    stemColor: 0x4e6a34, placeholderHead: 0xece4e8, batch23: true, pick: true,
  },
  statice_scan: {
    url: 'scans/statice_scan.glb', slug: 'statice_scan', neckY: 20.69, heightCm: 20.69, headD: 3,
    stemColor: 0x4e6a34, placeholderHead: 0x9a8ad0, batch23: true,
  },
  foxtail: {
    url: 'scans/foxtail.glb', slug: 'foxtail', neckY: 30.86, heightCm: 30.86, headD: 2,
    stemColor: 0x7a8a40, placeholderHead: 0xb8b860, batch23: true, pick: true,
  },
};
export const isScanType = t => !!SCAN_SPECS[t];
/** 扫描花头 + 程序茎：枝长按普通花材（4–110 cm），没有「真实剪口」 */
export const isProcStemScan = t => !!SCAN_SPECS[t]?.procStem;
const urlOf = t => BASE + SCAN_SPECS[t].url;

/* ---------------- 加载 ---------------- */
let rendererRef = null;
const listeners = new Set();
const startListeners = new Set();
const status = new Map(); // type → 'loading' | 'ready' | 'error'
/** 宿主在启动时调用一次（只记下 renderer，不下载任何东西） */
export function initScanStems(renderer) { rendererRef = renderer; }
/** 某种扫描花材开始下载时回调 (type) */
export function onScanStart(fn) { startListeners.add(fn); return () => startListeners.delete(fn); }
/** 某种扫描花材下载完成（或失败）时回调 (type, ok, { silent }) */
export function onScanLoaded(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const scanStatus = t => status.get(t) || 'idle';
export function scanReady(t) { return !!(isScanType(t) && scanStemGltf(urlOf(t))); }
/** 开始下载（幂等）；返回 Promise<boolean> */
const inflight = new Map();
const silentOf = new Map(); // type → 这次加载是否静默（花材库后台预载）；有非静默请求加入则变 false
export function ensureScan(t, { silent = false } = {}) {
  if (!isScanType(t)) return Promise.resolve(false);
  if (scanReady(t)) return Promise.resolve(true);
  if (inflight.has(t)) { if (!silent) silentOf.set(t, false); return inflight.get(t); }
  if (!rendererRef) return Promise.resolve(false);
  status.set(t, 'loading'); silentOf.set(t, silent);
  for (const f of startListeners) {
    try { f(t, { silent }); } catch (err) { console.error(err); }
  }
  const p = loadLoader().then(m => {
    if (!m.scanLoaderConfigured()) m.configureScanStemLoader({ renderer: rendererRef, transcoderPath: BASE + 'basis/' });
    return m.preloadScanStem(urlOf(t));
  }).then(
    () => { status.set(t, 'ready'); inflight.delete(t); for (const f of listeners) f(t, true, { silent: !!silentOf.get(t) }); return true; },
    e => { status.set(t, 'error'); inflight.delete(t); console.warn(`扫描花枝 ${t} 加载失败：`, e?.message || e); for (const f of listeners) f(t, false, { silent: !!silentOf.get(t) }); return false; },
  );
  inflight.set(t, p);
  return p;
}

/* ---------------- 构建 ---------------- */
const stemMats = new Map();
/** 入水段 / 占位茎用的共享材质（不在单枝释放时 dispose） */
const procMats = new Map();
/** 程序茎（顶点色）用的共享材质 */
function procMatOf(t) {
  if (!procMats.has(t)) procMats.set(t, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82 }));
  return procMats.get(t);
}
function stemMatOf(t) {
  if (!stemMats.has(t)) stemMats.set(t, new THREE.MeshStandardMaterial({ color: SCAN_SPECS[t].stemColor, roughness: 0.8 }));
  return stemMats.get(t);
}
/** 颜色：colors[0]（「扫描原色」）或非 #hex → null（不着色） */
export function scanTintOf(t, color, colors) {
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  return colors && color.toLowerCase() === colors[0].toLowerCase() ? null : color.toLowerCase();
}

/**
 * 压缩后的 GLB（KHR_mesh_quantization）顶点是归一化 Int16，节点缩放负责还原到 cm。
 * 把节点矩阵烤进几何之前必须先转成 Float32，否则 applyMatrix4 写回时会被夹在 [-1, 1]，整枝被压扁。
 */
export function dequantizeGeometry(geo) {
  for (const name of ['position', 'normal', 'tangent']) {
    const a = geo.getAttribute(name);
    if (!a || (a.array instanceof Float32Array && !a.normalized)) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return geo;
}

/** 茎中心线（剪口附近往上）：在 stem_trunk 顶点里按 y 切片取中心 */
function trunkCenterline(trunkMeshes) {
  const slab = 0.5, sums = new Map();
  const v = new THREE.Vector3();
  for (const m of trunkMeshes) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      const k = Math.floor(v.y / slab); let e = sums.get(k); if (!e) sums.set(k, e = [0, 0, 0, 0]);
      e[0] += v.x; e[1] += v.y; e[2] += v.z; e[3]++;
    }
  }
  return y => {
    const k = Math.floor(y / slab);
    for (let d = 0; d < 20; d++) for (const kk of [k - d, k + d]) { const e = sums.get(kk); if (e) return new THREE.Vector3(e[0] / e[3], e[1] / e[3], e[2] / e[3]); }
    return new THREE.Vector3(0, y, 0);
  };
}
/** 剪口截面半径：最下 1 cm 的 stem_trunk 顶点到中心的中位距离 */
function cutRadius(trunkMeshes, c0) {
  const d = [], v = new THREE.Vector3();
  for (const m of trunkMeshes) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y < 1) d.push(Math.hypot(v.x - c0.x, v.z - c0.z)); } }
  d.sort((a, b) => a - b);
  return d.length ? d[Math.floor(d.length / 2)] : 0.25;
}

function placeholder(t, L, accent) {
  const sp = SCAN_SPECS[t];
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, Math.max(L, 1), 8, 12).translate(0, Math.max(L, 1) / 2, 0), stemMatOf(t));
  const hm = new THREE.MeshStandardMaterial({ color: sp.placeholderHead, roughness: 0.9, transparent: true, opacity: 0.55 });
  accent.push(hm);
  const head = new THREE.Mesh(new THREE.SphereGeometry(Math.min(3, sp.headD / 2), 12, 8).translate(0, L + 1, 0), hm);
  stem.castShadow = head.castShadow = true;
  g.add(stem, head);
  g.userData = { head: new THREE.Vector3(0, L + 1, 0), headR: Math.min(3, sp.headD / 2), stemR: 0.24, stemMat: stemMatOf(t), accent, scan: { type: t, pending: true } };
  return g;
}

/**
 * 构建一枝扫描花（同步）。GLB 还没下载完时返回占位并开始下载。
 * opts.cutY：剪口在植株局部坐标（入口 = 原点，沿 +Y）里的高度，= 枝长 − neckY（负数 = 在入口以下）
 * opts.stripCm：水线（模型 cm，从剪口量起）→ loadScanStem 的 stripBelowCm；null = 不剥
 * opts.color：#hex 或 null（扫描原色）；opts.headScale：花头大小
 */
export function buildScanPlant(t, L, { cutY, stripCm = null, color = null, headScale = 1 } = {}) {
  const sp = SCAN_SPECS[t], accent = [];
  const gltf = scanStemGltf(urlOf(t));
  if (!gltf) { ensureScan(t); return placeholder(t, L, accent); }
  const src = LS.instantiateScanStem(gltf, { tintMode: 'natural', castShadow: true, headScale, color, stripBelowCm: stripCm > 0 ? stripCm : null });
  src.updateMatrixWorld(true);
  const parts = { trunk: [], all: [] };
  src.traverse(o => {
    if (!o.isMesh) return;
    let role = 'stem', idx = null, name = o.name;
    for (let a = o; a && a !== src; a = a.parent) {
      const e = a.userData?.ikebanaScanStem; const n = a.name || '';
      if (e?.role === 'flower_head') { role = 'head'; idx = e.index; name = n; break; }
      if (e?.role === 'leaf' || /^leaf_/.test(n)) { role = 'leaf'; name = n; break; }
      if (/^peduncle_/.test(n)) { role = 'peduncle'; idx = +n.match(/^peduncle_(\d+)/)?.[1]; name = n; break; }
      if (n === 'stem_trunk') { role = 'trunk'; break; }
    }
    parts.all.push({ m: o, role, idx, name });
    if (role === 'trunk') parts.trunk.push(o);
  });
  if (sp.procStem) {
    const r = buildProcStemPlant(t, L, sp, parts, accent, procMatOf(t));
    r.g.userData = { head: r.head, headR: r.headR, stemR: r.stemR, stemMat: stemMatOf(t), accent,
      scan: { type: t, pending: false, procStem: true, cutY: null, stripCm: null, strippedHeads: [], stripped: [], replacedLeaves: r.droppedLeaves, leafTemplate: r.leafTemplate, leafTris: r.leafTris,
        seam: { cutH: r.cutH, stemTop: r.stemTop, rCut: r.rCut }, leaves: r.leaves, triangles: src.userData.triangles, tintMode: src.userData.tintMode } };
    return r.g;
  }
  // 插入段对齐：剪口 → 入口那一点的弦转到 +Y、入口那一点放到原点（百合茎在花颈下最多偏离轴线约 4.2 cm，
  // 不对齐的话插进窄口器皿时瓶内那段会穿出瓶壁）
  const center = trunkCenterline(parts.trunk);
  // 弦至少取 5 cm 长：插得很浅（剑山 / 水盘）时 0.x cm 的弦方向全是噪声，会把整枝转歪
  const c0 = center(0.25), lift = sp.pick ? cutY + Math.min(2, sp.neckY * 0.3) : 0, depth = sp.pick ? Math.min(2, sp.neckY * 0.3) : Math.max(0.5, -cutY), cr = center(Math.min(depth, sp.neckY - 0.5));
  const chord = center(Math.min(Math.max(depth, 5), sp.neckY - 0.5)).sub(c0); if (chord.lengthSq() < 1e-6) chord.set(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(chord.clone().normalize(), new THREE.Vector3(0, 1, 0));
  // 入口那一点 → (0, 0, 0)；剪口落在 y ≈ −|弦| ≈ cutY；head_0 花颈落在 y ≈ 枝长
  const M = new THREE.Matrix4().makeTranslation(0, lift, 0).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-cr.x, -cr.y, -cr.z));
  // 压平：每个网格的世界矩阵烤进克隆出的几何（app 的弯曲变形只认植株根下、单位矩阵的网格）
  const g = new THREE.Group(), rel = new THREE.Matrix4();
  const headBox = new THREE.Box3(), tmp = new THREE.Box3();
  let headMeshes = 0;
  for (const { m, role, idx, name } of parts.all) {
    rel.multiplyMatrices(M, m.matrixWorld);
    // GLB 顶点是交错存储（stride 20/24）；app 的变形直接按 stride 3 读写 position.array —— 先解交错
    const geo = m.geometry.clone(); deinterleaveGeometry(geo); dequantizeGeometry(geo); geo.applyMatrix4(rel);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, m.material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = name || ''; mesh.userData.scanRole = role;
    if (role === 'head' && idx != null) mesh.userData.scanHead = idx;
    if (role === 'peduncle' && Number.isFinite(idx)) mesh.userData.scanPed = idx;
    if (m.material) m.material.toneMapped = true;
    if (role === 'head') {
      accent.push(m.material); // 花头材质是这一枝独有的：随枝释放
      if (idx === 0) { geo.computeBoundingBox(); headBox.union(tmp.copy(geo.boundingBox)); headMeshes++; }
    }
    g.add(mesh);
  }
  // pick：延长茎从扫描剪口一直接到入口以下 12 cm（瓶内段），与扫描茎同色
  if (sp.pick && lift > 0.05) {
    const top = lift - Math.min(2, sp.neckY * 0.3) + 0.6, bot = -12, r0 = 0.32;
    const eg = new THREE.CylinderGeometry(r0 * 0.9, r0, top - bot, 6, Math.max(2, Math.round((top - bot) / 4)), true);
    eg.translate(0, (top + bot) / 2, 0);
    const em = new THREE.Mesh(eg, stemMatOf(t)); em.castShadow = true; em.name = 'pick_stem'; em.userData.scanRole = 'trunk';
    g.add(em);
  }
  // 瓶内段（剪口 → 入口）主茎离枝轴的最大半径：求解器按它算贴壁与最大倾斜，保证瓶口以下不穿壁
  let wallR = 0;
  for (const m of g.children) {
    if (m.userData.scanRole !== 'trunk') continue;
    const a = m.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) if (a[i + 1] < 0.2 && a[i + 1] > cutY - 0.2) wallR = Math.max(wallR, Math.hypot(a[i], a[i + 2]));
  }
  const head = headMeshes ? headBox.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, L, 0);
  const hsz = headMeshes ? headBox.getSize(new THREE.Vector3()) : new THREE.Vector3(2, 2, 2);
  g.userData = {
    head, headR: Math.max(1, Math.max(hsz.x, hsz.y, hsz.z) / 2), stemR: Math.max(0.15, cutRadius(parts.trunk, c0)), wallR: Math.max(0.2, wallR),
    stemMat: stemMatOf(t), accent,
    scan: { type: t, pending: false, cutY, stripCm: stripCm > 0 ? stripCm : null, strippedHeads: src.userData.strippedHeads || [],
      stripped: (src.userData.stripped || []).map(x => x.obj.name), triangles: src.userData.triangles, tintMode: src.userData.tintMode },
  };
  return g;
}
/** 换色（不重建）：只改花头材质的着色 uniform；null = 扫描原色 */
export function setScanColor(g, color) {
  for (const m of g.userData.accent || []) {
    const u = m.userData?.tint; if (!u) continue;
    if (color == null) u.uTintStrength.value = 0; else { u.uTint.value.set(color); u.uTintStrength.value = 1; }
  }
}

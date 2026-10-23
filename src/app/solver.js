// 物理求解集成：器皿约束、两点支撑 / 互推、弯曲下垂变形、精确高度、稳定性与重叠计算、花枝场景对象生命周期
import * as THREE from 'three';
import { VESSELS, waterMass, disposeVessel } from '../vessels.js';
import { glazeOf } from '../porcelain.js';
import { PHYS, BEND_MIN, BEND_MAX, droopDeg, Spine, prepareDeform, applyDeform, deformPositions, spinePts, toWorld, segSeg, stabilityOf, insertSamples, TILT_MAX, maxTiltFor, cascadeBend } from '../physics.js';
import { PLANTS, buildPlant, setPlantColor, isBuildColor } from '../plants.js';
import { isScanType, scanReady, SCAN_SPECS } from '../scan/scanStems.js';
import { scanLenRangeFor, scanCutAndStrip } from '../scan/scanMath.js';
import { resolveStem, toSolverPose, snapWindow } from './insert-point/insertion-physics.js';
import { dirOf } from '../templates.js';
import { D2R, clamp, isMobile, rand, hashSeed } from './util.js';
import { app, objects, hooks } from './store.js';
import { pickArrange, depthFor, hasFace, faceDir, yawPitchOf, drapeTargetY, solveDecreasing } from './arrange.js';
export { pickArrange };
import { scene, disposeTree, invalidate, hitMat } from './renderer.js';

export const stemsRoot = new THREE.Group();
scene.add(stemsRoot);

/* ---------------- 器皿 ---------------- */
export const DEFAULT_VESSEL = 'bamboo';
/** v3.2：未知器皿名回退到默认器皿（原来 VESSELS[未知].build() 直接抛错，整个 sync 中断） */
export function vesselKeyOf(keyName) { return Object.prototype.hasOwnProperty.call(VESSELS, keyName) && typeof VESSELS[keyName]?.build === 'function' ? keyName : null; }
export function setVessel(keyName) {
  if (!vesselKeyOf(keyName)) {
    const fb = app.vessel?._key && vesselKeyOf(app.vessel._key) ? app.vessel._key : DEFAULT_VESSEL;
    console.warn(`未知器皿「${keyName}」，改用「${VESSELS[fb].name}」`);
    hooks.onUnknownVessel?.(keyName, fb);
    keyName = fb;
    app.state.vessel = fb;
    if (app.vessel?._key === fb) return;
  }
  // v3.0-C′：旧器皿的几何 / 材质 / clone 出的纹理全部释放（原来只 scene.remove）
  if (app.vessel) disposeVessel(app.vessel);
  const glaze = glazeOf(keyName, app.state.glaze); // v3.3：瓷瓶的釉色（其他器皿为 null，build 忽略参数）
  const v = app.vessel = VESSELS[keyName].build(glaze ?? undefined);
  v._key = keyName; v._glaze = glaze;
  scene.add(v.group);
  hooks.onVesselChanged(keyName);
  invalidate();
}
/** 高瓶以器皿高为基准；水盘、篮等宽口器以「高 + 宽」为基准（插花常用算法） */
/** v3.3：state 里的器皿 / 釉色与当前器皿实例不一致时需要重建 */
export function vesselStale(st = app.state) { return !app.vessel || st.vessel !== app.vessel._key || (vesselKeyOf(st.vessel) && glazeOf(st.vessel, st.glaze) !== app.vessel._glaze); }
/**
 * v3.3 小口瓶容量：瓶口 / 瓶颈最窄处（throatR）能塞下多少茎。
 * 各枝茎截面积之和 ≤ 咽喉面积 × 堆积率 MOUTH_PACK（圆截面在圆口里随机紧靠约 0.55–0.65，还要留出倾斜的余地，取 0.55）。
 * 只对有 throatR 的器皿（观音瓶、梅瓶）生效；其他器皿返回 null。
 */
export const MOUTH_PACK = 0.55;
export function mouthLoad(v = app.vessel, stems = app.state.stems) {
  if (!v?.throatR) return null;
  const cap = Math.PI * v.throatR ** 2 * MOUTH_PACK;
  let used = 0;
  for (const s of stems) { const r = stemRadius(objects.get(s.id)); used += Math.PI * r * r; }
  return { used: +used.toFixed(3), cap: +cap.toFixed(3), n: stems.length, frac: used / cap, full: used > cap + 1e-9, throatR: v.throatR };
}
export function ratioBase() { const v = app.vessel; return v.kenzan || v._key === 'basket' ? v.size : (v.visualH || v.height); }

/* ---------------- 约束：瓶口 + 瓶壁 + 剑山 ---------------- */
/** 入水段（入口向下 lin cm）是否完全在瓶内；采样点数随插入深度自适应 */
export function fits(px, pz, d, lin, sr) {
  const v = app.vessel, H = v.height, n = insertSamples(lin);
  for (let k = 1; k <= n; k++) {
    const t = lin * k / n, qx = px - d[0] * t, qy = H - d[1] * t, qz = pz - d[2] * t;
    if (Math.hypot(qx, qz) > v.innerR(qy) - sr - 0.05) return false;
  }
  return true;
}
/** v3.2：扫描枝的瓶内段长度由扫描几何决定（剪口深度），不能像程序花枝那样缩短入水圆柱 */
export function scanDepthOf(o) { const sc = o?.plant?.userData.scan; return sc && !sc.pending && Number.isFinite(sc.cutY) ? Math.max(0.5, -sc.cutY) : null; }
export function constrain(s, sr = 0.3, fixedLin = null) {
  const v = app.vessel, R = v.openR;
  s.tilt = clamp(Math.round(s.tilt), 0, 85);
  s.rot = ((Math.round(s.rot) % 360) + 360) % 360;
  let d0 = Math.hypot(s.x, s.z);
  if (d0 > R) { s.x *= R / d0; s.z *= R / d0; }
  if (v.kenzan) {
    const p = v.kenzan.pitch, pz = p * 0.866;
    let zi = Math.round(s.z / pz), xi = Math.round((s.x - (zi % 2 ? p / 2 : 0)) / p);
    s.x = +(xi * p + (zi % 2 ? p / 2 : 0)).toFixed(3); s.z = +(zi * pz).toFixed(3);
    d0 = Math.hypot(s.x, s.z);
    if (d0 > R) { s.x = +(s.x * R / d0).toFixed(3); s.z = +(s.z * R / d0).toFixed(3); }
    return { lin: v.insertLen, adj: false, snapped: true };
  }
  const minLin = Math.min(3.5, v.insertLen);
  const tilt0 = s.tilt;
  // v3：瓶中花枝立在瓶底（两点支撑：瓶口 + 瓶底）；花泥（藤篮）仍按插入深度
  const cap = v.pinned ? v.insertLen : Infinity;
  for (let tilt = tilt0; tilt >= 0; tilt--) {
    const d = dirOf(tilt, s.rot);
    const maxLin = Math.max(minLin, Math.min(cap, (v.height - v.bottomY - 0.3) / Math.max(d[1], 0.05)));
    const h = Math.hypot(d[0], d[2]) || 1;
    for (let shift = 0; shift <= 1.001; shift += 0.25) {
      const px = s.x + (d[0] / h * R - s.x) * shift, pz = s.z + (d[2] / h * R - s.z) * shift;
      if (shift && Math.hypot(px, pz) > R + 1e-6) continue;
      // 扫描枝：只试它真实的瓶内长度（够不到就收小倾斜 / 移到瓶口内沿），不缩短
      const lin0 = fixedLin != null ? Math.min(fixedLin, maxLin) : maxLin, linMin = fixedLin != null ? lin0 : minLin;
      for (let lin = lin0; lin >= linMin - 1e-6; lin -= 0.5) {
        if (fits(px, pz, d, lin, sr)) {
          s.x = +px.toFixed(2); s.z = +pz.toFixed(2); s.tilt = tilt;
          return { lin, adj: tilt < tilt0, shifted: shift > 0, resting: lin < maxLin - 0.01 };
        }
      }
    }
  }
  if (fixedLin != null) {
    // 扫描枝竖直也放不下（瓶内段弯、瓶颈窄）：往瓶口中心挪
    const d = dirOf(0, s.rot), lin = Math.min(fixedLin, Math.max(minLin, Math.min(cap, v.height - v.bottomY - 0.3)));
    for (let f = 0.75; f >= -1e-6; f -= 0.25) if (fits(s.x * f, s.z * f, d, lin, sr)) { s.x = +(s.x * f).toFixed(2); s.z = +(s.z * f).toFixed(2); s.tilt = 0; return { lin, adj: true, shifted: true }; }
    s.x = 0; s.z = 0; s.tilt = 0; return { lin, adj: true, shifted: true };
  }
  s.tilt = 0;
  return { lin: minLin, adj: true };
}

/* ---------------- 花枝对象 ---------------- */
/**
 * v3.2：瓶内（入水）段的材质 —— 隔着玻璃和水看，茎应该是浅一点、灰一点的绿，而不是纯黑：
 * 在花材茎材质基础上提亮、降饱和，加一点自发光（瓶身挡光时也不发黑）。共享茎材质 → 共享一份；
 * 花材独占的茎材质（在 accent 里）→ 这份也放进 accent，随花枝释放。
 */
const _subm = new WeakMap(), _hsl = {};
const SUBMERGED_TINT = new THREE.Color('#a9bba0');
export function submergedMat(m, accent) {
  if (!m) return m;
  let s = _subm.get(m);
  if (!s) {
    s = m.clone(); s.name = (m.name || 'stem') + '·submerged';
    if (s.color) { s.color.getHSL(_hsl); s.color.setHSL(_hsl.h, _hsl.s * 0.5, Math.min(0.6, _hsl.l * 1.5 + 0.2)); s.color.lerp(SUBMERGED_TINT, 0.45); }
    if (s.emissive) { s.emissive.copy(s.color).multiplyScalar(0.22); }
    if ('roughness' in s) s.roughness = Math.min(1, (s.roughness ?? 0.6) * 0.85);
    s.userData = { ...m.userData, submerged: true };
    _subm.set(m, s);
    if (accent && accent.includes(m)) accent.push(s);
  }
  return s;
}
const insertGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1); insertGeo.translate(0, 0.5, 0);
function disposeProxy(o) { if (o.proxy) { o.proxy.removeFromParent(); o.proxy.traverse(x => x.geometry?.dispose()); o.proxy = null; } }
/** v3.0-C′：统一释放一枝花的场景资源（花材几何 / 独占材质 + 拾取代理几何），删除与重建共用 */
export function disposeStemObject(o) {
  if (!o) return;
  o.root.removeFromParent();
  if (o.plant) { disposeTree(o.plant); o.plant = null; }
  disposeProxy(o);
  // o.insert 用共享的 insertGeo 与花材的 stemMat（缓存材质或 accent），不单独释放
  o.insert = null; o.def = null; o.spine = null; o.poly = null; o.samples = null;
}
export function ensureObject(s) {
  let o = objects.get(s.id);
  if (!o) {
    o = { root: new THREE.Group(), sway: new THREE.Group(), plant: null, insert: null, builtKey: '', phase: (hashSeed('phase', s.id) % 6283) / 1000, info: {} };
    o.root.userData.stemId = s.id;
    o.root.add(o.sway);
    stemsRoot.add(o.root);
    objects.set(s.id, o);
  }
  const color = s.color || PLANTS[s.type].colors[0];
  // 双色等「构建时上色」的预设也要重建；v3.1 花头大小在弯曲变形前烤进几何，所以也进 key
  const needColorRebuild = s.type === 'reed' || s.type === 'driedreed' || isBuildColor(s.type, color);
  const hs = headScaleOf(s);
  // v3.2 扫描花：剪口位置（随枝长）、水下剥叶线（随器皿水位 / 倾斜）、是否已下载完，都要重建
  const sc = isScanType(s.type) ? scanParams(s, o) : null;
  const keyStr = `${s.type}|${s.length}|${s.seed}|${needColorRebuild ? color : ''}|${hs}|${isBuildColor(s.type, color) ? 'bi' : ''}${sc ? `|${sc.cutY}|${sc.stripCm}|${sc.ready}` : ''}`;
  if (o.builtKey !== keyStr) {
    if (o.plant) { o.sway.remove(o.plant); disposeTree(o.plant); }
    o.plant = buildPlant(s.type, s.length, s.seed, color, hs, sc || undefined);
    o.def = prepareDeform(o.plant);
    o.defKey = '';
    o.sway.add(o.plant);
    o.localBox = new THREE.Box3().setFromObject(o.plant);
    // 拾取代理：较粗的隐形圆柱 + 花头球，细茎也容易点中（手机友好）
    disposeProxy(o);
    o.proxy = new THREE.Group();
    const pr = isMobile ? 1.6 : 1.1;
    const cg = new THREE.CylinderGeometry(pr, pr, s.length * 0.85, 8, 12, true); cg.translate(0, s.length * 0.425, 0);
    const cyl = new THREE.Mesh(cg, hitMat);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(Math.max(2, o.plant.userData.headR * 0.6), 10, 8), hitMat);
    hd.position.copy(o.plant.userData.head);
    o.proxy.add(cyl, hd);
    o.proxyCyl = cyl; o.proxyP0 = cg.attributes.position.array.slice(); o.proxyHead = hd;
    o.sway.add(o.proxy);
    if (!o.insert) { o.insert = new THREE.Mesh(insertGeo, o.plant.userData.stemMat); o.insert.castShadow = true; o.root.add(o.insert); }
    o.insert.material = submergedMat(o.plant.userData.stemMat, o.plant.userData.accent);
    o.insert.receiveShadow = false;
    // 扫描花的入水段就是扫描本身的茎（剪口按真实长度停在水里），不再画程序生成的入水圆柱；占位时照常画
    o.insert.visible = !(o.plant.userData.scan && !o.plant.userData.scan.pending);
    o.builtKey = keyStr;
    o.color = null;
  }
  if (o.color !== color) { setPlantColor(o.plant, color); o.color = color; }
  return o;
}
/* ---------------- v3.2 扫描花：枝长范围、剪口、水下剥叶线 ---------------- */
/** 扫描花枝长范围（纯计算见 scan/scanMath.js） */
export function scanLenRange(type, v = app.vessel, entryY = v?.height, tiltDeg = 0) {
  const sp = SCAN_SPECS[type]; if (!sp || !v) return { min: LEN_MIN, max: LEN_MAX };
  return scanLenRangeFor(sp.neckY, v, entryY, tiltDeg);
}
/** 每枝的枝长上下限（普通花材 4–110 cm；扫描花见 scanLenRange） */
export function lenRange(s) { return isScanType(s?.type) ? scanLenRange(s.type, app.vessel, objects.get(s.id)?.pose?.y ?? app.vessel?.height, s.tilt) : { min: LEN_MIN, max: LEN_MAX }; }
/** 扫描花的构建参数：枝长夹到范围内（回写 state），剪口 cutY 与水线 stripCm（模型 cm，从剪口量起，0.5 cm 一档） */
export function scanParams(s, o = objects.get(s.id)) {
  const v = app.vessel, sp = SCAN_SPECS[s.type];
  const entryY = o?.pose?.y ?? v.height;
  const r = scanLenRangeFor(sp.neckY, v, entryY, s.tilt);
  s.length = clamp(Math.round(+s.length || sp.neckY), r.min, r.max);
  return { ...scanCutAndStrip(sp.neckY, s.length, v, entryY, s.tilt), ready: scanReady(s.type) ? 1 : 0 };
}

/** v3.1：花头大小（0.5–2，默认 1；步进 0.05） */
export function headScaleOf(s) { const v = +s.headScale; return Number.isFinite(v) && v > 0 ? Math.round(clamp(v, 0.5, 2) * 20) / 20 : 1; }
/** 删除 state 里已不存在的花枝对象 */
export function pruneObjects() {
  const ids = new Set(app.state.stems.map(s => s.id));
  for (const [id, o] of objects) if (!ids.has(id)) { disposeStemObject(o); objects.delete(id); }
}

/* ---------------- 高度（花尖离桌面，含花头） ---------------- */
// 植株局部坐标系里，入口点为原点、茎沿 +Y。按 YXZ 欧拉角（先倾斜 X 再朝向 Y）摆放后，
// 世界高度 y = 入口高 + p.y·cos(tilt) − p.z·sin(tilt)，与朝向无关。
// v3：每次弯曲/下垂变形时顺带求所有（变形后）顶点（含实例化小花的包围盒角点）在当前倾斜下的最大值 = 精确花尖高度。
export const LEN_MIN = 4, LEN_MAX = 110;
/** 花尖离桌面高度（cm），不含微风摆动 */
export function tipOf(s) {
  const o = objects.get(s.id);
  if (o?.tip == null) return app.vessel.height;
  return (o.pose?.y ?? app.vessel.height) + o.tip;
}
export function totalHeight() { let h = 0; for (const s of app.state.stems) h = Math.max(h, tipOf(s)); return h; }
// 高度对枝长的斜率：用同一花枝（同类型/种子/倾斜）已测得的两点做割线估计，否则用花头位置估计
const sampleKey = s => `${s.type}|${s.seed}|${s.tilt}|${s.bend || 0}`;
function noteSample(s, o) {
  const k = sampleKey(s);
  if (!o.samples || o.samples.k !== k) o.samples = Object.assign(new Map(), { k });
  o.samples.set(s.length, o.tip);
}
export function slopeOf(s, o) {
  const L = s.length, sm = o.samples;
  if (sm && sm.size > 1 && sm.k === sampleKey(s)) {
    const pts = [...sm].sort((a, b) => Math.abs(a[0] - L) - Math.abs(b[0] - L));
    const [a, b] = pts;
    if (a[0] !== b[0]) { const k = (a[1] - b[1]) / (a[0] - b[0]); if (k > 0.03) return Math.min(k, 1.5); }
  }
  const h = o.headLocal || o.plant.userData.head, t = clamp(o.pose?.tilt ?? s.tilt, 0, 85) * D2R;
  return clamp((h.y * Math.cos(t) - h.z * Math.sin(t)) / Math.max(L, 1), 0.05, 1.2);
}
function rebuildStem(s) { const o = ensureObject(s); applyTransform(s, o); return o; }
/** 近水平阈值（cm）：枝长 +1 cm 时花尖升高不足此值，视为「接近水平」，不再加长。
 *  0.1 cm 远大于数值噪声（~1e-3），又远小于正常倾斜下的增益（≥0.5 cm/cm）；
 *  竹筒 85° 玫瑰（PR #32）实测约 0.026 cm/cm，会被拦下。 */
export const FLAT_GAIN_MIN = 0.1;
/** 把花枝的花尖调到目标高度（通过改变露出入口的枝长），返回 '' / 'max' / 'min' / 'flat' */
export function setStemHeight(s, target, { refine = true, maxDL = Infinity, tol = 0.5 } = {}) {
  let o = objects.get(s.id), hit = '';
  target = Math.max(target, app.vessel.height + 0.5);
  const L0 = s.length, h0 = tipOf(s);
  // ±1 cm 微调：单次最多改 maxDL cm 枝长（近水平 + 花头下垂时高度随枝长几乎不变，避免枝长暴涨）
  const LR = lenRange(s); // v3.2：扫描花的枝长范围更窄（真实长度）
  const lo = Math.max(LR.min, L0 - maxDL), hi = Math.min(LR.max, L0 + maxDL);
  let best = { L: s.length, err: Math.abs(h0 - target) };
  // 近水平守卫：要升高时先试 +1 cm 枝长；若花尖升高 < FLAT_GAIN_MIN，则保持原枝长不变并报 'flat'（界面提示「接近水平」）
  if (target - h0 >= tol && L0 + 1 <= hi) {
    s.length = L0 + 1; o = rebuildStem(s);
    if (tipOf(s) - h0 < FLAT_GAIN_MIN) { s.length = L0; rebuildStem(s); return 'flat'; }
    s.length = L0; o = rebuildStem(s);
  }
  for (let i = 0; i < (refine ? 4 : 1); i++) {
    const cur = tipOf(s);
    if (Math.abs(cur - target) < tol) break;
    // 单步最多改 20 cm 枝长，避免斜率估计偏小时一下跳到上限
    let L = s.length + clamp(Math.round((target - cur) / slopeOf(s, o)), -20, 20);
    if (L === s.length) L += Math.sign(target - cur);
    const Lc = clamp(L, lo, hi);
    if (Lc !== L && (Lc === LR.max || Lc === LR.min)) hit = Lc === LR.max ? 'max' : 'min';
    else if (Lc !== L) hit = 'flat';
    if (Lc === s.length) break;
    s.length = Lc; o = rebuildStem(s);
    const err = Math.abs(tipOf(s) - target);
    if (err < best.err) best = { L: s.length, err };
  }
  // 近水平且花头下垂时，最高点会在花头 / 茎拱之间切换，高度随枝长不单调：牛顿步卡住时按目标方向逐档搜索
  if (refine && best.err >= tol && (!hit || hit === 'flat')) {
    const dir = Math.sign(target - h0);
    for (const k of [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 30, 36, 44]) {
      if (k > maxDL) { hit = hit || 'flat'; break; }
      const L = clamp(L0 + dir * k, lo, hi);
      if (L === s.length && k > 1) break;
      s.length = L; o = rebuildStem(s);
      const err = Math.abs(tipOf(s) - target);
      if (err < best.err) best = { L, err };
      if (err < tol || L === LR.min || L === LR.max) break;
    }
  }
  if (refine && s.length !== best.L && Math.abs(tipOf(s) - target) - best.err > 0.3) { s.length = best.L; rebuildStem(s); }
  if (hit === 'flat' && Math.abs(tipOf(s) - target) < 0.5) hit = '';
  return hit;
}
export const limitMsg = (h, type) => isScanType(type) && (h === 'max' || h === 'min') ? (h === 'max' ? '扫描枝的真实长度有限（剪口要留在器皿里）：已到最长，减小倾斜或换矮一点的器皿' : '扫描枝的剪口已到瓶底 / 剑山：已到最短') : h === 'flat' ? '这枝接近水平、花头下垂：改枝长几乎不改变高度，减小倾斜更有效' : h === 'max' ? `已到最长（枝长 ${LEN_MAX} cm），减小倾斜可以更高` : h === 'min' ? `已到最短（露出入口 ${LEN_MIN} cm）` : '';

/** 模板参数 depth：把花尖压到 target（可低于瓶口）。先按原方式改枝长；到最短仍太高时加插深。返回花尖高度 */
export function setStemHeightDeep(s, target) {
  const hit = setStemHeight(s, target);
  if (hit !== 'min' && Math.abs(tipOf(s) - target) < 1) return tipOf(s);
  const o = ensureObject(s); applyTransform(s, o);
  const extra = tipOf(s) - target;
  if (extra > 0) { s.depth = Math.round(Math.min(60, (+s.depth || 0) + extra) * 2) / 2; applyTransform(s, o); }
  return tipOf(s);
}
/** 测试 / 对照图：模板参数的实际效果 */
export function arrangeInfo(s) {
  const o = objects.get(s.id); if (!o?.pose) return null;
  let minY = Infinity; for (const q of o.poly || []) minY = Math.min(minY, q[1]);
  return { depth: o.pose.depth || 0, entryY: o.pose.y, faceDir: o.faceW, minY, drape: o.pose.drape || null, tip: tipOf(s) };
}
/* ---------------- v3 物理姿态：两点支撑 + 互推/托住 + 弯曲下垂 ---------------- */
export const pinnedVessel = () => !!(app.vessel.kenzan || app.vessel.pinned);
const PUSH_MAX_FREE = 25, PUSH_MAX_PIN = 6; // 被挤开 / 托住时入口方向最多偏转（°）；剑山、花泥固定，只允许茎轻微弯让
const SPINE_U = [0, 0.15, 0.32, 0.5, 0.68, 0.84, 1];
// v3.2：扫描枝瓶内段不是直圆柱（百合茎偏轴），按瓶内段实际最大半径（wallR）求贴壁 / 倾斜上限
const stemRadius = o => o?.plant?.userData.wallR ?? o?.plant?.userData.stemR ?? 0.3;
const dirVec = (t, r) => [Math.sin(t) * Math.sin(r), Math.cos(t), Math.sin(t) * Math.cos(r)];
const _defaultHead = new THREE.Vector3();
const chordOffsetDeg = (L, bendDeg, droopD) => { const q = spinePts(Math.max(L, 1), bendDeg * D2R, droopD * D2R, [1])[0]; return Math.atan2(q[2], q[1]) / D2R; };
/** 垂枝：瓶口以下的茎段离瓶身外壁（内壁 + 壁厚余量）至少 sr；剑山 / 宽口器只查不穿进器皿 */
const CASC_U = [0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1];
const DRAPE_U = Array.from({ length: 21 }, (_, i) => i / 20);
export function cascadeClear(L, thB, thD, P, tilt, rot, sr) {
  const v = app.vessel;
  for (const q of spinePts(L, thB, thD, CASC_U)) {
    const w = toWorld(q, P, tilt, rot, q);
    if (w[1] >= v.height) continue;
    if (w[1] < 0.3) return false; // 碰到桌面
    if (w[1] > v.bottomY - 1 && Math.hypot(w[0], w[2]) < v.innerR(Math.max(w[1], v.bottomY)) + 0.9 + sr) return false;
  }
  return true;
}
/* ---------------- v3.1 插点（入口 + 入深）---------------- */
/** 当前器皿可选的插点机制：竹筒 = 瓶口 / 开窗；剑山；藤编篮 = 藤圈；其余 = 瓶口 */
export function insertionMechanics(v = app.vessel) {
  if (v.kenzan) return ['kenzan'];
  if (v._key === 'bamboo' || v._key === 'tallbamboo') return ['free', 'window'];
  if (v._key === 'basket' || v.foam) return ['ring'];
  return ['free'];
}
export const WINDOW_SPEC = { angleDeg: 0, widthDeg: 70 };
/** 插点机制 → 插点物理的 mechanic 参数（开窗：朝前 +Z，宽 70°，窗洞高度用物理模块默认值） */
export function physicsMechanicOf(mech) {
  return mech === 'window' ? { type: 'window', azimuth: WINDOW_SPEC.angleDeg * D2R, halfArc: WINDOW_SPEC.widthDeg / 2 * D2R } : { type: mech };
}
export function resolveInsertion(s, o, v = app.vessel) {
  const depth = scanDepthOf(o) ?? (+s.ins.depth || 0);
  const mech = physicsMechanicOf(s.ins.mech);
  // 开窗：茎从窗洞向外穿出，朝向 = 插点所在的窗洞方位（用户原来的朝向若指向瓶内，会被瓶壁卡成 0°）
  const rot = s.ins.mech === 'window' ? snapWindow({ x: +s.ins.x || 0, z: +s.ins.z || 0 }, v, mech).rot : s.rot;
  return resolveStem({
    stem: { id: String(s.id), type: s.type, length: s.length + depth, tilt: Math.min(+s.tilt || 0, TILT_MAX), rot, bend: s.bend || 0, headScale: headScaleOf(s), stemR: stemRadius(o) },
    vessel: v, mechanic: mech, insertPoint: { x: +s.ins.x || 0, z: +s.ins.z || 0 }, depth,
  });
}

/**
 * 计算一枝的物理姿态。state 里保存的是「意图」（入口点、倾斜、朝向、弯度），这里推导出真实摆放：
 * 1) 瓶中（竹筒/陶瓶/玻璃瓶）：茎立在瓶底，滑向倾斜一侧靠在瓶口上（两点支撑），途中碰到先插的花枝就停在它旁边；
 *    剑山（针位）与藤篮（花泥）固定，不滑动。
 * 2) 瓶壁约束（沿用 v2：收小倾斜 / 末端抵住瓶壁），倾斜被收小时回写到 state，滑块显示真实可达值。
 * 3) 与先插的花枝互推：后插的枝若穿过先插的枝（茎或花头），绕入口转开最小角度 → 被托住 / 挤开。
 */
export function computePose(s, o) {
  const v = app.vessel, sr = stemRadius(o), R = v.openR;
  s.bend = clamp(Math.round(+s.bend || 0), BEND_MIN, BEND_MAX);
  const earlier = [];
  for (const t of app.state.stems) { if (t.id === s.id) break; const ot = objects.get(t.id); if (ot?.pose && ot.poly) earlier.push({ s: t, o: ot }); }
  let info, p, rest;
  // v3.0-D：垂枝花材的「倾斜」可超过 85°（= 弦的目标角度）；出瓶口的茎仍按 85° 求解，多出的部分变成额外弯度
  s.tilt = clamp(Math.round(+s.tilt || 0), 0, maxTiltFor(s.type));
  const want = s.tilt, cascading = want > TILT_MAX;
  let entryY = v.height, insertion = null;
  if (s.ins && insertionMechanics(v).includes(s.ins.mech)) {
    // v3.1 插点：用户在「插点」控件里定了入口与入深 → 交给插点物理（resolveStem）求入口、实际倾斜与支撑
    let r = resolveInsertion(s, o, v);
    // 要的入深超过这个插法能插到的深度：先按物理给的入深回写，再解一次（否则第一次的「最多 0°」会把倾斜永久收成 0）
    if (r.depth < (+s.ins.depth || 0) - 0.05) {
      s.ins.depth = +r.depth.toFixed(2); r = resolveInsertion(s, o, v);
      // 插到底时茎只能竖直（末端顶住瓶底）：逐步浅一点，直到能达到想要的倾斜（最多浅到一半）
      const want = Math.min(+s.tilt || 0, TILT_MAX), d0 = s.ins.depth;
      for (let k = 1; k <= 8 && r.tilt < want - 0.5; k++) {
        s.ins.depth = +(d0 * (1 - k / 16)).toFixed(2);
        const r2 = resolveInsertion(s, o, v);
        if (r2.tilt > r.tilt) r = r2;
      }
      s.ins.depth = +r.depth.toFixed(2);
    }
    const sp = toSolverPose(r, { ...s, tilt: Math.min(s.tilt, TILT_MAX) });
    s.ins.x = +r.insertPoint.x.toFixed(3); s.ins.z = +r.insertPoint.z.toFixed(3); s.ins.depth = +r.depth.toFixed(2);
    if (r.mechanic === 'window') s.rot = Math.round(r.rot) % 360;
    p = { x: +sp.x.toFixed(3), z: +sp.z.toFixed(3), tilt: Math.min(sp.tilt, TILT_MAX), rot: sp.rot };
    s.x = +p.x.toFixed(2); s.z = +p.z.toFixed(2); // 入口同步回 x/z：「恢复自动」后从这里接着用原求解器
    if (!cascading && p.tilt < s.tilt) s.tilt = Math.round(p.tilt);
    entryY = sp.y ?? v.height;
    info = sp.info; insertion = r;
    rest = { kind: 'insert', mech: r.mechanic, support: r.support, reason: r.stability.reason };
  } else if (pinnedVessel()) {
    const c = cascading ? { ...s, tilt: TILT_MAX } : s;
    info = constrain(c, sr, scanDepthOf(o));
    if (cascading) { s.x = c.x; s.z = c.z; }
    p = { x: c.x, z: c.z, tilt: c.tilt, rot: c.rot };
    s.rot = c.rot;
    rest = { kind: v.kenzan ? 'kenzan' : 'foam' };
  } else {
    s.rot = ((Math.round(s.rot) % 360) + 360) % 360;
    const d0 = Math.hypot(s.x, s.z);
    if (d0 > R) { s.x = +(s.x * R / d0).toFixed(2); s.z = +(s.z * R / d0).toFixed(2); }
    const a = s.rot * D2R, hx = Math.sin(a), hz = Math.cos(a);
    // 靠到瓶口内沿：粗茎（如绣球）离瓶口内壁要多留一点
    const Rs = Math.max(0.3, R - Math.max(0, sr - 0.35));
    const sx = Math.hypot(s.x, s.z) > Rs ? s.x * Rs / Math.hypot(s.x, s.z) : s.x, sz = Math.hypot(s.x, s.z) > Rs ? s.z * Rs / Math.hypot(s.x, s.z) : s.z;
    const b = sx * hx + sz * hz, c = sx * sx + sz * sz - Rs * Rs;
    let tm = Math.max(0, -b + Math.sqrt(Math.max(0, b * b - c)));
    rest = { kind: 'rim' };
    for (const e of earlier) {
      const ep = e.o.pose, rr = sr + stemRadius(e.o) + 0.06;
      const fx = sx - ep.x, fz = sz - ep.z, bb = fx * hx + fz * hz, cc = fx * fx + fz * fz - rr * rr;
      if (cc <= 0) continue;
      const disc = bb * bb - cc; if (disc < 0) continue;
      const t1 = -bb - Math.sqrt(disc);
      if (t1 >= 0 && t1 < tm) { tm = t1; rest = { kind: 'stem', id: e.s.id }; }
    }
    p = { x: +(sx + hx * tm).toFixed(3), z: +(sz + hz * tm).toFixed(3), tilt: Math.min(s.tilt, TILT_MAX), rot: s.rot };
    if (v.throatR) {
      // v3.3 小口瓶（自动插点）：入口靠向倾斜一侧的瓶口沿，交给插点物理的小口瓶求解（穿过瓶颈、靠口沿、末端抵壁 / 立底）；
      // 这个倾斜在口沿处穿不过瓶颈时，入口逐步移向瓶口中心再试
      const want = p.tilt, interior = v.height - v.bottomY, depth = scanDepthOf(o) ?? interior;
      let best = null, bestF = 1;
      for (const f of [1, 0.65, 0.35, 0]) {
        const r = resolveStem({ stem: { id: String(s.id), type: s.type, length: s.length + depth, tilt: want, rot: s.rot, bend: s.bend || 0, headScale: headScaleOf(s), stemR: sr }, vessel: v, mechanic: { type: 'free' }, insertPoint: { x: p.x * f, z: p.z * f }, depth });
        const bad = r2 => Math.abs(r2.tilt - want) + (r2.shallow ? 100 : 0);
        if (!best || bad(r) < bad(best) - 1e-6) { best = r; bestF = f; }
        if (bad(r) < 0.5) break;
      }
      p = { x: +best.insertPoint.x.toFixed(3), z: +best.insertPoint.z.toFixed(3), tilt: Math.min(best.tilt, TILT_MAX), rot: s.rot };
      info = { lin: best.depth, adj: best.tilt < want - 0.5, shifted: bestF < 1, resting: !best.contacts.some(c => c.kind === 'bottom') };
    } else info = constrain(p, sr, scanDepthOf(o));
    if (!cascading && p.tilt < s.tilt) s.tilt = Math.round(p.tilt);
  }
  // 互推 / 托住
  // 垂枝：按出口倾斜 + 下垂求额外弯度，使弦达到目标倾斜；垂下的部分若贴到瓶身外壁就逐步收小
  let casc = 0, chordTarget = want;
  if (cascading) {
    const thD0 = droopDeg(s.type, p.tilt) * D2R;
    for (; chordTarget > TILT_MAX; chordTarget -= 5) {
      casc = cascadeBend(s.length, p.tilt, chordTarget, s.bend, thD0);
      if (cascadeClear(s.length, (s.bend + casc) * D2R, thD0, [p.x, entryY, p.z], p.tilt * D2R, p.rot * D2R, sr)) break;
    }
    if (chordTarget <= TILT_MAX) casc = 0;
  }
  // 模板参数 drape：从瓶口外侧翻出、沿瓶外垂到 drapeDepth × 瓶高；任何花材都可用（出口按 85° 求解，弯度二分求解）
  let drape = null;
  if (s.drape) {
    p.tilt = TILT_MAX;
    const thD0 = droopDeg(s.type, TILT_MAX) * D2R, P0 = [p.x, entryY, p.z], tgt = drapeTargetY(s, v.height);
    const minY = c => { let m = Infinity; for (const q of spinePts(s.length, (s.bend + c) * D2R, thD0, DRAPE_U)) m = Math.min(m, toWorld(q, P0, TILT_MAX * D2R, p.rot * D2R, q)[1]); return m; };
    let c = solveDecreasing(minY, tgt, 0, 180);
    // 垂下的部分贴到瓶身外壁：逐步收小弯度（垂得浅一点），直到离开瓶腹
    while (c > 0 && !cascadeClear(s.length, (s.bend + c) * D2R, thD0, P0, TILT_MAX * D2R, p.rot * D2R, sr)) c = Math.max(0, c - 2);
    casc = Math.round(c * 10) / 10; drape = { target: tgt, limited: Math.abs(minY(casc) - tgt) > 1 };
  }
  const L = s.length, thB = (s.bend + casc) * D2R, P = [p.x, entryY, p.z];
  let tilt = p.tilt * D2R, rot = p.rot * D2R;
  const u0 = dirVec(tilt, rot);
  let u = u0.slice(), lean = null;
  const lim = (pinnedVessel() || insertion ? PUSH_MAX_PIN : PUSH_MAX_FREE) * D2R;
  const headL = o.plant?.userData.head || _defaultHead.set(0, L, 0), hr = o.plant?.userData.headR ?? 3;
  if (earlier.length) {
    for (let it = 0; it < 10; it++) {
      const thD = droopDeg(s.type, tilt / D2R) * D2R;
      const pts = spinePts(L, thB, thD, SPINE_U).map(q => toWorld(q, P, tilt, rot));
      const hw = toWorld(new Spine(L, thB, thD, Math.max(L, headL.y) + 2, 48).point(headL).toArray(), P, tilt, rot);
      let worst = null;
      const consider = (pen, lev, n, id) => {
        if (pen <= 0 || lev < 1.2) return;
        const ang = pen / lev;
        if (!worst || ang > worst.ang) worst = { ang, pen, lev, n, id };
      };
      for (const e of earlier) {
        const ep = e.o.poly, rs = sr + stemRadius(e.o) + 0.05;
        for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < ep.length - 1; j++) {
          const r = segSeg(pts[i], pts[i + 1], ep[j], ep[j + 1]);
          if (r.d >= rs) continue;
          // 推开方向：从对方指向自己；若已穿过（或正好相交），推回自己入口所在的一侧 → 「靠在它上面」
          const dj = [ep[j + 1][0] - ep[j][0], ep[j + 1][1] - ep[j][1], ep[j + 1][2] - ep[j][2]], djl = Math.hypot(...dj) || 1;
          const pv = [P[0] - r.q[0], P[1] - r.q[1], P[2] - r.q[2]], k = (pv[0] * dj[0] + pv[1] * dj[1] + pv[2] * dj[2]) / (djl * djl);
          const nPiv = [pv[0] - k * dj[0], pv[1] - k * dj[1], pv[2] - k * dj[2]];
          const vv = [r.p[0] - r.q[0], r.p[1] - r.q[1], r.p[2] - r.q[2]];
          const crossed = r.d < 0.05 || vv[0] * nPiv[0] + vv[1] * nPiv[1] + vv[2] * nPiv[2] < 0;
          consider(crossed ? rs + r.d : rs - r.d, Math.hypot(r.p[0] - P[0], r.p[1] - P[1], r.p[2] - P[2]), crossed ? nPiv : vv, e.s.id);
        }
        // 花头明显嵌进对方花头
        const eh = e.o.headW, rh = (hr + (e.o.plant?.userData.headR ?? 3)) * 0.4;
        if (eh) { const dh = Math.hypot(hw[0] - eh[0], hw[1] - eh[1], hw[2] - eh[2]); if (dh < rh) consider(rh - dh, Math.hypot(hw[0] - P[0], hw[1] - P[1], hw[2] - P[2]), [hw[0] - eh[0], hw[1] - eh[1], hw[2] - eh[2]], e.s.id); }
      }
      if (!worst) break;
      let n = worst.n, nl = Math.hypot(...n);
      if (nl < 1e-4) { n = [u[2], 0, -u[0]]; nl = Math.hypot(...n) || 1; }
      n = n.map(x => x / nl);
      const dn = n[0] * u[0] + n[1] * u[1] + n[2] * u[2];
      let np = [n[0] - dn * u[0], n[1] - dn * u[1], n[2] - dn * u[2]];
      const npl = Math.hypot(...np); if (npl < 1e-4) break;
      np = np.map(x => x / npl);
      const k = Math.tan(Math.min(0.2, (worst.pen + 0.06) / worst.lev));
      let w = [u[0] + np[0] * k, u[1] + np[1] * k, u[2] + np[2] * k];
      const wl = Math.hypot(...w); w = w.map(x => x / wl);
      // 最大偏转
      const cosA = clamp(w[0] * u0[0] + w[1] * u0[1] + w[2] * u0[2], -1, 1);
      if (Math.acos(cosA) > lim) {
        const ax = Math.acos(cosA), f = lim / ax;
        w = [u0[0] + (w[0] - u0[0]) * f, u0[1] + (w[1] - u0[1]) * f, u0[2] + (w[2] - u0[2]) * f];
        const l2 = Math.hypot(...w); w = w.map(x => x / l2);
      }
      if (w[1] < Math.cos(85 * D2R)) { w[1] = Math.cos(85 * D2R); const hl = Math.hypot(w[0], w[2]) || 1, sh = Math.sin(85 * D2R) / hl; w[0] *= sh; w[2] *= sh; }
      u = w;
      tilt = Math.acos(clamp(u[1], -1, 1));
      if (tilt > 1e-4) rot = Math.atan2(u[0], u[2]);
      lean = { id: worst.id, up: n[1] > 0.35 || tilt / D2R < p.tilt - 3 };
    }
    // 瓶内段不能因此穿壁：回退一部分
    if (lean && !v.kenzan && !insertion) {
      for (let f = 1; f > 0.05 && !fits(p.x, p.z, u, info.lin, sr); f *= 0.5) {
        const w = [u0[0] + (u[0] - u0[0]) * f * 0.5, u0[1] + (u[1] - u0[1]) * f * 0.5, u0[2] + (u[2] - u0[2]) * f * 0.5];
        const l2 = Math.hypot(...w); u = w.map(x => x / l2);
        tilt = Math.acos(clamp(u[1], -1, 1)); if (tilt > 1e-4) rot = Math.atan2(u[0], u[2]);
      }
    }
  }
  const pushDeg = Math.acos(clamp(u[0] * u0[0] + u[1] * u0[1] + u[2] * u0[2], -1, 1)) / D2R;
  if (pushDeg < 0.5) lean = null;
  const poseTilt = tilt / D2R, poseRot = ((rot / D2R) % 360 + 360) % 360;
  const thBd = s.bend + casc;
  // 模板参数 depth：入口沿茎轴往瓶里沉 depth cm（茎仍在原处过瓶口，只是整枝更低）；未设置时 ex/ey/ez 就是原值
  let ex = p.x, ey = entryY, ez = p.z, lin = info.lin;
  const dep = depthFor(s, entryY - v.bottomY);
  if (dep > 0) {
    const sh = Math.min(dep * Math.tan(Math.min(poseTilt, TILT_MAX) * D2R), 2 * R);
    ex = p.x - Math.sin(rot) * sh; ez = p.z - Math.cos(rot) * sh; ey = entryY - dep;
    const lim = Math.max(0, (v.innerR ? v.innerR(Math.max(ey, v.bottomY)) : R) - sr), r0 = Math.hypot(ex, ez);
    if (r0 > lim && r0 > 0) { ex *= lim / r0; ez *= lim / r0; }
    ex = +ex.toFixed(3); ez = +ez.toFixed(3); lin = Math.max(0.5, lin - dep);
  }
  return { x: ex, y: ey, insertion, z: ez, tilt: poseTilt, rot: poseRot, lin, info, thB: thBd, casc, cascadeLimited: cascading && chordTarget < want, ...(dep > 0 ? { depth: dep } : {}), ...(drape ? { drape } : {}),
    chordTilt: cascading || drape ? poseTilt + chordOffsetDeg(L, thBd, droopDeg(s.type, poseTilt)) : poseTilt, thD: droopDeg(s.type, poseTilt), rest, lean, pushDeg };
}
/** 按弯度 + 自重下垂变形整枝；顺带求精确花尖高度与包围盒（只有参数变化时才重算） */
function deformStem(s, o, pose) {
  const sc = o.plant.userData.scan, eY = pose.y ?? app.vessel.height, wDy = sc && !sc.pending ? waterDyOf(app.vessel, eY) : null;
  // 瓶口（器壁顶）相对入口的高度；剑山水盘的盘壁很矮、很宽，不按瓶口剥
  const rDy = wDy != null && !app.vessel.kenzan ? app.vessel.height - eY : null;
  const face = hasFace(s);
  const key = `${s.length}|${pose.thB}|${pose.thD.toFixed(2)}|${pose.tilt.toFixed(2)}${wDy != null ? '|' + wDy.toFixed(2) + '|' + rDy + '|' + pose.x + '|' + pose.z + '|' + pose.rot : ''}${face ? `|f${s.faceYaw}|${s.facePitch}|${pose.rot.toFixed(2)}` : ''}`;
  if (o.defKey === key) return;
  const spine = new Spine(s.length, pose.thB * D2R, pose.thD * D2R, o.def.ymax + 1);
  const r = applyDeform(o.def, spine, pose.tilt * D2R);
  o.tip = r.tip; o.localBox = r.box; o.spine = spine;
  o.headLocal = spine.point(o.plant.userData.head, o.headLocal || new THREE.Vector3());
  // P1-1：多头花材的逐朵花头点跟花头点一样随弯曲变形
  const hp = o.plant.userData.headPoints;
  o.headPointsLocal = hp ? hp.map((h, i) => ({ p: spine.point(h.p, o.headPointsLocal?.[i]?.p || new THREE.Vector3()), r: h.r })) : null;
  deformPositions(o.proxyCyl.geometry, o.proxyP0, spine);
  o.proxyHead.position.copy(o.headLocal);
  if (wDy != null) scanWaterStrip(o.plant, wDy, pose.tilt * D2R, rDy);
  if (rDy != null) scanWallClamp(o, app.vessel);
  o.faceW = face ? orientHead(s, o, spine, pose) : null;
  o.defKey = key;
}
/**
 * 模板参数 faceYaw / facePitch：只转花头（与茎的倾斜无关）。花头顶点 = 原始高度在花头连接点附近以上、且离花头点不远的顶点，
 * 绕花头点旋转，使花头轴（茎在花头处的切向）指向目标方向。applyDeform 每次从原始顶点重算，不会累积。返回实际花脸方向（世界）。
 */
const _q = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
function orientHead(s, o, spine, pose) {
  const ud = o.plant.userData, h = ud.head, hr = ud.headR ?? 3;
  _a.copy(spine.point(h, _a)); _b.copy(h); _b.y = Math.max(0, h.y - 3); spine.point(_b, _b);
  const axL = _a.clone().sub(_b).normalize();
  _qr.setFromEuler(_e.set(pose.tilt * D2R, pose.rot * D2R, 0, 'YXZ'));
  const axW = axL.clone().applyQuaternion(_qr), cur = yawPitchOf(axW.toArray());
  const yaw = Number.isFinite(+s.faceYaw) && s.faceYaw !== null ? +s.faceYaw : cur.yaw, pitch = Number.isFinite(+s.facePitch) && s.facePitch !== null ? +s.facePitch : cur.pitch;
  const tw = new THREE.Vector3(...faceDir(yaw, pitch));
  _q.setFromUnitVectors(axW, tw); _q.premultiply(_qr.clone().invert()).multiply(_qr); // 世界旋转换到植株局部
  const pivot = _a.clone(), y0 = h.y - hr * 0.6, R2 = (hr * 2.2) ** 2;
  for (const { m, p0, n0 } of o.def.meshes) {
    const pa = m.geometry.attributes.position.array, na = n0 ? m.geometry.attributes.normal.array : null; let ch = false;
    for (let k = 0; k < p0.length; k += 3) {
      if (p0[k + 1] < y0) continue;
      _v.set(pa[k], pa[k + 1], pa[k + 2]); if (_v.distanceToSquared(pivot) > R2) continue;
      _v.sub(pivot).applyQuaternion(_q).add(pivot); pa[k] = _v.x; pa[k + 1] = _v.y; pa[k + 2] = _v.z; ch = true;
      if (na) { _v.set(na[k], na[k + 1], na[k + 2]).applyQuaternion(_q); na[k] = _v.x; na[k + 1] = _v.y; na[k + 2] = _v.z; }
    }
    if (ch) { m.geometry.attributes.position.needsUpdate = true; if (na) m.geometry.attributes.normal.needsUpdate = true; m.geometry.computeBoundingSphere(); }
  }
  return tw.toArray();
}
/**
 * v3.2 复审：扫描枝瓶内段是真实的弯茎（不是直圆柱），在窄瓶颈里即使立在正中，弯出去的那一段也可能穿出玻璃。
 * 最后一道几何夹紧：瓶口以下的主茎顶点若超出内壁（留 0.08 cm），沿水平方向收回到内壁以内。
 * 只动瓶内看不清的那一小段；每次变形都从原始顶点重算（applyDeform 先复位），不会累积。
 */
const _wp = new THREE.Vector3(), _wMi = new THREE.Matrix4();
function scanWallClamp(o, v) {
  if (!v.innerR || v.kenzan) return 0;
  o.root.updateMatrix(); o.plant.updateMatrix(); // 不含风摆（瞬时）
  const M = o.root.matrix.clone().multiply(o.plant.matrix); _wMi.copy(M).invert();
  const rim = v.height - 0.05; let n = 0;
  for (const m of o.plant.children) {
    if (!m.isMesh || m.userData.scanRole !== 'trunk') continue;
    m.updateMatrix(); const Mm = M.clone().multiply(m.matrix), Mmi = Mm.clone().invert();
    const a = m.geometry.attributes.position.array; let ch = false;
    for (let i = 0; i < a.length; i += 3) {
      if (a[i + 1] > 0.5) continue;
      _wp.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(Mm);
      if (_wp.y >= rim) continue;
      const lim = v.innerR(Math.max(_wp.y, v.bottomY)) - 0.08, r = Math.hypot(_wp.x, _wp.z);
      if (lim <= 0 || r <= lim) continue;
      _wp.x *= lim / r; _wp.z *= lim / r; _wp.applyMatrix4(Mmi);
      a[i] = _wp.x; a[i + 1] = _wp.y; a[i + 2] = _wp.z; ch = true; n++;
    }
    if (ch) { m.geometry.attributes.position.needsUpdate = true; m.geometry.computeBoundingSphere(); }
  }
  if (o.plant.userData.scan) o.plant.userData.scan.wallClamped = n;
  return n;
}
/** 水面相对入口的高度（cm，负 = 在入口以下）。花泥：整块花泥都是湿的 */
function waterDyOf(v, entryY) { const w = v.foam ? Math.min(v.waterY ?? v.height, v.height) : (v.waterY ?? v.bottomY); return w - entryY; }
/**
 * v3.2：扫描枝的「水下剥叶」几何复核。加载器按枝轴高度剥叶（stripBelowCm），但叶片向外伸、
 * 枝倾斜或弯曲后，靠下的叶尖仍可能低于水面 —— 这里按变形后的实际顶点与当前倾斜再检一次：
 * 世界高度 = 入口高 + y·cos(tilt) − z·sin(tilt)（与朝向无关）。器皿内（y < 0.5）有顶点低于水面的
 * 叶片 / 侧花头（连同其花梗）隐藏（器皿内 = 沿枝轴低于入口，水盘水面高过针座时放宽到水面以上 1 cm）。主花头 head_0 永不隐藏。
 */
export function scanWaterStrip(plant, wDy, tilt, rDy = null) {
  // yIn：沿枝轴仍算「在器皿里」的上限（高瓶 = 入口；水盘 / 剑山水面高过针座时放宽到水面以上 1 cm）
  // v3.2 复审：瓶口以下、水面以上的叶片 / 侧花头也摘（否则在窄瓶颈里会穿出瓶壁；插花时瓶内的叶本来也要去掉）
  const lim = rDy == null ? wDy + 0.3 : Math.max(wDy + 0.3, rDy - 0.3);
  const c = Math.cos(tilt), sn = Math.sin(tilt), yIn = Math.max(0.5, wDy + 1), hidden = [], heads = new Set();
  const test = m => { const p = m.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) if (p[i + 1] < yIn && p[i + 1] * c - p[i + 2] * sn < lim) return true; return false; };
  for (const m of plant.children) {
    if (!m.isMesh) continue;
    const r = m.userData.scanRole;
    if (r === 'leaf') { m.visible = !test(m); if (!m.visible) hidden.push(m.name); }
    else if (r === 'head' && m.userData.scanHead) { if (test(m)) heads.add(m.userData.scanHead); }
    else if (r === 'peduncle' && m.userData.scanPed) { if (test(m)) heads.add(m.userData.scanPed); }
  }
  for (const m of plant.children) {
    const r = m.userData.scanRole, i = r === 'head' ? m.userData.scanHead : r === 'peduncle' ? m.userData.scanPed : null;
    if (i == null || !i) continue;
    m.visible = !heads.has(i); if (!m.visible) hidden.push(m.name);
  }
  plant.userData.scan.waterHidden = hidden; plant.userData.scan.waterHiddenHeads = [...heads];
  return hidden;
}
export function applyTransform(s, o) {
  const v = app.vessel, pose = computePose(s, o);
  o.pose = pose; o.info = pose.info;
  o.root.position.set(pose.x, pose.y ?? v.height, pose.z);
  o.root.rotation.set(pose.tilt * D2R, pose.rot * D2R, 0, 'YXZ');
  const sr = o.plant.userData.stemR;
  o.insert.scale.set(sr, pose.lin, sr);
  o.insert.position.y = -pose.lin;
  deformStem(s, o, pose);
  // 蝴蝶兰：花面朝植株局部 -X（弯曲只动 YZ，不会把花弯成侧面）。按默认正面机位方位（26°）
  // 选择是否沿 X 镜像，使花面朝向观者——花艺师插蝴蝶兰时也会把花面转向正面。
  const fa = o.plant.userData.faceAxis;
  if (fa) {
    // 迟滞：只有越过 ±15° 才换面，避免在 26°/206° 附近来回闪翻
    const sn = Math.sin((pose.rot - 26) * D2R), cur = o.plant.scale.x < 0 ? -1 : 1;
    if (cur > 0 ? sn < -0.26 : sn > 0.26) o.plant.scale.x = -cur;
    else if (o.plant.scale.x !== cur) o.plant.scale.x = cur;
  }
  const P = [pose.x, pose.y ?? v.height, pose.z], t = pose.tilt * D2R, r = pose.rot * D2R;
  o.poly = spinePts(s.length, pose.thB * D2R, pose.thD * D2R, SPINE_U).map(q => toWorld(q, P, t, r));
  o.headW = toWorld(o.headLocal.toArray(), P, t, r, o.headW);
  noteSample(s, o);
  return pose.info;
}
/** 全部花枝按插入顺序求解（先插的托住后插的）。只在编辑时调用。 */
export function solveAll() { for (const s of app.state.stems) applyTransform(s, ensureObject(s)); invalidate(); }
/** 「自然倾倒」：松手后在重力下倒向瓶口，直到末端滑到对侧瓶底角，或靠到先插的花枝上。返回新的倾斜。 */
export function settleTilt(s) {
  if (pinnedVessel() || s.ins) return null;
  const o = objects.get(s.id);
  let best = s.tilt;
  for (let t = Math.max(0, s.tilt); t <= 85; t++) {
    const c = { ...s, tilt: t };
    const pose = computePose(c, o);
    if (c.tilt < t || pose.info.resting) break; // 瓶壁挡住 / 末端已离开瓶底（滑到对侧瓶壁）
    best = t;
    if (pose.lean && pose.pushDeg > 0.6) break; // 靠在先插的花枝上
  }
  return best;
}

/* ---------------- 稳定性：整体重心 vs 器皿底座（剑山：剑山底座） ---------------- */
const STAB_U = [0.1, 0.3, 0.5, 0.7, 0.9];
export function computeStabilityData() {
  const v = app.vessel, items = [];
  for (const s of app.state.stems) {
    const o = objects.get(s.id), pose = o?.pose; if (!pose || !o.headW) continue;
    const ph = PHYS[s.type] || { rho: 0.4, head: 10 };
    const P = [pose.x, pose.y ?? v.height, pose.z], t = pose.tilt * D2R, r = pose.rot * D2R;
    const m = ph.rho * s.length / STAB_U.length;
    for (const q of spinePts(s.length, pose.thB * D2R, pose.thD * D2R, STAB_U)) { const w = toWorld(q, P, t, r, q); items.push({ m, x: w[0], y: w[1], z: w[2] }); }
    if (ph.head) items.push({ m: ph.head * headScaleOf(s) ** 2, x: o.headW[0], y: o.headW[1], z: o.headW[2] }); // v3.1：花头放大 → 质量按面积增加
    const d = dirOf(pose.tilt, pose.rot), li = pose.lin;
    items.push({ m: ph.rho * li, x: P[0] - d[0] * li / 2, y: P[1] - d[1] * li / 2, z: P[2] - d[2] * li / 2 });
  }
  let support;
  if (v.kenzan) support = { r: v.kenzan.r, m: v.kenzan.mass, y: v.kenzan.y, label: '剑山底座', water: 0 };
  else {
    const wm = v.foam ? v.foamWater * app.state.water : waterMass(v, v.waterY);
    const hy = (v.visualH || v.height) * 0.42;
    support = { r: v.baseR, m: v.mass + wm, y: (v.mass * hy + wm * (v.bottomY + v.waterY) / 2) / Math.max(1, v.mass + wm), label: '器皿底座', water: wm };
  }
  const stab = stabilityOf(items, support); stab.support = support; stab.n = app.state.stems.length;
  return stab;
}

/* ---------------- 测量 / 几何查询 ---------------- */
const _box = new THREE.Box3();
export function stemBox(o) { return _box.copy(o.localBox).applyMatrix4(o.plant.matrixWorld); }
/** 花头 / 茎基 / 轴向（世界坐标）。out 可复用（重叠检测热路径） */
export function stemGeomWorld(s, out) {
  const o = objects.get(s.id), pose = o.pose || s;
  out = out || { head: new THREE.Vector3(), base: new THREE.Vector3(), axis: new THREE.Vector3() };
  out.head.copy(o.headLocal || o.plant.userData.head).applyMatrix4(o.plant.matrixWorld);
  out.base.set(0, 3, 0).applyMatrix4(o.root.matrixWorld);
  out.axis.fromArray(dirOf(pose.tilt, pose.rot));
  out.headR = o.plant.userData.headR; out.sr = o.plant.userData.stemR;
  // heads：逐朵花头（世界坐标）。单头花材只有一项，等于 head / headR
  const local = o.headPointsLocal || o.plant.userData.headPoints;
  out.heads = local
    ? local.map(h => ({ p: h.p.clone().applyMatrix4(o.plant.matrixWorld), r: h.r }))
    : [{ p: out.head.clone(), r: out.headR }];
  return out;
}
const _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3(), _r = new THREE.Vector3(), _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
function segDist(p1, q1, p2, q2) {
  const d1 = _d1.subVectors(q1, p1), d2 = _d2.subVectors(q2, p2), r = _r.subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  const c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  s = den > 1e-8 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-c / a, 0, 1) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - c) / a, 0, 1) : 0; }
  return { d: _pa.copy(p1).addScaledVector(d1, s).distanceTo(_pb.copy(p2).addScaledVector(d2, t)), s, t };
}
const _geomPool = [];
/** 重叠检测：返回 { overlaps:[[idA,idB,mid|null]], G }（G 为复用的几何缓存） */
export function computeOverlapData() {
  const overlaps = [], stems = app.state.stems, rings = new Map();
  while (_geomPool.length < stems.length) _geomPool.push({ head: new THREE.Vector3(), base: new THREE.Vector3(), axis: new THREE.Vector3() });
  const G = stems.map((s, i) => { const g = stemGeomWorld(s, _geomPool[i]); g.s = s; return g; });
  for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
    const A = G[i], B = G[j];
    // P1-1：花头重叠逐朵比较，取相对阈值最近的一对
    let closest = null;
    for (const a of A.heads) for (const b of B.heads) {
      const d = a.p.distanceTo(b.p), k = d / ((a.r + b.r) * 0.5);
      if (!closest || k < closest.k) closest = { d, k, a, b };
    }
    const headHit = closest.k < 1;
    const sd = segDist(A.base, A.head, B.base, B.head);
    // 下半段茎沿入口方向并行贴在一起
    const Lm = Math.min(A.s.length, B.s.length) * 0.5;
    let par = 0;
    for (const k of [0.3, 0.6, 1]) if (_pa.copy(A.base).addScaledVector(A.axis, Lm * k).distanceTo(_pb.copy(B.base).addScaledVector(B.axis, Lm * k)) < A.sr + B.sr + 0.8) par++;
    if (headHit || par >= 2 || (sd.d < A.sr + B.sr + 0.15 && sd.s > 0.2 && sd.t > 0.2)) {
      overlaps.push([A.s.id, B.s.id, headHit ? closest.a.p.clone().lerp(closest.b.p, 0.5) : null]);
      // 警示圈画在冲突的那朵花上（茎重叠时画在各自的花头点）
      if (headHit) { rings.set(A.s.id, closest.a); rings.set(B.s.id, closest.b); }
    }
  }
  return { overlaps, G, rings };
}

/* ---------------- 新花枝落点（简单避让） ---------------- */
export function pickPlacement(type, length, tilt) {
  const v = app.vessel, R = v.openR * 0.75;
  const heads = app.state.stems.map(s => stemGeomWorld(s).head);
  const h = new THREE.Vector3();
  let best = null;
  for (let i = 0; i < 48; i++) {
    const a = rand() * 6.283, d = Math.sqrt(rand()) * R, rot = (i * 37 + rand() * 20) % 360;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const dir = dirOf(tilt, rot);
    h.set(x + dir[0] * length * 0.8, v.height + dir[1] * length * 0.8, z + dir[2] * length * 0.8);
    const sc = heads.length ? Math.min(...heads.map(p => p.distanceTo(h))) : rand();
    if (!best || sc > best.sc) best = { sc, x, z, rot };
  }
  return best;
}

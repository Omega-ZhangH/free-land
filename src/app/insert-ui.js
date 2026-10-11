// v3.1「插点」：Codex 的插点控件（insert-point/widget.js，六角 1.8 cm 吸附、剑山 openR 3.6、深度以针长封顶）
// + Cursor 插点物理（insert-point/insertion-physics.js，经 solver.computePose 调用）接入宿主。
// 用户在控件里定了插点 → stem.ins = { mech, x, z, depth }；「恢复自动」删除 stem.ins，回到原来的自动摆放。
// 改入深时整枝长度不变：露出长度 stem.length = 整枝 − 入深。
import * as THREE from 'three';
import { $, $$ } from './util.js';
import { app, objects, selected, nameOf, hooks } from './store.js';
import { scene, exportHidden, invalidate } from './renderer.js';
import { beginPending, commitPending, cancelPending, record } from './history.js';
import { insertionMechanics, WINDOW_SPEC, mouthLoad, MOUTH_PACK } from './solver.js';
import { LEN_MIN, LEN_MAX } from './solver.js';
import { createInsertWidget } from './insert-point/widget.js';
import { createRimMarker } from './insert-point/rim-marker.js';
import { widgetCfg, widgetDepthLimit, stabilityHints, windowOpening, contactNames } from './insert-point/physics-adapter.js';

export const MECH_LABEL = { free: '自由', kenzan: '剑山', window: '开窗', ring: '藤圈' };
const MECH_NOTE = {
  free: '瓶口内任意一点；茎末端落到瓶底或靠到瓶壁。',
  kenzan: '插在剑山针上（六角针阵，只显示可插半径 3.6 cm 内的针位）；入深以针长 1.2 cm 封顶。',
  window: '竹筒正面开窗（70°）：茎从窗洞穿出，倾斜由窗沿决定。',
  ring: '花泥 / 藤圈六角格（节距 1.8 cm），插点吸附到最近的格点。',
};
const round1 = x => Math.round(x * 10) / 10;

/** 器皿 + 机制 → 控件配置（开窗用 WINDOW_SPEC，与求解器一致） */
export function cfgFor(vessel, vkey, mech) {
  const cfg = widgetCfg(vessel, mech === 'window' ? 'window' : vkey);
  if (mech === 'window') return { ...cfg, angleDeg: WINDOW_SPEC.angleDeg, widthDeg: WINDOW_SPEC.widthDeg };
  return cfg;
}
/** 默认入深：剑山 = 针长；其余 = 器内深度（插到瓶底） */
export function defaultDepth(vessel, mech) {
  const lim = widgetDepthLimit(vessel, { mode: mech });
  return round1(mech === 'kenzan' ? Math.min(lim, vessel.insertLen ?? lim) : lim);
}

/** 求解器把入深收浅后（插不到那么深），按「整枝长度不变」把露出长度补回来 */
function keepTotal(s, total) {
  if (!s?.ins) return;
  const len = round1(Math.min(LEN_MAX, Math.max(LEN_MIN, total - s.ins.depth)));
  if (Math.abs(len - s.length) > 0.05) { s.length = len; hooks.sync(); }
}

let widget = null, widgetKey = '', marker = null, markerKey = '', windowMesh = null, windowKey = '';
let gesture = null; // { id, total, moved }
const request = new Map(); // stemId → 用户在控件里要的 { insertPoint, depth }（提示里比较用）

function mechOf(s, v = app.vessel) {
  const list = insertionMechanics(v);
  return s?.ins && list.includes(s.ins.mech) ? s.ins.mech : list[0];
}
function entryOf(s) {
  if (s.ins) return { x: +s.ins.x || 0, z: +s.ins.z || 0 };
  const p = objects.get(s.id)?.pose;
  return { x: p?.x ?? s.x ?? 0, z: p?.z ?? s.z ?? 0 };
}
function depthOf(s, mech) {
  if (s.ins) return +s.ins.depth || 0;
  // 还没定插点：用原求解器给出的瓶内茎长（整枝 = 露出 + 瓶内），没有时用默认入深
  const lin = objects.get(s.id)?.pose?.lin;
  return Number.isFinite(lin) && lin > 0 ? round1(lin) : defaultDepth(app.vessel, mech);
}

function onWidgetChange(detail) {
  const s = selected(); if (!s) return;
  if (!gesture || gesture.id !== s.id) gesture = { id: s.id, total: s.length + depthOf(s, mechOf(s)), moved: false };
  beginPending();
  const mech = mechOf(s);
  const depth = Math.min(detail.depth, gesture.total - LEN_MIN);
  s.ins = { mech, x: +detail.x.toFixed(3), z: +detail.z.toFixed(3), depth: round1(depth) };
  s.length = round1(Math.min(LEN_MAX, Math.max(LEN_MIN, gesture.total - s.ins.depth)));
  request.set(s.id, { insertPoint: { x: detail.x, z: detail.z }, depth: detail.depth });
  gesture.moved = true;
  hooks.sync();
  keepTotal(s, gesture.total);
}
function endGesture() {
  if (!gesture) return;
  const moved = gesture.moved; gesture = null;
  moved ? commitPending() : cancelPending();
  updateInsertPanel(selected());
}

function ensureWidget(s, mech) {
  const v = app.vessel, key = `${app.state.vessel}|${mech}`;
  const total = s.length + depthOf(s, mech);
  if (!widget || widgetKey !== key) {
    widget?.destroy();
    const host = $('#ins-widget');
    widget = createInsertWidget(host, {
      cfg: cfgFor(v, app.state.vessel, mech), size: 200, stemLen: total,
      vesselDepth: widgetDepthLimit(v, { mode: mech }), depth: depthOf(s, mech), value: entryOf(s), onChange: onWidgetChange,
    });
    widgetKey = key;
    const svg = widget.el.querySelector('svg'), slider = widget.el.querySelector('.depth');
    svg.addEventListener('pointerup', endGesture); svg.addEventListener('pointercancel', endGesture);
    slider.addEventListener('change', e => { e.stopPropagation(); endGesture(); });
    slider.setAttribute('aria-label', '入深（cm）');
    widget.el.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) endGesture(); });
  } else if (!gesture) {
    widget.setStemLen(total); widget.setDepth(depthOf(s, mech)); widget.setValue(entryOf(s));
  }
}

function hintsFor(s) {
  const r = objects.get(s.id)?.pose?.insertion;
  if (!r) return [];
  const req = request.get(s.id) || { insertPoint: r.insertPoint, depth: r.depth };
  try { return stabilityHints(r, req); } catch (e) { console.warn('插点提示失败', e); return []; }
}

/** 三维口沿标记（只显示，不接管画布拖动：画布上拖花枝本身就会移动插点） */
function updateMarker(s, mech) {
  const show = !!(s?.ins && mech !== 'window');
  const key = show ? `${app.state.vessel}|${mech}` : '';
  if (marker && markerKey !== key) { marker.dispose(); exportHidden.splice(exportHidden.indexOf(marker.group), 1); marker = null; }
  if (show && !marker) {
    const v = app.vessel;
    const rimY = mech === 'kenzan' ? (v.kenzan?.y ?? v.bottomY) + 0.6 : v.height;
    marker = createRimMarker({ scene, camera: null, domElement: null, rimY, cfg: cfgFor(v, app.state.vessel, mech) });
    exportHidden.push(marker.group);
    markerKey = key;
  }
  if (marker && show) marker.setValue({ x: +s.ins.x, z: +s.ins.z });
}
/** 竹筒开窗：有花枝用「开窗」时，在竹筒正面画出窗洞（半透明深色，不改器皿几何） */
function updateWindow() {
  const v = app.vessel;
  const on = insertionMechanics(v).includes('window') && app.state.stems.some(t => t.ins?.mech === 'window');
  const key = on ? app.state.vessel : '';
  if (windowMesh && (windowKey !== key || windowMesh.userData.vessel !== v)) { scene.remove(windowMesh); windowMesh.geometry.dispose(); windowMesh.material.dispose(); windowMesh = null; }
  if (on && !windowMesh) {
    const spec = windowOpening(v, { mode: 'window', angleDeg: WINDOW_SPEC.angleDeg, widthDeg: WINDOW_SPEC.widthDeg });
    // 贴着竹筒外壁的轮廓（读器皿 LatheGeometry 的母线，含竹节鼓起），外移 0.06 cm，避免与外壁穿插
    let lathe = null;
    v.group.traverse(o => { if (!lathe && o.isMesh && o.geometry?.type === 'LatheGeometry') lathe = o.geometry; });
    const prof = [];
    if (lathe) {
      const pos = lathe.attributes.position, n = lathe.parameters.points.length;
      for (let j = 0; j < n; j++) { const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j); if (y >= spec.y0 - 1e-6 && y <= spec.y1 + 1e-6) prof.push(new THREE.Vector2(Math.hypot(x, z) + 0.06, y)); }
    }
    if (prof.length < 2) { const r = ((v.size ?? 0) - v.height) / 2 * 1.03 + 0.06; prof.length = 0; prof.push(new THREE.Vector2(r, spec.y0), new THREE.Vector2(r, spec.y1)); }
    const g = new THREE.LatheGeometry(prof, 24, spec.azimuth - spec.halfArc, spec.halfArc * 2);
    const m = new THREE.MeshBasicMaterial({ color: 0x241d14, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
    windowMesh = new THREE.Mesh(g, m);
    windowMesh.renderOrder = 1;
    windowMesh.name = 'bamboo-window';
    windowMesh.userData.vessel = v;
    scene.add(windowMesh);
    windowKey = key;
  }
}

export function updateInsertPanel(s) {
  updateWindow();
  const body = $('#ins-body'), hint = $('#ins-hint');
  if (!body) return;
  hint.classList.toggle('hidden', !!s); body.classList.toggle('hidden', !s);
  const mech = s ? mechOf(s) : null;
  updateMarker(s, mech);
  invalidate();
  if (!s) return;
  $('#ins-name').textContent = `已选：${nameOf(s.id)}`;
  const list = insertionMechanics(app.vessel);
  const seg = $('#ins-mech');
  seg.innerHTML = list.map(m => `<button data-mech="${m}" class="${m === mech ? 'active' : ''}" aria-pressed="${m === mech}">${MECH_LABEL[m]}</button>`).join('');
  $$('#ins-mech button').forEach(b => b.onclick = () => setMechanic(b.dataset.mech));
  const L = mouthLoad();
  $('#ins-note').textContent = (L ? '小口瓶：插点可在整个瓶口圆内任选；茎靠在瓶口沿上向外倾，末端插到瓶底或抵住瓶颈 / 瓶壁。' : MECH_NOTE[mech]) + (app.vessel.kenzan ? ' 浅水盘器内深度 1.12 cm（比针长还浅），器皿参数「待确认」。' : '')
    + (L ? ` 瓶口最窄处内径约 ${(L.throatR * 2).toFixed(1)} cm，现有 ${L.n} 枝茎截面约占可用面积的 ${Math.round(L.frac * 100)}%（按 ${Math.round(MOUTH_PACK * 100)}% 堆积率算满）。` : '');
  ensureWidget(s, mech);
  const r = objects.get(s.id)?.pose?.insertion;
  const st = $('#ins-state');
  if (!s.ins) st.innerHTML = '<b>自动</b>：插点由原求解器决定（拖动圆盘或入深滑块即改为手动插点）';
  else if (r) st.innerHTML = `<b>${MECH_LABEL[r.mechanic] || r.mechanic}</b> · 入深 ${r.depth.toFixed(1)} cm · 露出 ${s.length} cm · 倾斜 ${Math.round(r.tilt)}°（最多 ${Math.round(r.maxTilt)}°）${contactNames(r).length ? ' · 接触：' + contactNames(r).join('、') : ''}`;
  else st.textContent = '';
  const hs = s.ins ? hintsFor(s) : [];
  $('#ins-hints').innerHTML = hs.map(h => `<li class="lv-${h.level}">${h.text.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</li>`).join('');
  $('#ins-auto').disabled = !s.ins;
}

export function setMechanic(mech) {
  const s = selected(); if (!s) return;
  if (!insertionMechanics(app.vessel).includes(mech)) return;
  if (s.ins?.mech === mech) return;
  record();
  const total = s.length + depthOf(s, mechOf(s));
  const depth = Math.min(s.ins ? defaultDepth(app.vessel, mech) : Math.min(depthOf(s, mech), defaultDepth(app.vessel, mech)), total - LEN_MIN);
  const e = entryOf(s);
  s.ins = { mech, x: e.x, z: e.z, depth };
  s.length = round1(Math.min(LEN_MAX, Math.max(LEN_MIN, total - depth)));
  request.delete(s.id);
  hooks.sync();
  keepTotal(s, total);
}
/** 恢复自动：删掉插点，露出长度不变 */
export function clearInsertion() {
  const s = selected(); if (!s?.ins) return;
  record(); delete s.ins; request.delete(s.id); hooks.sync();
}
/** 测试 / 脚本用：直接设插点（一步撤销） */
export function setInsertion(id, ins) {
  const s = app.state.stems.find(t => t.id === id); if (!s) return null;
  record();
  const mech = insertionMechanics(app.vessel).includes(ins.mech) ? ins.mech : insertionMechanics(app.vessel)[0];
  const total = s.length + depthOf(s, mechOf(s));
  const depth = Math.min(ins.depth ?? defaultDepth(app.vessel, mech), total - LEN_MIN);
  s.ins = { mech, x: +ins.x || 0, z: +ins.z || 0, depth: round1(depth) };
  s.length = round1(Math.min(LEN_MAX, Math.max(LEN_MIN, total - s.ins.depth)));
  request.set(id, { insertPoint: { x: s.ins.x, z: s.ins.z }, depth: s.ins.depth });
  hooks.sync();
  keepTotal(s, total);
  return s.ins;
}
$('#ins-auto')?.addEventListener('click', clearInsertion);

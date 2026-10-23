// 指针交互：点选花枝、拖动入口位置、倾斜/朝向/高度/弯度手柄（鼠标与触控）
import * as THREE from 'three';
import { BEND_MIN, BEND_MAX, spinePts, maxTiltFor } from '../physics.js';
import { D2R, clamp, toast } from './util.js';
import { app, objects, selected, stemById } from './store.js';
import { camera, canvas, stageEl, controls, view, invalidate } from './renderer.js';
import { stemsRoot, tipOf, setStemHeight, limitMsg, solveAll } from './solver.js';
import { gizmo, gizmoHits, gizmoInfo, BEND_K } from './overlays.js';
import { snapshot, pushUndo } from './history.js';
import { sync, afterChange } from './sync.js';
import { select, updatePanel } from './panel.js';

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let downPos = null;
// 拖动热路径复用的临时对象
const _P = new THREE.Vector3(), _hit = new THREE.Vector3(), _oc = new THREE.Vector3(), _q = new THREE.Quaternion();
const _hPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function setNdc(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}
/** 屏幕坐标（clientX/Y）处拾取到的花枝 id（测试也用） */
export function pickStem(e) {
  setNdc(e);
  const hits = raycaster.intersectObjects(stemsRoot.children, true);
  for (const h of hits) { let o = h.object; while (o && o.userData.stemId === undefined) o = o.parent; if (o) return o.userData.stemId; }
  return null;
}
function pickGizmo(e) {
  if (!gizmo.visible) return null;
  setNdc(e);
  gizmo.updateMatrixWorld(true);
  const h = raycaster.intersectObjects(gizmoHits, false)[0];
  return h ? h.object.userData.gz : null;
}
function dragBasis() {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  let away = fwd.clone().setY(0), k = 1;
  if (away.length() < 0.2) away = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).setY(0);
  else k = 1 / Math.max(0.4, Math.abs(fwd.y) + 0.25);
  away.normalize();
  return { right, away, k };
}
/** 让茎中段的横向偏移（弯曲平面内）= zt，反解弯度（°） */
function bendForMid(s, pose, zt) {
  const thD = pose.thD * D2R, cs = pose.casc || 0, f = b => spinePts(s.length, (b + cs) * D2R, thD, [BEND_K])[0][2];
  let lo = BEND_MIN, hi = BEND_MAX;
  if (zt <= f(lo)) return lo; if (zt >= f(hi)) return hi;
  for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (f(m) < zt) lo = m; else hi = m; }
  return Math.round((lo + hi) / 2);
}
function gizmoDrag(e) {
  const drag = app.drag, s = stemById(drag.id); if (!s) return;
  setNdc(e);
  const o0 = objects.get(s.id), pz = o0.pose || s;
  const P = _P.set(pz.x, app.vessel.height, pz.z);
  if (drag.kind === 'bend') {
    const hit = raycaster.ray.intersectPlane(drag.plane, _hit);
    if (!hit) return;
    const loc = o0.root.worldToLocal(hit);
    const nb = bendForMid(s, o0.pose, drag.z0 + (loc.z - drag.lz0));
    if (nb !== s.bend) { s.bend = nb; drag.moved = true; solveAll(); afterChange(); updatePanel(); }
    return;
  }
  if (drag.kind === 'height') {
    let dy;
    const hit = drag.plane && raycaster.ray.intersectPlane(drag.plane, _hit);
    if (hit) dy = hit.y - drag.y0;
    else dy = -(e.clientY - drag.py) * drag.pxScale;
    const hitLim = setStemHeight(s, drag.startTip + dy, { refine: false });
    if (hitLim && !drag.warned) { toast(limitMsg(hitLim, s.type)); drag.warned = true; }
    drag.moved = true;
    sync();
    return;
  }
  if (drag.kind === 'tip') {
    const Rh = drag.L, o = raycaster.ray.origin, d = raycaster.ray.direction;
    const oc = _oc.copy(o).sub(P), b = oc.dot(d), c = oc.dot(oc) - Rh * Rh, disc = b * b - c;
    const hit = _hit.copy(o).addScaledVector(d, disc >= 0 ? -b - Math.sqrt(disc) : -b);
    const dir = hit.sub(P).normalize();
    s.tilt = clamp(Math.round(Math.acos(clamp(dir.y, -1, 1)) / D2R), 0, maxTiltFor(s.type));
    if (s.tilt > 0) s.rot = Math.round(((Math.atan2(dir.x, dir.z) / D2R) + 360) % 360);
  } else {
    _hPlane.constant = -app.vessel.height;
    const hit = raycaster.ray.intersectPlane(_hPlane, _hit);
    if (!hit) return;
    s.rot = Math.round(((Math.atan2(hit.x - P.x, hit.z - P.z) / D2R) + 360) % 360);
  }
  solveAll();
  const info = objects.get(s.id).info;
  if (info.adj && !drag.warned) { toast('瓶内茎段碰到瓶壁，倾斜已限制'); drag.warned = true; }
  drag.moved = true;
  afterChange(); updatePanel();
}
/*
 * v3.4 触控手感：
 * - 本监听器用捕获阶段注册，先于 OrbitControls：点中花枝 / 手柄时先关掉 controls，OrbitControls 根本收不到这根手指
 *   （v3.3 里 OrbitControls 先处理 pointerdown，会把这根手指记进旋转手势并触发 start → 视角被标为「手动」）。
 * - 正在拖花枝 / 手柄时，第二根手指不再拾取、也不会转动 / 缩放相机；拖动只跟第一根手指。
 * - 先在空白处按下（单指转视角 / 双指缩放）时，后落下的手指即使压在花枝上也不会开始拖花枝。
 * - 触控点选的抖动容差放宽（点选不会把花枝挪 1–2 cm）。
 */
const activeTouches = new Set();
const TOUCH_SLOP = 8, MOUSE_SLOP = 3;
let suppressClick = false;
function trackUp(e) { activeTouches.delete(e.pointerId); }
window.addEventListener('pointerup', trackUp, true);
window.addEventListener('pointercancel', trackUp, true);
stageEl.addEventListener('click', e => {
  if (!suppressClick) return;
  suppressClick = false;
  e.stopImmediatePropagation();
  e.preventDefault();
}, true);
stageEl.addEventListener('touchstart', e => {
  if (app.drag && e.target !== canvas) {
    e.stopImmediatePropagation();
    e.preventDefault();
  }
}, { capture: true, passive: false });
stageEl.addEventListener('pointerdown', e => {
  const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  const others = isTouch ? activeTouches.size : 0;
  if (e.target !== canvas && !app.drag) {
    if (others > 0) return;
    const onCanvas = document.elementFromPoint(e.clientX, e.clientY) === canvas;
    if (!onCanvas) {
      if (e.target.closest('button, input') || !pickGizmo(e)) return;
    } else if (!pickGizmo(e) && pickStem(e) == null) {
      return;
    }
    suppressClick = true;
    e.stopImmediatePropagation();
    e.preventDefault();
  }
  if (isTouch) activeTouches.add(e.pointerId);
  if (app.drag) { if (isTouch) { e.stopImmediatePropagation(); } return; } // 拖动中：其它手指既不拾取、也不交给相机
  if (others > 0) return; // 已经在用手指转 / 缩放视角：交给 OrbitControls（双指缩放），不开始拖花枝
  downPos = { x: e.clientX, y: e.clientY, touch: isTouch };
  const gz = pickGizmo(e);
  if (gz) {
    view.tween = null;
    const s = selected();
    const drag = app.drag = { kind: gz, id: s.id, before: snapshot(), moved: false, pid: e.pointerId, L: gizmoInfo.L };
    if (gz === 'height') {
      // 在过手柄、面向相机的竖直平面上取竖直位移；俯视时退化为屏幕像素位移
      const hp = gizmoInfo.hp.clone();
      const n = camera.position.clone().sub(hp).setY(0);
      drag.startTip = tipOf(s); drag.py = e.clientY;
      drag.pxScale = (2 * camera.position.distanceTo(hp) * Math.tan(camera.fov * D2R / 2)) / canvas.clientHeight;
      if (n.length() > 0.35 * camera.position.distanceTo(hp)) {
        drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), hp);
        setNdc(e);
        const h0 = raycaster.ray.intersectPlane(drag.plane, new THREE.Vector3());
        if (h0) drag.y0 = h0.y; else drag.plane = null;
      }
    }
    if (gz === 'bend') {
      // 在弯曲平面（含茎轴与倾斜方向）上取点；侧视角过斜时改用面向相机的平面
      const o = objects.get(s.id), mid = gizmoInfo.mid.clone();
      o.root.updateMatrixWorld(true);
      const nrm = new THREE.Vector3(1, 0, 0).applyQuaternion(o.root.getWorldQuaternion(_q));
      const viewDir = mid.clone().sub(camera.position).normalize();
      drag.plane = Math.abs(nrm.dot(viewDir)) > 0.3 ? new THREE.Plane().setFromNormalAndCoplanarPoint(nrm, mid) : new THREE.Plane().setFromNormalAndCoplanarPoint(viewDir.negate(), mid);
      setNdc(e);
      const h0 = raycaster.ray.intersectPlane(drag.plane, new THREE.Vector3()) || mid;
      drag.lz0 = o.root.worldToLocal(h0.clone()).z;
      drag.z0 = o.spine ? o.spine.sample(s.length * BEND_K).cz : 0;
    }
    controls.enabled = false;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 合成事件可能没有活动指针 */ }
    return;
  }
  drag0(e, isTouch);
}, { capture: true });
function drag0(e, isTouch) {
  const id = pickStem(e);
  if (id == null) return;
  view.tween = null;
  select(id, { fromCanvas: true });
  const s = selected(), o = objects.get(id);
  const dist = camera.position.distanceTo(_P.set(s.x, app.vessel.height, s.z));
  const scale = (2 * dist * Math.tan(camera.fov * D2R / 2)) / canvas.clientHeight;
  app.drag = { kind: 'move', id, x0: s.ins ? +s.ins.x : s.x, z0: s.ins ? +s.ins.z : s.z, px: e.clientX, py: e.clientY, scale: scale * 1.2, basis: dragBasis(), before: snapshot(), moved: false, pid: e.pointerId, o, slop: isTouch ? TOUCH_SLOP : MOUSE_SLOP };
  controls.enabled = false;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
}
stageEl.addEventListener('pointermove', e => {
  const drag = app.drag;
  if (!drag || e.pointerId !== drag.pid) return;
  if (drag.kind !== 'move') return gizmoDrag(e);
  if (!drag.moved && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < (drag.slop || MOUSE_SLOP)) return;
  const dx = (e.clientX - drag.px) * drag.scale, dy = -(e.clientY - drag.py) * drag.scale * drag.basis.k;
  const s = stemById(drag.id);
  const nx = +(drag.x0 + drag.basis.right.x * dx + drag.basis.away.x * dy).toFixed(2);
  const nz = +(drag.z0 + drag.basis.right.z * dx + drag.basis.away.z * dy).toFixed(2);
  // v3.1：定了插点的花枝，拖动改的是插点（求解器再按机制吸附 / 限制）
  if (s.ins) { s.ins.x = nx; s.ins.z = nz; } else { s.x = nx; s.z = nz; }
  solveAll();
  drag.moved = true;
  afterChange();
});
function endDrag(e) {
  const drag = app.drag;
  if (drag && e.pointerId !== drag.pid) return; // 拖动中松开的是别的手指：继续拖
  if (suppressClick) setTimeout(() => { suppressClick = false; }, 0);
  if (drag) {
    if (drag.moved) { pushUndo(drag.before); updatePanel(); }
    app.drag = null; controls.enabled = true; downPos = null;
    invalidate(2);
    return;
  }
  if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < (downPos.touch ? 10 : 5) && pickStem(e) == null) select(null);
  downPos = null;
}
stageEl.addEventListener('pointerup', endDrag);
stageEl.addEventListener('pointercancel', e => {
  const drag = app.drag;
  if (drag && e.pointerId !== drag.pid) return;
  if (suppressClick) setTimeout(() => { suppressClick = false; }, 0);
  // 系统打断手势（来电、切后台等）：已经挪动过的保留并记入撤销
  if (drag?.moved) { pushUndo(drag.before); updatePanel(); }
  app.drag = null; controls.enabled = true; downPos = null; invalidate(2);
});
/** v3.4 测试钩子：当前按在画布上的触点数 */
export const touchCount = () => activeTouches.size;

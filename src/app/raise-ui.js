// 高度够不到时的处理：「保持角度」（默认，只改枝长；够不到时给扶起预览 + 一键确认）/「自动扶起」
import * as THREE from 'three';
import { $, $$ } from './util.js';
import { app, objects, stemById } from './store.js';
import { scene, invalidate } from './renderer.js';
import { tipOf, planRaise, setStemHeight } from './solver.js';
import { dirOf } from '../templates.js';
import { record } from './history.js';
import { sync } from './sync.js';
import { toast, hideToast } from './toast.js';

const KEY = 'fl.heightMode';
export function heightMode() { try { return localStorage.getItem(KEY) === 'auto' ? 'auto' : 'keep'; } catch { return 'keep'; } }
function paintMode() { $$('#h-mode button').forEach(b => { const on = b.dataset.mode === heightMode(); b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }); }
$$('#h-mode button').forEach(b => b.addEventListener('click', () => { try { localStorage.setItem(KEY, b.dataset.mode); } catch { /* ignore */ } paintMode(); }));
paintMode();

/* 扶起预览：从入口沿新倾斜方向的虚线 + 端点（半透明） */
const ghost = new THREE.Group(); ghost.visible = false; scene.add(ghost);
const gMat = new THREE.LineDashedMaterial({ color: 0x2f7d6b, dashSize: 1.4, gapSize: 0.9, transparent: true, opacity: 0.9, depthTest: false });
const gLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), gMat);
const gDot = new THREE.Mesh(new THREE.SphereGeometry(1.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0x2f7d6b, transparent: true, opacity: 0.55, depthTest: false }));
gLine.renderOrder = gDot.renderOrder = 20; ghost.add(gLine, gDot);
let ghostTimer = 0;
export function hideRaiseGhost() { clearTimeout(ghostTimer); if (ghost.visible) { ghost.visible = false; invalidate(); } }
function showGhost(s, plan) {
  const o = objects.get(s.id), pose = o?.pose || s;
  const P = new THREE.Vector3(pose.x, app.vessel.height, pose.z);
  const L = Math.max(plan.height - app.vessel.height, 6);
  const end = P.clone().addScaledVector(new THREE.Vector3(...dirOf(plan.tilt, pose.rot ?? s.rot)), L);
  gLine.geometry.setFromPoints([P, end]); gLine.computeLineDistances();
  gDot.position.copy(end); ghost.visible = true; invalidate(2);
  clearTimeout(ghostTimer); ghostTimer = setTimeout(hideRaiseGhost, 8000);
}
/** 把 s 按 plan 扶起（一次撤销；调用方可传 recorded=true 表示外层已记录） */
export function applyRaise(s, plan, target, { recorded = false } = {}) {
  if (!recorded) record();
  s.tilt = plan.tilt; setStemHeight(s, target);
  sync(); hideRaiseGhost();
}
/**
 * 高度操作结束后调用：目标比当前高、只改枝长够不到时——
 * 保持角度：显示扶起预览 + 「扶起到 X cm」按钮（不自动改角度）；自动扶起：直接扶起（同一步撤销）。
 * 返回 true 表示已给出提示（调用方不必再提示）。
 */
export function afterHeightChange(id, target, { recorded = true, tol = 0.6 } = {}) {
  const s = stemById(id); if (!s) return false;
  hideRaiseGhost();
  const cur = tipOf(s);
  if (!(target > cur + tol) || !(s.tilt > 0)) return false;
  const plan = planRaise(s, target);
  if (!plan.changed) return false; // 竖直也没有更高：交给原来的「已到最长」提示
  const cm = Math.round(plan.height);
  if (heightMode() === 'auto') {
    applyRaise(s, plan, target, { recorded });
    toast(plan.reached ? `已自动扶起到倾斜 ${plan.tilt}°（朝向不变）` : `已扶起到竖直，最高约 ${cm} cm`);
    return true;
  }
  showGhost(s, plan);
  toast(plan.reached ? `保持角度只能到 ${Math.round(cur)} cm` : `保持角度只能到 ${Math.round(cur)} cm，竖直最高约 ${cm} cm`, {
    ms: 8000, action: { text: `扶起到 ${cm} cm`, onClick: () => { const s2 = stemById(id); if (s2) applyRaise(s2, plan, target); } },
  });
  return true;
}
export { hideToast };

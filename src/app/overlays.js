// 3D 辅助层：参考带、模板参考线、角色标、重叠警示、重心标记、选中框与旋转/高度/弯度手柄，以及 HUD 数值
import * as THREE from 'three';
import { PLANTS } from '../plants.js';
import { TEMPLATES, ROLES, ROLE_COLORS, dirOf } from '../templates.js';
import { $, $$, D2R, clamp, isMobile, toast } from './util.js';
import { app, objects, hooks, analysis, selected } from './store.js';
import { scene, camera, labelSprite, clearAndDispose, setSegment, segmentLine, hitMat, exportHidden, beforeRender, invalidate } from './renderer.js';
import { ratioBase, tipOf, stemBox, computeOverlapData, computeStabilityData } from './solver.js';
import { physEstimated } from '../physics.js';
// 手柄 / 标签的屏幕尺寸：按「距离 × tan(半视角)」归一到工作室机位（视角 32°），微缩展台的长焦机位下不会变得很大
const TAN16 = Math.tan(16 * D2R);
const knobScale = p => clamp(camera.position.distanceTo(p) * Math.tan(camera.fov * D2R / 2) / TAN16 / 150, 0.6, 2.2);

export const hex = c => '#' + c.toString(16).padStart(6, '0');

/* ---------------- 参考带 1.5–2× ---------------- */
export const band = new THREE.Group();
scene.add(band);
export function buildBand() {
  clearAndDispose(band); // v3.0-C′：释放旧几何 / 材质 / 文字贴图
  const H = ratioBase(), y0 = H * 1.5, y1 = H * 2, R = 26;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, y1 - y0, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0x7d9a62, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
  m.position.y = (y0 + y1) / 2; band.add(m);
  for (const [y, txt] of [[y0, `1.5× ${Math.round(y0)} cm`], [y1, `2× ${Math.round(y1)} cm`]]) {
    band.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos(i / 96 * 6.283) * R, y, Math.sin(i / 96 * 6.283) * R))), new THREE.LineBasicMaterial({ color: 0x5f7c47, transparent: true, opacity: 0.6 })));
    const s = labelSprite(txt); s.position.set(R + 8, y, 0); band.add(s);
  }
  band.visible = $('#t-guide').checked;
  invalidate();
}

/* ---------------- 练习模板参考线 ---------------- */
export const tplGroup = new THREE.Group(); scene.add(tplGroup);
export function buildTemplateGuide() {
  clearAndDispose(tplGroup);
  invalidate();
  const tpl = TEMPLATES[app.practice.tpl], v = app.vessel;
  if (!tpl || !v) return;
  const S = v.size, O = new THREE.Vector3(0, v.height, 0);
  tpl.stems.forEach((t, i) => {
    const d = new THREE.Vector3(...dirOf(t.tilt, t.rot)), L = t.len * S;
    const col = ROLE_COLORS[i];
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, L, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false }));
    tube.position.copy(O).addScaledVector(d, L / 2);
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([O, O.clone().addScaledVector(d, L)]), new THREE.LineDashedMaterial({ color: col, dashSize: 1.6, gapSize: 1, transparent: true, opacity: 0.9 }));
    line.computeLineDistances();
    const end = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false }));
    end.position.copy(O).addScaledVector(d, L);
    const lab = labelSprite(`${ROLES[i]} ${Math.round(L)}cm · ${t.tilt}°`, hex(col), 3.2);
    lab.position.copy(end.position).add(new THREE.Vector3(0, 3.2, 0));
    tplGroup.add(tube, line, end, lab);
  });
  // v3.0-D：辅助枝（不计分）——细虚线 + 小圆点
  for (const t of tpl.extras || []) {
    const d = new THREE.Vector3(...dirOf(t.tilt, t.rot)), L = t.len * S, end = O.clone().addScaledVector(d, L);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([O, end]), new THREE.LineDashedMaterial({ color: 0x7a6f60, dashSize: 0.9, gapSize: 0.9, transparent: true, opacity: 0.45, depthWrite: false }));
    line.computeLineDistances();
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0x7a6f60, transparent: true, opacity: 0.35, depthWrite: false }));
    dot.position.copy(end);
    tplGroup.add(line, dot);
  }
  // 轮廓剪影（正面平面）
  let shape = null;
  if (Array.isArray(tpl.silhouette)) {
    shape = new THREE.Shape(tpl.silhouette.map(([x, y]) => new THREE.Vector2(x * S, O.y + y * S)));
  } else if (tpl.silhouette === 'crescent') {
    const m = dirOf(tpl.stems[0].tilt, tpl.stems[0].rot).map(x => x * tpl.stems[0].len * 1.08);
    const f = dirOf(tpl.stems[1].tilt, tpl.stems[1].rot).map(x => x * tpl.stems[1].len * 1.08);
    shape = new THREE.Shape();
    shape.moveTo(m[0] * S, O.y + m[1] * S);
    shape.quadraticCurveTo(-0.55 * S, O.y - 0.45 * S, f[0] * S, O.y + f[1] * S);
    shape.quadraticCurveTo(-0.05 * S, O.y + 0.2 * S, m[0] * S, O.y + m[1] * S);
  }
  if (shape) {
    const sm = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshBasicMaterial({ color: 0x8a6a3a, transparent: true, opacity: tpl.photo ? 0.12 : 0.07, depthWrite: false, side: THREE.DoubleSide }));
    sm.position.z = -0.5;
    const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(shape.getPoints(32).map(p => new THREE.Vector3(p.x, p.y, -0.5))), new THREE.LineDashedMaterial({ color: 0x8a6a3a, dashSize: 2, gapSize: 1.2, transparent: true, opacity: 0.6 }));
    outline.computeLineDistances();
    tplGroup.add(sm, outline);
  }
}

/* ---------------- 角色标（主/副/客）：三个精灵常驻复用 ---------------- */
export const roleBadges = new THREE.Group(); scene.add(roleBadges);
const badgeSprites = [];
/** placements: [{ role, pos:Vector3 }]；v3.0-C′ 不再每次评分都新建 CanvasTexture */
export function showRoleBadges(placements) {
  for (const b of badgeSprites) b.visible = false;
  for (const { role, pos } of placements) {
    let b = badgeSprites[role];
    if (!b) { b = badgeSprites[role] = labelSprite(ROLES[role][0], hex(ROLE_COLORS[role]), 2.6); roleBadges.add(b); }
    b.position.copy(pos); b.visible = true;
  }
}

/* ---------------- 重叠警示：共享材质 + 精灵对象池 ---------------- */
export const warnGroup = new THREE.Group(); scene.add(warnGroup);
const warnTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.strokeStyle = 'rgba(200,60,40,.95)'; g.lineWidth = 7; g.setLineDash([14, 9]);
  g.beginPath(); g.arc(64, 64, 56, 0, 6.283); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const warnMat = new THREE.SpriteMaterial({ map: warnTex, depthTest: false, transparent: true, opacity: 0.85 });
const warnPool = [];
/** 干净出图（对比图 / 截图）：隐藏重叠红圈、角色标、模板参考线、选框与手柄，并给 body 加 clean-render 类（CSS 隐藏面板 / HUD / toast） */
export let cleanRender = false;
export function setCleanRender(on = true) {
  cleanRender = !!on;
  for (const o of [warnGroup, roleBadges, tplGroup]) o.visible = !cleanRender;
  if (cleanRender) { gizmo.visible = false; selBox.visible = false; }
  document.body?.classList.toggle('clean-render', cleanRender);
  return cleanRender;
}
export function computeOverlaps() {
  const { overlaps, G, rings } = computeOverlapData();
  analysis.overlaps = overlaps;
  const ids = new Set();
  for (const [a, b] of overlaps) { ids.add(a); ids.add(b); }
  let n = 0;
  for (const g of G) if (ids.has(g.s.id)) {
    let sp = warnPool[n];
    if (!sp) { sp = warnPool[n] = new THREE.Sprite(warnMat); sp.renderOrder = 25; warnGroup.add(sp); }
    const ring = rings.get(g.s.id) || { p: g.head, r: g.headR };
    const k = Math.max(3, ring.r * 1.3);
    sp.scale.set(k, k, 1); sp.position.copy(ring.p); sp.visible = true;
    n++;
  }
  for (let i = n; i < warnPool.length; i++) warnPool[i].visible = false;
  warnGroup.visible = !cleanRender;
  $('#hud-warn').classList.toggle('hidden', !overlaps.length);
  $('#h-warn').textContent = `${overlaps.length} 处重叠`;
}

/* ---------------- 稳定性：重心标记 + 面板 ---------------- */
const comG = new THREE.Group(); comG.visible = false; scene.add(comG);
const comMat = new THREE.MeshBasicMaterial({ color: 0x4f6b3b, depthTest: false, transparent: true, opacity: 0.9 });
export const comBall = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 12), comMat); comBall.renderOrder = 35;
const comLineMat = new THREE.LineDashedMaterial({ color: 0x4f6b3b, dashSize: 1, gapSize: 0.6, depthTest: false, transparent: true });
const comLine = segmentLine(comLineMat); comLine.renderOrder = 34;
const comFoot = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24), comMat); comFoot.rotation.x = -Math.PI / 2; comFoot.renderOrder = 35;
const baseRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos(i / 96 * 6.283), 0, Math.sin(i / 96 * 6.283)))), comLineMat); baseRing.renderOrder = 34;
baseRing.computeLineDistances(); // 单位圆，只算一次（缩放不影响局部 lineDistance）
comG.add(comBall, comLine, comFoot, baseRing);
let wasTipping = false;
const _c0 = new THREE.Vector3(), _c1 = new THREE.Vector3();
export function computeStability() {
  const v = app.vessel; if (!v) return;
  const stems = app.state.stems, n = stems.length;
  const stab = analysis.stab = computeStabilityData(), support = stab.support;
  // UI
  const m = stab.margin, tips = n > 0 && stab.tips;
  const invalid = n > 0 && stab.valid === false;
  const cls = !n || invalid ? '' : tips ? 'bad' : m < 0.25 ? 'warn' : 'good';
  const label = !n ? '–' : invalid ? '无法计算' : tips ? '会倒' : m < 0.25 ? `临界 ${Math.round(m * 100)}%` : m < 0.55 ? `尚可 ${Math.round(m * 100)}%` : `稳 ${Math.round(m * 100)}%`;
  $('#v-stab').textContent = label; $('#v-stab').className = 'hc-val ' + cls;
  $('#h-stab').textContent = !n ? '–' : invalid ? '–' : tips ? '会倒' : `${Math.round(m * 100)}%`; $('#h-stab').className = cls;
  $('#hud-stab').classList.toggle('alarm', tips);
  // P0-4：作品里有物理参数为估计值（est）或缺参数的花材时，「稳定」旁标「估计」
  const estEl = $('#h-stab-est');
  estEl.classList.toggle('hidden', !stems.some(s => physEstimated(s.type)));
  estEl.title = '含估计 / 待确认的物理参数';
  const fill = $('#stab-fill'); fill.style.width = `${clamp(m, 0, 1) * 100}%`; fill.className = cls;
  const msg = $('#stab-msg');
  msg.textContent = !n ? '加入花枝后显示整体重心' : invalid ? '重心无法计算（质量或底座数据异常）' : tips
    ? `重心偏出，会倒 —— 重心离中心 ${stab.off.toFixed(1)} cm，超出${support.label}（半径 ${support.r.toFixed(1)} cm）。减小倾斜 / 缩短长枝 / 在另一侧加枝平衡${v.kenzan ? '' : ' / 加水增加配重'}。`
    : `重心离中心 ${stab.off.toFixed(1)} cm，${support.label}半径 ${support.r.toFixed(1)} cm · 总重约 ${Math.round(stab.mass)} g`;
  msg.className = tips ? 'bad' : '';
  $('#stab-card').classList.toggle('alarm', tips);
  const wy = v.waterY ?? v.bottomY;
  $('#v-water').textContent = v.foam ? `花泥含水 ${Math.round(app.state.water * 100)}%` : `${Math.round(app.state.water * 100)}% · ${wy.toFixed(0)} cm`;
  $('#s-water').value = Math.round(app.state.water * 100);
  $('#water-note').textContent = v.kenzan ? '水盘：水位只影响观感，倾倒看剑山底座' : v.glass ? '玻璃瓶：可以直接看到水位线和瓶内花茎' : v.foam ? '藤篮：花泥吸水，水量计入配重' : `水 ${Math.round(support.water)} g 计入配重`;
  // 3D 标记
  const col = tips ? 0xc0392b : 0x4f6b3b;
  comMat.color.setHex(col); comLineMat.color.setHex(col);
  const [cx, cy, cz] = stab.com, gy = v.kenzan ? v.kenzan.y : 0.25;
  comBall.position.set(cx, cy, cz);
  setSegment(comLine, _c0.set(cx, cy, cz), _c1.set(cx, gy, cz));
  comFoot.position.set(cx, gy + 0.02, cz);
  baseRing.position.set(0, gy, 0); baseRing.scale.set(support.r, 1, support.r);
  comG.visible = n > 0 && !invalid && (tips || $('#t-com').checked);
  if (tips && !wasTipping && n) toast('重心偏出，会倒', 2000);
  wasTipping = tips && n > 0;
  invalidate();
}

/* ---------------- HUD：最高花枝 / 比例 ---------------- */
export function measure() {
  let best = null;
  for (const s of app.state.stems) {
    const h = tipOf(s);
    if (!best || h > best.h) best = { h, s };
  }
  const tall = $('#h-tall'), ratio = $('#h-ratio');
  if (!best) { tall.textContent = '–'; ratio.textContent = '–'; ratio.className = ''; return; }
  const H = ratioBase();
  const r = best.h / H;
  tall.innerHTML = `${best.h.toFixed(0)} cm<small class="nm"> · ${PLANTS[best.s.type].name}</small>`;
  ratio.textContent = `${r.toFixed(2)}×`;
  ratio.className = r >= 1.5 && r <= 2.0 ? 'good' : 'warn';
}

/* ---------------- 器皿切换后的辅助层 / 标签 ---------------- */
export function onVesselChanged(keyName) {
  buildBand();
  buildTemplateGuide();
  const v = app.vessel;
  $('#h-vessel').textContent = `${v.visualH || v.height} cm`;
  $('#h-ratio-label').textContent = ratioBase() === v.size ? '比例(÷高+宽)' : '比例';
  $('#t-guide-label').textContent = ratioBase() === v.size ? '1.5–2×(高+宽) 参考带' : '1.5–2× 参考带';
  $$('#vessel-seg button').forEach(b => b.classList.toggle('active', b.dataset.vessel === keyName));
}
hooks.onVesselChanged = onVesselChanged;

/* ---------------- 选中提示 + 旋转手柄 ---------------- */
export const selBox = new THREE.Box3Helper(new THREE.Box3(), 0xb0703c);
selBox.material.transparent = true; selBox.material.opacity = 0.9; selBox.material.depthTest = false; selBox.renderOrder = 10; selBox.material.color.set(0xd2691e); selBox.visible = false;
scene.add(selBox);
export const gizmo = new THREE.Group(); gizmo.visible = false; scene.add(gizmo);
const gzMat = c => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.9 });
export const tipKnob = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), gzMat(0xd0702c)); tipKnob.renderOrder = 41;
const tipHit = new THREE.Mesh(new THREE.SphereGeometry(isMobile ? 3.4 : 2.4, 10, 8), hitMat); tipHit.userData.gz = 'tip';
tipKnob.add(tipHit);
const tipLine = segmentLine(new THREE.LineDashedMaterial({ color: 0xd0702c, dashSize: 1, gapSize: 0.6, depthTest: false, transparent: true }));
tipLine.renderOrder = 40;
const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 96), gzMat(0x3b6fa8)); ring.rotation.x = Math.PI / 2; ring.renderOrder = 40;
const ringHit = new THREE.Mesh(new THREE.TorusGeometry(1, isMobile ? 0.3 : 0.2, 6, 48), hitMat); ringHit.userData.gz = 'ring';
ring.add(ringHit);
export const ringKnob = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), gzMat(0x3b6fa8)); ringKnob.renderOrder = 41;
const ringKnobHit = new THREE.Mesh(new THREE.SphereGeometry(isMobile ? 2.6 : 1.8, 8, 6), hitMat); ringKnobHit.userData.gz = 'ring';
ringKnob.add(ringKnobHit);
// 高度手柄：花头上方的紫色上下双箭头（与橙色倾斜球、蓝色朝向环区分），竖直拖动改变高度
const HCOL = 0x6a4c9c;
export const hKnob = new THREE.Group(); hKnob.renderOrder = 42;
{
  const m = gzMat(HCOL);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), m);
  const up = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.5, 18), m); up.position.y = 1.55;
  const dn = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.5, 18), m); dn.position.y = -1.55; dn.rotation.x = Math.PI;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 8), m);
  for (const x of [ball, up, dn, bar]) { x.renderOrder = 42; hKnob.add(x); }
}
const hHit = new THREE.Mesh(new THREE.SphereGeometry(isMobile ? 3.6 : 2.7, 10, 8), hitMat); hHit.userData.gz = 'height';
hKnob.add(hHit);
const hLine = segmentLine(new THREE.LineDashedMaterial({ color: HCOL, dashSize: 0.6, gapSize: 0.4, depthTest: false, transparent: true }));
hLine.renderOrder = 40;
let hLabel = null, hLabelText = '';
function setHeightLabel(text) {
  if (text === hLabelText) return;
  if (hLabel) { gizmo.remove(hLabel); hLabel.material.map.dispose(); hLabel.material.dispose(); }
  hLabel = labelSprite(text, '#6a4c9c', 2.6); hLabelText = text; gizmo.add(hLabel);
}
// 弯度手柄：茎中段的青绿色控制点，拖动让茎弯曲（与倾斜/朝向/高度手柄区分）
const BCOL = 0x23877a;
export const bKnob = new THREE.Group();
{
  const m = gzMat(BCOL);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 12), m);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.13, 8, 40), m);
  for (const x of [ball, halo]) { x.renderOrder = 42; bKnob.add(x); }
  bKnob.userData.halo = halo;
}
const bHit = new THREE.Mesh(new THREE.SphereGeometry(isMobile ? 3.4 : 2.4, 10, 8), hitMat); bHit.userData.gz = 'bend';
bKnob.add(bHit);
const bLine = segmentLine(new THREE.LineDashedMaterial({ color: BCOL, dashSize: 0.5, gapSize: 0.4, depthTest: false, transparent: true }));
bLine.renderOrder = 40;
let bLabel = null, bLabelText = '';
function setBendLabel(text) {
  if (text === bLabelText) return;
  if (bLabel) { gizmo.remove(bLabel); bLabel.material.map.dispose(); bLabel.material.dispose(); }
  bLabel = labelSprite(text, '#23877a', 2.3); bLabelText = text; gizmo.add(bLabel);
}
gizmo.add(tipLine, tipKnob, ring, ringKnob, hLine, hKnob, bLine, bKnob);
export const gizmoHits = [hHit, bHit, tipHit, ringHit, ringKnobHit];
export const BEND_K = 0.42; // 弯度控制点在茎上的位置（露出部分的 42%，与橙色倾斜球错开）
exportHidden.push(selBox, gizmo, warnGroup, roleBadges, comG);

/** 茎中段（弯曲后）的世界坐标 */
export function midWorld(s, o, k = 0.5, target = new THREE.Vector3()) {
  const sp = o.spine; if (!sp) return target.set(0, s.length * k, 0).applyMatrix4(o.root.matrixWorld);
  const q = sp.sample(s.length * k);
  return target.set(0, q.cy, q.cz).applyMatrix4(o.root.matrixWorld);
}

// 复用的临时向量（每帧调用，避免 GC）
const _P = new THREE.Vector3(), _d = new THREE.Vector3(), _tip = new THREE.Vector3(), _head = new THREE.Vector3(), _hp = new THREE.Vector3(), _hb = new THREE.Vector3();
const _mid = new THREE.Vector3(), _end = new THREE.Vector3(), _chord = new THREE.Vector3(), _side = new THREE.Vector3(), _up = new THREE.Vector3();
export const gizmoInfo = { P: new THREE.Vector3(), L: 0, rr: 0, hp: new THREE.Vector3(), mid: new THREE.Vector3() };
export function updateGizmo() {
  if (app.appreciating) { gizmo.visible = false; selBox.visible = false; return; }
  const s = selected();
  const on = !!s && $('#t-gizmo').checked;
  gizmo.visible = on;
  if (!s) { selBox.visible = false; return; }
  const o = objects.get(s.id), v = app.vessel;
  if (!o?.plant) { selBox.visible = false; gizmo.visible = false; return; }
  selBox.box.copy(stemBox(o)); selBox.visible = !cleanRender;
  if (!on) return;
  const pose = o.pose || s;
  const P = _P.set(pose.x, v.height, pose.z);
  const d = _d.fromArray(dirOf(pose.tilt, pose.rot));
  const L = clamp(s.length * 0.8, 11, 34);
  const tip = _tip.copy(P).addScaledVector(d, L);
  tipKnob.position.copy(tip);
  const k = knobScale(tip);
  tipKnob.scale.setScalar(k);
  setSegment(tipLine, P, tip);
  const rr = Math.max(v.openR + 3, 6);
  ring.position.copy(P).y += 0.15; ring.scale.setScalar(rr);
  ringKnob.position.set(P.x + Math.sin(pose.rot * D2R) * rr, P.y + 0.15, P.z + Math.cos(pose.rot * D2R) * rr);
  ringKnob.scale.setScalar(k);
  // 高度手柄放在花头正上方（最高花尖之上）
  const head = _head.copy(o.headLocal || o.plant.userData.head).applyMatrix4(o.root.matrixWorld);
  const top = tipOf(s);
  const kh = knobScale(head);
  const hp = _hp.set(head.x, top + 2.6 * kh, head.z);
  hKnob.position.copy(hp); hKnob.scale.setScalar(kh);
  setSegment(hLine, _hb.set(head.x, Math.min(head.y, top), head.z), hp);
  setHeightLabel(`↕ 高 ${Math.round(top)} cm`);
  hLabel.position.copy(hp); hLabel.position.y += 3.4 * kh;
  hLabel.scale.multiplyScalar(kh / (hLabel.userData.k || 1)); hLabel.userData.k = kh;
  // 弯度手柄：茎中段
  o.root.updateMatrixWorld(true);
  const mid = midWorld(s, o, BEND_K, _mid), chord = _chord.copy(P).lerp(midWorld(s, o, 1, _end), BEND_K);
  const kb = knobScale(mid);
  bKnob.position.copy(mid); bKnob.scale.setScalar(kb);
  bKnob.userData.halo.quaternion.copy(camera.quaternion);
  setSegment(bLine, chord, mid);
  setBendLabel(`⌒ 弯 ${s.bend || 0}°`);
  const side = _side.set(1, 0, 0).applyQuaternion(camera.quaternion);
  bLabel.position.copy(mid).addScaledVector(side, 4.2 * kb).add(_up.set(0, 1.2 * kb, 0));
  bLabel.scale.multiplyScalar(kb / (bLabel.userData.k || 1)); bLabel.userData.k = kb;
  gizmoInfo.P.copy(P); gizmoInfo.L = L; gizmoInfo.rr = rr; gizmoInfo.hp.copy(hp); gizmoInfo.mid.copy(mid);
}
beforeRender.push(updateGizmo);

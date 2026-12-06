// 练习模式：模板选择、实时评分面板与角色标、示范三枝、随机花材挑战
import * as THREE from 'three';
import { PLANTS } from '../plants.js';
import { TEMPLATES, ROLES, ROLE_COLORS, dirOf, scoreArrangement } from '../templates.js';
import { VESSELS } from '../vessels.js';
import { GLAZES } from '../porcelain.js';
import { resolvePlant, resolveVessel, subNote } from '../substitutes.js';
import { $, isMobile, toast, rand } from './util.js';
import { sceneForTemplate } from './scene-prefs.js';
import { setScene, currentScene } from './stage-host.js';
import { app, objects, analysis, stemById } from './store.js';
import { stemGeomWorld } from './solver.js';
import { hex, buildTemplateGuide, showRoleBadges } from './overlays.js';
import { record } from './history.js';
import { sync } from './sync.js';
import { updatePanel, addStem, renderCats, renderCards, setPanelTab, switchVessel } from './panel.js';

export function updateScore() {
  const tpl = TEMPLATES[app.practice.tpl];
  $('#hud-score').classList.toggle('hidden', !tpl);
  $('#score-box').classList.toggle('hidden', !tpl);
  if (!tpl) { analysis.lastScore = null; showRoleBadges([]); return; }
  const S = app.vessel.size;
  const stems = app.state.stems.map(s => { const p = objects.get(s.id)?.pose || s; return { id: s.id, name: PLANTS[s.type].name, dir: dirOf(p.casc ? p.chordTilt : p.tilt, p.rot), len: s.length, role: s.role }; });
  const sc = scoreArrangement(tpl, S, stems);
  analysis.lastScore = sc;
  const cls = v => v >= 85 ? 'good' : v >= 60 ? 'warn' : 'bad';
  const rows = sc.result.map(r => {
    const dot = `<span class="dot" style="background:${hex(ROLE_COLORS[r.role])}"></span>`;
    if (!r.stem) return `<tr><td>${dot}${ROLES[r.role]}</td><td colspan="2" class="bad">缺少（目标 ${Math.round(r.target.L)}cm · ${r.target.tilt}°）</td><td class="bad">0</td></tr>`;
    const ld = Math.round(r.lenDev * 100);
    return `<tr><td>${dot}${ROLES[r.role]}<br><small>${r.stem.name}</small></td><td>角度偏差<br><b class="${r.ang < 10 ? 'good' : r.ang < 25 ? 'warn' : 'bad'}">${r.ang.toFixed(0)}°</b></td><td>长度 ${Math.round(r.stem.len)}/${Math.round(r.target.L)}cm<br><b class="${Math.abs(ld) < 10 ? 'good' : Math.abs(ld) < 25 ? 'warn' : 'bad'}">${ld > 0 ? '+' : ''}${ld}%</b></td><td class="${cls(r.score)}"><b>${r.score}</b></td></tr>`;
  }).join('');
  const ratio = sc.ratio && sc.result.length > 1 ? `主:副:客 = ${sc.ratio.join(' : ')}（目标 ${sc.tratio.join(' : ')}）` : '';
  $('#score-box').innerHTML = `<div class="total"><b class="${cls(sc.total)}">${sc.total}</b><span>分 · ${sc.grade}</span></div>
    <table>${rows}</table><p class="tip">${ratio}${sc.mainToS ? `<br>主枝 / 器皿尺寸(高+口径 ${Math.round(S)}cm) = ${sc.mainToS}（目标 ${tpl.stems[0].len}）` : ''}</p>`;
  $('#h-score').textContent = `${sc.total}`;
  $('#h-score').className = cls(sc.total) === 'good' ? 'good' : 'warn';
  const badges = [];
  for (const r of sc.result) if (r.stem) {
    const g = stemGeomWorld(stemById(r.stem.id));
    badges.push({ role: r.role, pos: g.head.add(new THREE.Vector3(0, g.headR + 1.5, 0)) });
  }
  showRoleBadges(badges);
}
function paintDemoButton() {
  const btn = $('#btn-fill-guide');
  if (!btn) return;
  const ready = !!TEMPLATES[app.practice.tpl];
  btn.disabled = !ready;
  btn.textContent = ready ? '示范三枝' : '需先选模板';
  btn.title = ready ? '按模板摆出三枝参考' : '需先选模板';
}
export function setTemplate(k) {
  app.practice.tpl = k || '';
  $('#tpl-select').value = app.practice.tpl;
  $('#tpl-desc').textContent = k ? templateDesc(TEMPLATES[k]) : '选择一个模板，画面中会出现主枝/副枝/客枝的目标方向与长度，并实时评分。';
  buildTemplateGuide();
  updatePanel();
  updateScore();
  paintDemoButton();
  const nextScene = sceneForTemplate(k ? TEMPLATES[k] : null);
  if (nextScene && currentScene() !== nextScene) setScene(nextScene);
}
for (const [k, t] of Object.entries(TEMPLATES)) {
  const o = document.createElement('option'); o.value = k; o.textContent = t.name; $('#tpl-select').appendChild(o);
}
$('#tpl-select').onchange = e => setTemplate(e.target.value);

/** 模板说明；照片模板附建议器皿、仍用替身的器皿 / 花材（「暂用…代替」）与估计声明 */
export function templateDesc(t) {
  if (!t.photo) return t.vessel ? `${t.desc} 建议器皿：${VESSELS[resolveVessel(t.vessel, VESSELS)]?.name || '任意'}（只是建议，不限制枝数；「示范」会换到该器皿）。` : t.desc;
  const keys = [t.vessel, ...t.stems.map(s => s.mat), ...(t.extras || []).map(s => s.mat), ...(t.fill || [])];
  const vk = resolveVessel(t.vessel, VESSELS);
  const note = subNote(keys, PLANTS, VESSELS);
  // 作品模板的花材替身（placeholder）：「荷花苞暂用「干莲蓬」代替」
  const ph = [...new Map([...t.stems, ...(t.extras || [])].filter(s => s.placeholder)
    .map(s => [s.intended, `${s.intendedName}暂用「${PLANTS[s.mat]?.name || s.mat}」代替`])).values()].join('；');
  const glaze = t.glaze && VESSELS[vk]?.glazes?.includes(t.glaze) ? `（${GLAZES[t.glaze]?.name}）` : '';
  return `${t.desc} 建议器皿：${VESSELS[vk]?.name || '任意'}${glaze}。${note ? note + ' ' : ''}${ph ? ph + '。 ' : ''}（数值由照片估计，仅供练习参考；灰色细线为辅助枝，不计分。）`;
}
/** P2-7：练习可用花材。精细模型（多头 3D 百合 / 切花玫瑰）只在勾选「包含精细模型」时加入。 */
function practiceEligible(k) {
  const p = PLANTS[k];
  if (p.scan || p.photo) return false;
  return app.practice.fineModels || (!p.sample3d && !p.multiHead);
}
export function demoThree() {
  const tpl = TEMPLATES[app.practice.tpl];
  if (!tpl) { toast('先选择一个模板'); return; }
  const pool = app.practice.challenge?.types;
  const pick = (cats, i) => {
    if (pool) return pool[i % pool.length];
    return cats.map(c => Object.keys(PLANTS).filter(k => PLANTS[k].cat === c && practiceEligible(k))).flat()[0];
  };
  // 照片模板：先换到建议器皿，用模板指定的花材（经替身表映射），并插入辅助枝
  if ((tpl.photo || tpl.vessel) && !pool) {
    const vk = resolveVessel(tpl.vessel, VESSELS);
    if (vk && vk !== app.state.vessel) switchVessel(vk);
    // 作品模板指定了釉色（如 罐 · 绿地青花）：换器皿后套上该釉
    if (tpl.glaze && app.state.vessel === vk && VESSELS[vk]?.glazes?.includes(tpl.glaze) && app.state.glaze !== tpl.glaze) {
      app.state.glaze = tpl.glaze; sync();
    }
  }
  const matOf = (t, fb) => (!pool && t.mat && resolvePlant(t.mat, PLANTS)) || fb;
  const types = [pick(['line'], 0), pick(['foliage'], 1), pick(['main'], 2)].slice(0, tpl.stems.length).map((fb, i) => matOf(tpl.stems[i], fb));
  const S = app.vessel.size;
  tpl.stems.forEach((t, i) => {
    const d = dirOf(Math.min(t.tilt, 85), t.rot), R = app.vessel.openR * 0.5;
    const col = !pool && t.color && types[i] === t.mat ? { color: t.color } : {};
    addStem(types[i], { length: Math.round(t.len * S), tilt: t.tilt, rot: t.rot, x: d[0] * R + (tpl.stems.length > 1 ? (i - 1) * 0.4 : 0), z: d[2] * R, role: i, ...col });
  });
  if (!pool) for (const t of tpl.extras || []) {
    const ty = matOf(t, null); if (!ty) continue;
    const d = dirOf(Math.min(t.tilt, 85), t.rot), R = app.vessel.openR * 0.5;
    addStem(ty, { length: Math.round(t.len * S), tilt: t.tilt, rot: t.rot, x: d[0] * R, z: d[2] * R, ...(t.color && ty === t.mat ? { color: t.color } : {}) });
  }
}
$('#btn-fill-guide').onclick = demoThree;
paintDemoButton();

export function startChallenge() {
  const keys = Object.keys(PLANTS).filter(k => practiceEligible(k)); // v3.2：扫描花不进随机挑战；试点照片贴图同样排除；精细模型需勾选（默认关，抽签序列不变）
  const need = ['main', 'line', 'foliage'];
  const types = need.map(c => { const ks = keys.filter(k => PLANTS[k].cat === c); return ks[(rand() * ks.length) | 0]; });
  const n = 5 + ((rand() * 2) | 0);
  while (types.length < n) { const k = keys[(rand() * keys.length) | 0]; if (!types.includes(k)) types.push(k); }
  const tk = Object.keys(TEMPLATES);
  const tpl = tk[(rand() * tk.length) | 0];
  record();
  app.state.stems = []; app.selectedId = null;
  app.practice.challenge = { types, tpl };
  setTemplate(tpl);
  sync();
  renderChallenge();
  toast(`挑战：${TEMPLATES[tpl].name}，花材 ${types.length} 种`);
  if (isMobile) setPanelTab('flowers');
}
$('#t-fine-models').onchange = e => { app.practice.fineModels = e.target.checked; };
function renderChallenge() {
  const box = $('#challenge-box');
  const ch = app.practice.challenge;
  box.classList.toggle('hidden', !ch);
  renderCats(); renderCards();
  if (!ch) return;
  box.innerHTML = `<b>随机花材挑战</b> · 模板 <b>${TEMPLATES[ch.tpl].name}</b><br>只用下列花材完成主/副/客三枝结构：<div class="chips">${ch.types.map(t => `<button data-t="${t}">+ ${PLANTS[t].name}</button>`).join('')}<button data-end="1">结束挑战</button></div>`;
  box.querySelectorAll('button[data-t]').forEach(b => b.onclick = () => addStem(b.dataset.t));
  box.querySelector('button[data-end]').onclick = () => { app.practice.challenge = null; renderChallenge(); };
}
$('#btn-challenge').onclick = startChallenge;

// 侧边面板 / 手机抽屉：选中花枝的调整控件、高度控件、花材卡片、器皿、场景设置、快捷键
import { VESSELS } from '../vessels.js';
import { showGestureHint } from './gesture-hint.js';
import { afterHeightChange } from './raise-ui.js';
import { GLAZES } from '../porcelain.js';
import { PHYS, maxTiltFor, TILT_MAX } from '../physics.js';
import { FEATURES } from '../features.js';
import { PLANTS, CATS } from '../plants.js';
import { $, $$, clamp, escapeHtml, displayEn, isMobile, toast, rand } from './util.js';
import { libraryItems } from './library-groups.js';
import { settings, saveSettings } from './settings.js';
import { app, objects, selected, stemById, nameOf } from './store.js';
import { applyLight, applyQuality, setView, view, invalidate, resize } from './renderer.js';
import { mouthLoad, MOUTH_PACK, LEN_MIN, LEN_MAX, lenRange, tipOf, totalHeight, slopeOf, setStemHeight, limitMsg, pinnedVessel, settleTilt, applyTransform, pickPlacement, ratioBase } from './solver.js';
import { lengthForProportion } from './stem-length.js';
import { band, computeStability, updateGizmo } from './overlays.js';
import { record, undo, redo, beginPending, commitPending, undoStack, updateHistoryButtons } from './history.js';
import { sync } from './sync.js';
import { renderSelInfo, openInfo } from './shop-ui.js';
import { enterAppreciate } from './appreciate.js';
import { updateHeadPanel } from './head-ui.js';
import { updateInsertPanel, MECH_LABEL } from './insert-ui.js';
import { scanStatus } from '../scan/scanStems.js';
import { initLibraryMotion } from './library-motion.js';

/* ---------------- 面板 ---------------- */
export function updatePanel() {
  const s = selected(), v = app.vessel;
  for (const id of ['#s-height', '#h-minus', '#h-plus', '#s-tilt', '#s-rot', '#s-bend', '#btn-settle', '#btn-del', '#btn-dup', '#c-pick']) $(id).disabled = !s;
  $('#sel-name').textContent = s ? PLANTS[s.type].name : '未选中花枝';
  updateStemPanel(s);
  renderSelInfo(s);
  $('#sel-hint').classList.toggle('hidden', !!s);
  $('#height-card').classList.toggle('hidden', !s);
  $('#quick-height').classList.toggle('hidden', !s);
  updateTotalPanel();
  renderGlazes();
  const sw = $('#swatches');
  sw.innerHTML = '';
  if (s) {
    const tip = tipOf(s), o = objects.get(s.id);
    $('#v-height').textContent = `${Math.round(tip)} cm`;
    $('#q-val').textContent = `${Math.round(tip)} cm`;
    const natural = PLANTS[s.type].defLen;
    $('#v-length').textContent = Math.abs(natural - s.length) >= 2
      ? `枝长 ${s.length} cm（露出入口）· 真实茎长 ${natural} cm`
      : `枝长 ${s.length} cm（露出入口）`;
    $('#btn-natural')?.classList.toggle('hidden', Math.abs(natural - s.length) < 2);
    const LR = lenRange(s); // v3.2：扫描花按真实长度有更窄的范围
    $('#h-minus').disabled = s.length <= LR.min; $('#h-plus').disabled = s.length >= LR.max;
    $('#q-minus').disabled = s.length <= LR.min; $('#q-plus').disabled = s.length >= LR.max;
    $('#h-limit').textContent = s.length >= LR.max ? (PLANTS[s.type].scan ? '已到最长（扫描枝真实长度）' : '已到最长') : s.length <= LR.min ? '已到最短' : '';
    if (!app.heightSliding) {
      // 滑块单位 = 高度 cm；范围按当前倾斜下枝长 4–110 cm 估算
      const a = slopeOf(s, o);
      const lo = Math.max(Math.ceil(v.height + 0.5), Math.floor(tip + (LR.min - s.length) * a));
      let hi = Math.max(lo + 1, Math.ceil(tip + (LR.max - s.length) * a));
      // 有倾斜时允许拖到「扶起后」可达的高度：够不到时由 afterHeightChange 给扶起预览 / 自动扶起
      if (s.tilt > 0) hi = Math.max(hi, Math.ceil(tip + (LR.max - s.length)), Math.ceil(v.height + LR.max * 0.9));
      const el = $('#s-height'); el.min = lo; el.max = hi; el.value = Math.round(tip);
    }
    $('#s-tilt').max = maxTiltFor(s.type); $('#s-tilt').value = s.tilt; const po = objects.get(s.id)?.pose; $('#v-tilt').textContent = s.tilt > TILT_MAX ? (po?.cascadeLimited ? `${s.tilt}° · 垂枝（受器皿/桌面限制，实际 ${Math.round(po.chordTilt)}°）` : `${s.tilt}° · 垂枝`) : `${s.tilt}°`;
    $('#s-rot').value = s.rot; $('#v-rot').textContent = `${s.rot}°`;
    const pose = o?.pose;
    $('#s-bend').value = s.bend || 0; $('#v-bend').textContent = `${s.bend || 0}°`;
    $('#v-droop').textContent = pose ? `自重下垂 ${Math.round(pose.thD)}°（${!PHYS[s.type] ? '物理参数待确认，暂用通用默认值' : PHYS[s.type].w >= 0.7 ? '花头重' : PHYS[s.type].w >= 0.35 ? '花头中等' : '较轻'}${PHYS[s.type]?.est ? '·估计值' : ''}）` : '自重下垂 –';
    $('#v-support').textContent = supportText(s, pose);
    $('#btn-settle').disabled = pinnedVessel();
    const cur = (s.color || PLANTS[s.type].colors[0]).toLowerCase();
    for (const c of PLANTS[s.type].colors) {
      const b = document.createElement('button');
      b.style.background = c; b.title = c; b.className = c.toLowerCase() === cur ? 'active' : '';
      b.setAttribute('aria-label', `颜色 ${c}`);
      b.onclick = () => setColor(c);
      sw.appendChild(b);
    }
    $('#c-pick').value = /^#[0-9a-f]{6}$/.test(cur) ? cur : PLANTS[s.type].colors[0];
    // P2-6：品种固定花色（黄天霸等）不提供自定义颜色
    const fixed = !!PLANTS[s.type].fixedColor;
    $('#c-pick').hidden = fixed;
    $('#c-pick').title = fixed ? '品种固定花色' : '自定义颜色';
    $$('#role-seg button').forEach(b => { const a = +b.dataset.role === (s.role ?? -1); b.classList.toggle('active', a); b.setAttribute('aria-pressed', String(a)); });
    const info = objects.get(s.id)?.info || {};
    const note = $('#wall-note');
    const msg = PLANTS[s.type].scan && LR.waterShort ? '扫描枝的真实长度有限：在这个器皿 / 水位下剪口够不到水面，建议加水或换矮一点的器皿' : v.kenzan ? '已固定在剑山针位上（自动吸附）' : info.adj ? '受瓶壁限制：倾斜已自动收小' : info.shifted ? '入口点已贴向瓶口另一侧' : info.resting ? '茎末端抵住瓶壁（入水段缩短）' : '';
    note.textContent = msg; note.classList.toggle('hidden', !msg);
  } else {
    for (const id of ['#v-height', '#v-tilt', '#v-rot', '#v-bend']) $(id).textContent = '–';
    $('#v-droop').textContent = '自重下垂 –'; $('#v-support').textContent = '';
    $('#v-length').textContent = '枝长 –';
    $('#btn-natural')?.classList.add('hidden');
    $('#wall-note').classList.add('hidden');
  }
  $('#role-row').classList.toggle('hidden', !app.practice.tpl);
  updateHeadPanel(s); // v3.1 花头面板
  updateInsertPanel(s); // v3.1 插点
  invalidate();
}
export function supportText(s, pose) {
  if (!pose) return '';
  const r = pose.rest || {};
  if (r.kind === 'insert') {
    const sup = { pin: '剑山针固定', window: '窗沿支撑', ring: '花泥格固定', rim: '靠在瓶口', wall: '抵住瓶壁', 'rim-wall': '两点支撑：瓶口 + 瓶壁', bottom: '立在瓶底', none: '无支撑（会倒）' }[r.support] || '';
    return `插点（${MECH_LABEL[r.mech] || r.mech}）${sup ? ' · ' + sup : ''}`;
  }
  let a = r.kind === 'kenzan' ? '剑山针位固定' : r.kind === 'foam' ? '花泥固定' : r.kind === 'stem' ? `靠在「${nameOf(r.id)}」旁（瓶口处）` : pose.info?.resting ? '两点支撑：瓶口 + 瓶壁' : '两点支撑：瓶口 + 瓶底';
  if (pose.lean) a += pose.lean.up ? ` · 被「${nameOf(pose.lean.id)}」托住 ${pose.pushDeg.toFixed(0)}°` : ` · 被「${nameOf(pose.lean.id)}」挤开 ${pose.pushDeg.toFixed(0)}°`;
  return a;
}
function updateTotalPanel() {
  const n = app.state.stems.length;
  for (const id of ['#t-minus', '#t-plus', '#sc-minus', '#sc-plus', '#s-scale']) $(id).disabled = !n;
  $('#v-total').textContent = n ? `${Math.round(totalHeight())} cm` : '–';
  if (!app.scaleBase) { $('#s-scale').value = 100; $('#v-scale').textContent = '100%'; }
}
export function select(id, { fromCanvas = false } = {}) {
  app.selectedId = id; app.sheetId = id; updatePanel();
  invalidate(3); // 按需渲染：确保选中框/名称标签在下一帧刷新
  if (id == null) return;
  showGestureHint();
  if (fromCanvas && $('#stem-panel').dataset.sp !== 'adjust') setStemTab('adjust');
}
/* ---------------- 右侧（手机：底部）选中花枝面板 ---------------- */
function updateStemPanel(s) {
  const sp = $('#stem-panel'); if (!sp) return;
  // 手机：从库里加花时只选中不弹底部面板（避免挡住花库）；点画布上的花枝 / 显式选中才弹出
  const mobile = matchMedia('(max-width: 760px)').matches;
  const open = !!s && (!mobile || app.sheetId === s.id);
  const was = !sp.classList.contains('hidden');
  sp.classList.toggle('hidden', !open);
  document.body.classList.toggle('stem-open', open);
  if (was !== open) requestAnimationFrame(() => { resize(); invalidate(3); });
  if (!open) return;
  const p = PLANTS[s.type];
  $('#sp-sub').textContent = [p.tag, `第 ${app.state.stems.indexOf(s) + 1} 枝`].filter(Boolean).join(' · ');
  const src = thumbCache[s.type] || p.thumb || '';
  const img = $('#sp-thumb'); if (img.getAttribute('src') !== src) img.src = src; img.classList.toggle('hidden', !src);
  if (!sp.dataset.sp) setStemTab('adjust');
}
export function setStemTab(t) {
  const sp = $('#stem-panel'); sp.dataset.sp = t;
  $$('#sp-nav button').forEach(b => { const on = b.dataset.sp === t; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
}
$$('#sp-nav button').forEach(b => b.onclick = () => setStemTab(b.dataset.sp));
$('#sp-close').onclick = () => select(null);
function setColor(c) {
  const s = selected(); if (!s) return;
  record(); s.color = c; sync();
}
$('#c-pick').addEventListener('input', e => { const s = selected(); if (!s) return; beginPending(); s.color = e.target.value; sync(); });
$('#c-pick').addEventListener('change', commitPending);
$$('#role-seg button').forEach(b => b.onclick = () => { const s = selected(); if (!s) return; record(); s.role = +b.dataset.role; if (s.role < 0) delete s.role; sync(); });

/** 未指定枝长时：按当前器皿把花尖估进 1.5–2× 参考带，再夹进该花材的枝长范围。defLen（真实茎长）不改。 */
function defaultStemLength(type, tilt) {
  const p = PLANTS[type];
  const H = ratioBase();
  const range = lenRange({ type, tilt });
  return lengthForProportion({
    ratioBase: H,
    entryY: app.vessel?.height ?? H,
    tiltDeg: tilt,
    headCm: p.multiHead ? 12 : p.scan ? 2 : 4,
    min: range.min,
    max: range.max,
  });
}
/* ---------------- 加花枝 ---------------- */
export function addStem(type, opts = {}) {
  const p = PLANTS[type];
  if (!p) return null;
  record();
  const tilt = opts.tilt ?? Math.round(10 + rand() * 30);
  const length = opts.length ?? defaultStemLength(type, tilt);
  const pl = opts.rot != null ? { x: opts.x ?? 0, z: opts.z ?? 0, rot: opts.rot } : pickPlacement(type, length, tilt);
  // v3.0-C′：种子 / 落点来自会话随机数（测试与 ?seed= 时确定）
  const s = { id: app.nextId++, type, seed: opts.seed ?? (((rand() * 1e9) | 0) || 1), x: +pl.x.toFixed(2), z: +pl.z.toFixed(2), length, tilt, rot: Math.round(pl.rot), color: opts.color || p.colors[0] };
  if (opts.role != null) s.role = opts.role;
  if (opts.bend != null) s.bend = opts.bend;
  const prevSel = app.selectedId;
  app.state.stems.push(s);
  app.selectedId = s.id;
  sync();
  // v3.3 小口瓶：茎截面之和超过瓶口容量 → 这一枝插不进去，撤回（不留空撤销步）
  if (rejectIfMouthFull(s.id, prevSel)) return null;
  // 从花材卡片加入（未指定倾斜）：松手后按重力自然倒向瓶口 / 靠到先插的花枝上
  if (opts.tilt == null && !pinnedVessel()) {
    s.tilt = 2; s.tilt = settleTilt(s) ?? tilt; sync();
  }
  // 倾倒之后倾斜变了，按落定的角度再对齐一次比例（显式传入的枝长不动）
  if (opts.length == null) {
    const fitted = defaultStemLength(type, s.tilt);
    if (fitted !== s.length) { s.length = fitted; sync(); }
  }
  // 手机：第一枝放进画面后收起抽屉，画布不再只占上半屏
  if (isMobile && app.state.stems.length === 1 && !$('#panel').classList.contains('collapsed')) toggleSheet(true);
  return s.id;
}

/** v3.3「瓶口已满」提示文案 */
export function mouthFullText(L, tail = '再插这一枝就塞不进去了。可以换茎细一点的花材，或先删掉一枝。') {
  return `瓶口已满：${app.vessel.name}瓶口最窄处内径约 ${(L.throatR * 2).toFixed(1)} cm，已插 ${L.n} 枝（茎截面约占可用面积的 ${Math.round(L.frac * 100)}%），${tail}`;
}
function rejectIfMouthFull(id, prevSel) {
  const L = mouthLoad();
  if (!L?.full || app.state.stems.length <= 1) return false;
  app.state.stems = app.state.stems.filter(t => t.id !== id);
  app.selectedId = prevSel;
  undoStack.pop(); updateHistoryButtons();
  sync();
  const L2 = mouthLoad();
  toast(mouthFullText(L2), 3600);
  app.lastMouthFull = { at: Date.now(), n: L2.n };
  return true;
}
/** v3.3：换器皿；换到小口瓶时现有花枝塞不进瓶口 → 不换，提示「瓶口已满」。返回是否换成 */
export function switchVessel(k) {
  if (!VESSELS[k] || app.state.vessel === k) return app.state.vessel === k;
  const prev = app.state.vessel;
  record(); app.state.vessel = k; sync();
  const L = mouthLoad();
  if (L?.full) {
    app.state.vessel = prev; undoStack.pop(); updateHistoryButtons(); sync();
    toast(mouthFullText(L, `现有花枝放不进去，先删掉几枝再换成${VESSELS[k].name}。`).replace(`${app.vessel.name}瓶口`, `${VESSELS[k].name}瓶口`), 3600);
    app.lastMouthFull = { at: Date.now(), n: L.n, vessel: k };
    return false;
  }
  setView(view.current);
  return true;
}
/** v3.3：瓷瓶的釉色选择（与花材颜色同样是一排按钮；无釉色选项的器皿隐藏） */
let glazeKey = '';
export function renderGlazes() {
  const row = $('#glaze-row'); if (!row) return;
  const list = VESSELS[app.state.vessel]?.glazes, cur = app.vessel?._glaze;
  row.classList.toggle('hidden', !list);
  const key = list ? `${app.state.vessel}|${cur}` : '';
  if (key === glazeKey) return; glazeKey = key;
  const seg = $('#glaze-seg'); seg.innerHTML = '';
  for (const g of list || []) {
    const b = document.createElement('button');
    b.dataset.glaze = g; b.className = `glaze-${g}${g === cur ? ' active' : ''}`; b.setAttribute('aria-pressed', g === cur);
    b.innerHTML = `<i></i>${GLAZES[g].name}`; b.title = GLAZES[g].sub;
    b.onclick = () => { if (app.vessel?._glaze === g) return; record(); app.state.glaze = g; sync(); };
    seg.appendChild(b);
  }
}

let currentCat = 'main';
const openFamilies = new Set();
export const thumbCache = {};
export function renderCats() {
  const el = $('#cat-tabs'); el.innerHTML = '';
  const dealtCats = new Set((app.practice.challenge?.types || []).map(t => PLANTS[t].cat));
  for (const [k, n] of CATS) {
    const b = document.createElement('button');
    b.textContent = n; b.dataset.cat = k;
    b.className = (k === currentCat ? 'active ' : '') + (dealtCats.has(k) ? 'dealt' : '');
    b.onclick = () => { currentCat = k; renderCats(); renderCards(); };
    el.appendChild(b);
  }
}
function plantCard(k, dealt) {
  const p = PLANTS[k];
  const wrap = document.createElement('div');
  wrap.className = 'card-item';

  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'card' + (dealt.has(k) ? ' dealt' : '') + (scanStatus(k) === 'loading' ? ' loading' : '');
  b.dataset.type = k;
  if (p.tag) b.classList.add(p.scan ? 'is-scan' : p.photo ? 'is-photo' : 'is-proc');
  const tag = p.tag ? `<span class="tag">${escapeHtml(p.tag)}</span>` : '';
  const infoTitle = `花材信息：季节 / ${FEATURES.showPrices ? '参考价 / ' : ''}瓶插天数 / 处理要点`;
  b.innerHTML = `<span class="plus">+</span><span class="thumb"><img alt="${escapeHtml(p.name)}" src="${thumbCache[k] || p.thumb || ''}"/></span>${tag}<div class="nm">${escapeHtml(p.name)}</div><div class="en"><i>${escapeHtml(displayEn(p.en))}</i></div>`;
  b.onclick = () => addStem(k);

  const infoBtn = document.createElement('button');
  infoBtn.type = 'button';
  infoBtn.className = 'info-btn';
  infoBtn.dataset.info = k;
  infoBtn.title = infoTitle;
  infoBtn.setAttribute("aria-label", `${p.name} 花材信息`);
  infoBtn.textContent = 'ⓘ';
  infoBtn.onclick = (e) => {
    e.stopPropagation();
    openInfo(k, infoBtn);
  };
  const viewBtn = document.createElement('button');
  viewBtn.type = 'button';
  viewBtn.className = 'appreciate-btn';
  viewBtn.dataset.appreciate = k;
  viewBtn.title = '整枝欣赏，不加入花瓶';
  viewBtn.setAttribute('aria-label', `欣赏${p.name}整枝`);
  viewBtn.textContent = '赏';
  viewBtn.onclick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    enterAppreciate(k, null);
  };

  wrap.appendChild(b);
  wrap.appendChild(infoBtn);
  wrap.appendChild(viewBtn);
  return wrap;
}
function familyCard(item, dealt) {
  const open = openFamilies.has(item.id);
  const hit = item.ids.some(id => dealt.has(id));
  const wrap = document.createElement('div');
  wrap.className = 'card-group' + (open ? ' is-open' : '') + (hit ? ' dealt' : '');
  wrap.dataset.group = item.id;
  const rep = item.ids[0];
  // 动态库预览优先使用当前挑战 / 已发牌的品种；否则用组内第一种。
  const motionType = item.ids.find(id => dealt.has(id)) || rep;
  const face = document.createElement('button');
  face.type = 'button';
  face.className = 'card card-family' + (hit ? ' dealt' : '');
  face.dataset.motionType = motionType;
  face.setAttribute('aria-expanded', open ? 'true' : 'false');
  face.setAttribute('aria-controls', `family-${item.id}`);
  const sub = `${item.ids.length} 个品种 · ${open ? '收起' : '点开选择'}`;
  face.setAttribute('aria-label', `${item.name}，${sub}`);
  face.innerHTML = `<span class="thumb"><img alt="" src="${thumbCache[rep] || PLANTS[rep].thumb || ''}"/><span class="count">${item.ids.length} 种</span></span><div class="nm">${escapeHtml(item.name)}</div><div class="sub">${sub}</div>`;
  const box = document.createElement('div');
  box.className = 'card-variants' + (open ? '' : ' hidden');
  box.id = `family-${item.id}`;
  const fill = () => { if (!box.childElementCount) for (const id of item.ids) box.appendChild(plantCard(id, dealt)); };
  if (open) fill();
  face.onclick = () => {
    const willOpen = !openFamilies.has(item.id);
    if (willOpen) openFamilies.add(item.id); else openFamilies.delete(item.id);
    wrap.classList.toggle('is-open', willOpen);
    face.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    const next = `${item.ids.length} 个品种 · ${willOpen ? '收起' : '点开选择'}`;
    face.setAttribute('aria-label', `${item.name}，${next}`);
    face.querySelector('.sub').textContent = next;
    box.classList.toggle('hidden', !willOpen);
    if (willOpen) { fill(); box.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };
  wrap.appendChild(face);
  wrap.appendChild(box);
  return wrap;
}
export function renderCards() {
  const el = $('#cards'); el.innerHTML = '';
  const dealt = new Set(app.practice.challenge?.types || []);
  for (const item of libraryItems(PLANTS, currentCat)) {
    el.appendChild(item.kind === 'group' ? familyCard(item, dealt) : plantCard(item.id, dealt));
  }
  initLibraryMotion();
}
export function renderVessels() {
  const el = $('#vessel-seg'); el.innerHTML = '';
  for (const [k, v] of Object.entries(VESSELS)) {
    const b = document.createElement('button');
    b.dataset.vessel = k; b.innerHTML = `${v.name}<small>${v.sub}</small>`;
    b.onclick = () => switchVessel(k);
    el.appendChild(b);
  }
}

/* ---------------- 滑块 ---------------- */
function bindSlider(id, field) {
  const el = $(id);
  el.addEventListener('input', () => {
    const s = selected(); if (!s) return;
    beginPending();
    s[field] = +el.value;
    sync();
  });
  el.addEventListener('change', commitPending);
}
bindSlider('#s-tilt', 'tilt'); bindSlider('#s-rot', 'rot'); bindSlider('#s-bend', 'bend');
/** 自然倾倒：单枝 / 全部（一次撤销） */
export function settle(id = app.selectedId) {
  const s = stemById(id); if (!s) return null;
  if (pinnedVessel()) { toast(app.vessel.kenzan ? '剑山针位固定，不会倾倒' : '花泥固定，不会倾倒'); return s.tilt; }
  const t = settleTilt(s);
  if (t === s.tilt) { toast('已经是自然倾倒的位置'); return t; }
  record(); s.tilt = t; sync();
  toast(`自然倾倒：倾斜 ${t}°（${supportText(s, objects.get(s.id).pose)}）`, 2400);
  return t;
}
export function settleAll() {
  if (!app.state.stems.length) return;
  if (pinnedVessel()) { toast('剑山 / 花泥固定，不会倾倒'); return; }
  record();
  for (const s of app.state.stems) { const t = settleTilt(s); if (t != null) { s.tilt = t; applyTransform(s, objects.get(s.id)); } }
  sync();
  toast('全部按重力自然倾倒（先插的托住后插的）', 2200);
}
$('#btn-settle').onclick = () => settle();
$('#btn-settle-all').onclick = settleAll;
$('#s-water').addEventListener('input', e => { beginPending(); app.state.water = +e.target.value / 100; sync(); });
$('#s-water').addEventListener('change', commitPending);
$('#t-com').onchange = () => computeStability();

/* ---------------- 高度控件（单枝 + 整体） ---------------- */
function showLimit(hit, s = selected()) { const m = limitMsg(hit, s?.type); if (m) toast(m); }
$('#s-height').addEventListener('input', e => {
  const s = selected(); if (!s) return;
  beginPending();
  app.heightSliding = true;
  setStemHeight(s, +e.target.value, { refine: false });
  sync();
});
$('#s-height').addEventListener('change', e => {
  const s = selected(), target = +e.target.value; // sync() 会把滑块值重置为实际高度，先记下目标
  let hit = '';
  if (s) { beginPending(); hit = setStemHeight(s, target); }
  app.heightSliding = false;
  sync(); commitPending();
  if (s && !afterHeightChange(s.id, target)) showLimit(hit);
});
/** 单枝 ±d cm（一次撤销） */
export function nudgeHeight(d, id = app.selectedId) {
  const s = stemById(id); if (!s) return;
  record();
  const before = tipOf(s), target = Math.round(before) + d, hit = setStemHeight(s, target, { maxDL: 12 * Math.abs(d), tol: 0.35 });
  sync();
  if (d > 0 && afterHeightChange(s.id, target, { tol: 0.35 })) return tipOf(s);
  if (hit) showLimit(hit);
  return tipOf(s);
}
$('#h-minus').onclick = () => nudgeHeight(-1); $('#h-plus').onclick = () => nudgeHeight(1);
$('#btn-natural').onclick = () => {
  const s = selected(); if (!s) return;
  const LR = lenRange(s), L = clamp(PLANTS[s.type].defLen, LR.min, LR.max);
  if (L === s.length) return;
  record(); s.length = L; sync();
  toast(`已恢复真实茎长 ${L} cm`);
};
$('#q-minus').onclick = () => nudgeHeight(-1); $('#q-plus').onclick = () => nudgeHeight(1);
/** 整体升降 ±d cm：每枝花尖都升/降 d cm（一次撤销） */
export function raiseAll(d) {
  if (!app.state.stems.length) return;
  record();
  let lim = 0, flat = 0;
  for (const s of app.state.stems) { const h = setStemHeight(s, tipOf(s) + d, { maxDL: 12 * Math.abs(d) }); if (h === 'flat') flat++; else if (h) lim++; }
  sync();
  if (lim) toast(`${lim} 枝已到${d > 0 ? '最长' : '最短'}，其余已${d > 0 ? '升高' : '降低'}`);
  else if (flat) toast(`${flat} 枝接近水平：只改枝长升不高，可单独选中后「扶起」`);
  return totalHeight();
}
/** 整体等比缩放：所有花枝露出入口的长度 × pct%（base 为起始长度，一次撤销由调用方处理） */
function applyScale(pct, base) {
  let lim = 0;
  app.state.stems.forEach((s, i) => {
    const LR = lenRange(s), L = Math.round(base[i] * pct / 100), Lc = clamp(L, LR.min, LR.max);
    if (Lc !== L) lim++;
    s.length = Lc;
  });
  sync();
  return lim;
}
export function scaleAll(pct) {
  if (!app.state.stems.length) return;
  record();
  const lim = applyScale(pct, app.state.stems.map(s => s.length));
  if (lim) toast(`${lim} 枝已到枝长上/下限`);
  return totalHeight();
}
$('#t-minus').onclick = () => raiseAll(-1); $('#t-plus').onclick = () => raiseAll(1);
$('#sc-minus').onclick = () => scaleAll(95); $('#sc-plus').onclick = () => scaleAll(105);
$('#s-scale').addEventListener('input', e => {
  if (!app.state.stems.length) return;
  beginPending();
  if (!app.scaleBase) app.scaleBase = app.state.stems.map(s => s.length);
  $('#v-scale').textContent = `${e.target.value}%`;
  applyScale(+e.target.value, app.scaleBase);
});
$('#s-scale').addEventListener('change', e => {
  if (app.scaleBase) { const lim = applyScale(+e.target.value, app.scaleBase); if (lim) toast(`${lim} 枝已到枝长上/下限`); }
  app.scaleBase = null; commitPending(); updatePanel();
});

/* ---------------- 删除 / 复制 / 撤销 / 清空 ---------------- */
export function deleteSelected() { if (!selected()) return; record(); app.state.stems = app.state.stems.filter(s => s.id !== app.selectedId); app.selectedId = null; sync(); }
$('#btn-del').onclick = deleteSelected;
$('#btn-dup').onclick = () => {
  const s = selected(); if (!s) return;
  record();
  const c = { ...s, id: app.nextId++, seed: ((rand() * 1e9) | 0) || 1, rot: (s.rot + 45) % 360, x: s.x * -0.6, z: s.z * -0.6 };
  delete c.role;
  const prevSel = app.selectedId;
  app.state.stems.push(c); app.selectedId = c.id; sync();
  rejectIfMouthFull(c.id, prevSel);
};
$('#btn-undo').onclick = undo; $('#btn-redo').onclick = redo;
$('#btn-clear').onclick = () => {
  if (!app.state.stems.length) return;
  record();
  app.state.stems = [];
  app.selectedId = null;
  sync();
  toast('已清空 · ', 6000, {
    text: '撤销',
    onClick: () => undo(),
  });
};
$('#t-guide').onchange = e => { band.visible = e.target.checked; invalidate(); };
$('#t-gizmo').onchange = () => { updateGizmo(); invalidate(); };
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && !['checkbox', 'range'].includes(e.target.type)) return;
  if (e.target.tagName === 'SELECT') return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && e.target.tagName !== 'INPUT') deleteSelected();
});

/* ---------------- 手机抽屉 + 分页 ---------------- */
export function setPanelTab(t) {
  $('#panel').dataset.tab = t;
  $$('#panel-nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  if ($('#panel').classList.contains('collapsed')) toggleSheet(false);
}
$$('#panel-nav button').forEach(b => b.onclick = () => setPanelTab(b.dataset.tab));
function toggleSheet(force) {
  const panel = $('#panel');
  if (force === false) { panel.classList.remove('collapsed', 'mid'); }
  else if (force === true) { panel.classList.add('collapsed'); panel.classList.remove('mid'); }
  else if (panel.classList.contains('collapsed')) { panel.classList.remove('collapsed'); panel.classList.add('mid'); }
  else if (panel.classList.contains('mid')) { panel.classList.remove('mid'); }
  else { panel.classList.add('collapsed'); }
  const c = panel.classList.contains('collapsed');
  document.body.classList.toggle('sheet-collapsed', c);
  document.body.classList.toggle('sheet-mid', panel.classList.contains('mid'));
  setTimeout(() => { resize(); setView(view.current); }, 280);
}
$('#sheet-handle').onclick = () => toggleSheet();

/* ---------------- 场景控制 ---------------- */
$$('#light-seg button').forEach(b => b.onclick = () => applyLight(b.dataset.light));
// v3.2：正面 / 侧面 / 俯视按钮（v3.1 起一直没接上点击）
$$('#view-seg button').forEach(b => b.onclick = () => setView(b.dataset.view));
$('#btn-fit').onclick = () => setView(view.current);
$$('#quality-seg button').forEach(b => b.onclick = () => { app.qualityAuto = false; settings.quality = b.dataset.q; saveSettings(); applyQuality(b.dataset.q); });
$('#t-wind').onchange = e => { settings.wind = e.target.checked; saveSettings(); invalidate(); };
$('#t-shadow').onchange = e => { settings.shadow = e.target.checked; saveSettings(); applyQuality(app.quality, { rebuild: false }); };

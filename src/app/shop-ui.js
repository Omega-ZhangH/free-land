// v3.0-B 真实花材对照：信息卡、选中面板的花材信息、采购清单弹窗（数据与计算在 ../shop.js）
import { VESSELS, GLAZES, glazeOf } from '../porcelain.js';
import { PLANTS } from '../plants.js';
import { loadFlowerData, loadCareCopy, flowerData, fieldOf, infoHTML, shoppingList, shoppingText, shoppingPNG, totalText, totalNote, setOverride, loadOverrides } from '../shop.js';
import { $, toast, download, stamp } from './util.js';
import { FEATURES } from '../features.js';
import { app, selected } from './store.js';
import { renderImage } from './exporter.js';
import { openModal, closeModal } from './modal.js';
// 瓷瓶（梅瓶 / 观音瓶）带釉色；尺寸、价格无来源 → 「待确认」
function vesselLabel() {
  const k = app.state.vessel, V = VESSELS[k], g = glazeOf(k, app.state.glaze);
  if (!g) return V.name;
  return `${V.name}（${GLAZES[g].name}）· 尺寸${V.dims} · 价格${V.price}`;
}

export function openInfo(type, trigger) {
  $('#info-body').innerHTML = infoHTML(type, PLANTS);
  openModal($('#info-modal'), trigger);
}
$('#info-close').onclick = () => closeModal($('#info-modal'));
export function renderSelInfo(s) {
  const el = $('#sel-info');
  if (!s) { el.classList.add('hidden'); el.innerHTML = ''; el.dataset.type = ''; return; }
  if (el.dataset.type === s.type && el.innerHTML) { el.classList.remove('hidden'); return; }
  el.dataset.type = s.type;
  const pr = fieldOf(s.type, 'price'), vl = fieldOf(s.type, 'vaseLife'), se = fieldOf(s.type, 'season');
  const v = f => f.pending ? '<span class="pending">—</span>' : (Array.isArray(f.value) ? f.value[0] : f.value);
  el.innerHTML = `<div class="si-head"><b>${PLANTS[s.type].name} · 真实花材</b><button class="btn mini" id="sel-info-more" title="查看完整花材信息与来源">ⓘ 详情</button></div>`
    + `<div class="si-grid">${FEATURES.showPrices ? `<span>参考价</span><em>${v(pr)}</em>` : ''}<span>瓶插</span><em>${v(vl)}</em><span>上市季节</span><em>${v(se)}</em></div>`;
  el.classList.remove('hidden');
  $('#sel-info-more').onclick = (e) => openInfo(s.type, e.currentTarget);
}
export const currentList = () => shoppingList(app.state.stems, PLANTS);
export function updateShopMini() {
  const el = $('#shop-mini'); if (!el) return;
  const L = currentList();
  el.innerHTML = !L.rows.length ? '还没有花枝，先加几枝花'
    : FEATURES.showPrices ? `${L.kinds} 种 ${L.stems} 枝 · 估算 <b>${totalText(L)}</b>${L.pendingCount ? `<br><small class="warn-text">${L.pendingCount} 种待确认，未计入合计</small>` : ''}`
    : `${L.kinds} 种 ${L.stems} 枝`;
  if (!$('#shop-modal').classList.contains('hidden')) renderShop();
}
function renderShop() {
  const L = currentList(), ov = loadOverrides();
  $('#shop-sub').textContent = `器皿：${vesselLabel()} · 共 ${L.kinds} 种 ${L.stems} 枝（按当前作品自动统计）`;
  const tb = $('#shop-rows'); tb.innerHTML = '';
  if (!L.rows.length) tb.innerHTML = '<tr><td colspan="4" class="empty">还没有花枝</td></tr>';
  if (!FEATURES.showPrices) return renderShopNoPrices(L, tb);
  for (const r of L.rows) {
    const tr = document.createElement('tr'); tr.dataset.type = r.type; tr.className = r.pending ? 'pending-row' : '';
    const ref = fieldOf(r.type, 'price');
    const ph = ref.pending ? '待确认' : `${(+flowerData().flowers[r.type].price.perStemMin).toFixed(2)}–${(+flowerData().flowers[r.type].price.perStemMax).toFixed(2)}`;
    const sub = r.pending ? '<span class="pending">—</span>' : (Math.abs(r.subMin - r.subMax) < 1e-9 ? `¥${r.subMin.toFixed(2)}` : `¥${r.subMin.toFixed(2)}–${r.subMax.toFixed(2)}`);
    const se = fieldOf(r.type, 'season'), vl = fieldOf(r.type, 'vaseLife');
    const val = f => f.pending ? '待确认' : (Array.isArray(f.value) ? f.value[0] : f.value);
    tr.innerHTML = `<td><button class="link info-link" data-info="${r.type}" title="花材信息">${PLANTS[r.type].name} ⓘ</button></td><td class="num count-cell">${r.count}</td>`
      + `<td><input class="price-in" type="text" inputmode="decimal" aria-label="${PLANTS[r.type].name} 单价" placeholder="${ph}" value="${ov[r.type] ?? ''}" />${r.from === 'override' ? '<small class="ov">自填</small>' : r.pending ? '<small class="pending">—</small>' : '<small>参考价</small>'}</td>`
      + `<td class="num sub">${sub}</td>`
      + `<td class="season-mobile${se.pending ? ' is-pending' : ''}" data-label="季节">${se.pending ? '<span class="pending">—</span>' : val(se)}</td>`
      + `<td class="vase-mobile${vl.pending ? ' is-pending' : ''}" data-label="瓶插">${vl.pending ? '<span class="pending">—</span>' : val(vl)}</td>`;
    tb.appendChild(tr);
  }
  tb.querySelectorAll('.info-link').forEach(b => { b.onclick = () => openInfo(b.dataset.info); });
  tb.querySelectorAll('.price-in').forEach(inp => {
    inp.onchange = () => { setOverride(inp.closest('tr').dataset.type, inp.value.trim()); renderShop(); updateShopMini(); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
  });
  $('#shop-total').textContent = totalText(L);
  $('#shop-note').textContent = L.rows.length ? totalNote(L) : '';
  return L;
}
/** 价格功能关闭：花材 / 枝数 / 上市季节 / 瓶插天数（处理要点在信息卡），不显示任何价格、小计、合计与自填单价 */
function renderShopNoPrices(L, tb) {
  const cell = f => (f.pending ? '<span class="pending">—</span>' : (Array.isArray(f.value) ? f.value[0] : f.value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`));
  for (const r of L.rows) {
    const tr = document.createElement('tr'); tr.dataset.type = r.type;
    const se = fieldOf(r.type, 'season'), vl = fieldOf(r.type, 'vaseLife');
    tr.innerHTML = `<td><button class="link info-link" data-info="${r.type}" title="花材信息与处理要点">${PLANTS[r.type].name} ⓘ</button></td><td class="num count-cell">${r.count}</td>`
      + `<td class="season-mobile${se.pending ? ' is-pending' : ''}" data-label="季节">${cell(se)}</td><td class="vase-mobile${vl.pending ? ' is-pending' : ''}" data-label="瓶插">${cell(vl)}</td>`;
    tb.appendChild(tr);
  }
  tb.querySelectorAll('.info-link').forEach(b => { b.onclick = () => openInfo(b.dataset.info); });
  $('#shop-total').textContent = ''; $('#shop-note').textContent = '';
  return L;
}
/** 价格开关对静态界面的影响（表头、合计行、价格说明、栏目提示） */
function applyPriceFlag() {
  const on = FEATURES.showPrices;
  document.body.classList.toggle('no-prices', !on);
  $('#shop-table thead').innerHTML = on ? '<tr><th>花材</th><th>枝数</th><th>单价（元/枝）</th><th>小计</th></tr>' : '<tr><th>花材</th><th>枝数</th><th>上市季节</th><th>瓶插天数</th></tr>';
  const hint = $('#shop-sec-hint'); if (hint) hint.textContent = on ? '真实花材对照 · 斗南参考价' : '真实花材对照 · 季节 / 瓶插 / 处理要点';
}
applyPriceFlag();
export function openShop(trigger) {
  const trig = trigger instanceof Element ? trigger : (trigger?.currentTarget instanceof Element ? trigger.currentTarget : $('#btn-shop'));
  openModal($('#shop-modal'), trig);
  renderShop();
}
$('#btn-shop').onclick = (e) => openShop(e.currentTarget);
$('#btn-shop2').onclick = (e) => openShop(e.currentTarget);
$('#shop-close').onclick = () => closeModal($('#shop-modal'));
export function shopText() { return shoppingText(currentList(), { vessel: vesselLabel() }); }
export function shopPNG() {
  let photo = null;
  if (app.state.stems.length) { try { photo = renderImage(480, 600, { ss: 1.5, frame: true, canvasOut: true }); } catch (e) { console.warn('作品缩略图生成失败', e); } }
  return shoppingPNG(currentList(), { photo, vessel: vesselLabel() }).toDataURL('image/png');
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ } ta.remove(); return ok;
  }
}
$('#shop-png').onclick = () => { const url = shopPNG(); download(url, `自由兰采购清单-${stamp()}.png`); toast('已导出采购清单图片'); };
$('#shop-copy').onclick = async () => { const ok = await copyText(shopText()); toast(ok ? '已复制采购清单文字' : '复制失败，请改用「下载 .txt」'); };
$('#shop-txt').onclick = () => { const url = URL.createObjectURL(new Blob(['\ufeff' + shopText()], { type: 'text/plain;charset=utf-8' })); download(url, `自由兰采购清单-${stamp()}.txt`); setTimeout(() => URL.revokeObjectURL(url), 2000); toast('已下载 .txt'); };
// 占位：不联网、不下单、不支付
$('#shop-studio').onclick = (e) => openModal($('#studio-modal'), e.currentTarget);
$('#studio-close').onclick = $('#studio-ok').onclick = () => closeModal($('#studio-modal'));
Promise.all([loadFlowerData(), loadCareCopy()]).then(() => { updateShopMini(); const s = selected(); if (s) { $('#sel-info').dataset.type = ''; renderSelInfo(s); } });
export { flowerData, fieldOf, setOverride };

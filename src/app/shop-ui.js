// Flower information card and the stem tally used by the intent card.
import { PLANTS } from '../plants.js';
import { loadFlowerData, loadCareCopy, flowerData, fieldOf, infoHTML, shoppingList } from '../shop.js';
import { $ } from './util.js';
import { FEATURES } from '../features.js';
import { app, selected } from './store.js';
import { openModal, closeModal } from './modal.js';

export function openInfo(type, trigger) {
  $('#info-body').innerHTML = infoHTML(type, PLANTS);
  const modal = $('#info-modal');
  if (modal) modal.dataset.type = type;
  openModal(modal, trigger);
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
// Shared flower/count computation for the intent card.
export const currentList = () => shoppingList(app.state.stems, PLANTS);
Promise.all([loadFlowerData(), loadCareCopy()]).then(() => {
  const s = selected();
  if (s) { $('#sel-info').dataset.type = ''; renderSelInfo(s); }
});
export { flowerData, fieldOf };

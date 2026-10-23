// 作品持久化：本机保存 / 打开 / 删除，导入 / 导出 JSON
import { VESSELS } from '../vessels.js';
import { PLANTS } from '../plants.js';
import { TEMPLATES } from '../templates.js';
import { $, toast, escapeHtml, download, stamp } from './util.js';
import { settings } from './settings.js';
import { app } from './store.js';
import { LIGHTS, applyLight, setView, activeLight } from './renderer.js';
import { record } from './history.js';
import { sync } from './sync.js';
import { setTemplate } from './practice.js';
import { renderImage } from './exporter.js';
import { validateWork as validate, workKey, removeWork } from './workformat.js';
import { openModal, closeModal } from './modal.js';

let confirmIdCounter = 0;
export function confirmDialog(message, { okText = '删除', cancelText = '取消', triggerEl = null } = {}) {
  if (typeof document === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => {
    const dialogId = `confirm-dlg-${++confirmIdCounter}`;
    const titleId = `${dialogId}-title`;

    const modalEl = document.createElement('div');
    modalEl.className = 'modal hidden';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-labelledby', titleId);

    const card = document.createElement('div');
    card.className = 'modal-card';
    card.style.maxWidth = '360px';

    const head = document.createElement('div');
    head.className = 'modal-head';
    const title = document.createElement('b');
    title.id = titleId;
    title.textContent = '确认';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'x';
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.textContent = '×';

    head.appendChild(title);
    head.appendChild(closeBtn);

    const p = document.createElement('p');
    p.style.margin = '10px 0 16px';
    p.style.fontSize = '13px';
    p.style.lineHeight = '1.5';
    p.textContent = message;

    const row = document.createElement('div');
    row.className = 'row';
    row.style.justifyContent = 'flex-end';
    row.style.gap = '8px';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = cancelText;

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn primary danger';
    okBtn.textContent = okText;

    row.appendChild(cancelBtn);
    row.appendChild(okBtn);

    card.appendChild(head);
    card.appendChild(p);
    card.appendChild(row);
    modalEl.appendChild(card);
    document.body.appendChild(modalEl);

    let settled = false;
    const cleanup = () => {
      setTimeout(() => {
        if (modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
      }, 0);
    };

    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
      closeModal(modalEl);
      cleanup();
    };

    okBtn.onclick = () => finish(true);
    cancelBtn.onclick = () => finish(false);
    closeBtn.onclick = () => finish(false);

    openModal(modalEl, triggerEl, {
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
          cleanup();
        }
      },
    });
  });
}

const WORKS_KEY = 'zhujian.works.v2';
export const loadWorks = () => { try { const l = JSON.parse(localStorage.getItem(WORKS_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
export function workData(name) {
  // v3：每枝增加 bend（弯度 °），作品增加 water（水位 0–1）；读取时兼容 v2（无这两个字段 → 弯度 0、水位 60%）
  const st = app.state;
  return { app: 'zhujian-ikebana', version: 3, name: name || '未命名作品', savedAt: new Date().toISOString(), vessel: st.vessel, ...(st.glaze ? { glaze: st.glaze } : {}), stems: JSON.parse(JSON.stringify(st.stems)).map(s => ({ ...s, bend: s.bend || 0 })), water: st.water ?? 0.6, template: app.practice.tpl || null, light: activeLight() };
}
export const validateWork = d => validate(d, { vessels: VESSELS, plants: PLANTS, templates: TEMPLATES, lights: LIGHTS });
export function loadWork(d) {
  const w = validateWork(d);
  record();
  app.state = { vessel: w.vessel, stems: w.stems, water: w.water, ...(w.glaze ? { glaze: w.glaze } : {}) };
  app.nextId = w.stems.length + 1; app.selectedId = null;
  sync();
  setTemplate(w.template);
  if (w.light) applyLight(w.light);
  setView('front');
  if (w.name) $('#work-name').value = w.name;
  return w;
}
export function renderWorks() {
  const list = loadWorks(), el = $('#works-list');
  el.innerHTML = list.length ? '' : '<li class="empty"><span class="empty-icon" aria-hidden="true">✿</span><span>还没有作品。搭好一瓶后点「保存作品」，就会出现在这里。</span></li>';
  for (const w of list) {
    const li = document.createElement('li');
    const d = new Date(w.savedAt);
    li.innerHTML = `<img src="${w.thumb || ''}" alt=""/><div class="meta"><div>${escapeHtml(w.name)}</div><small>${d.toLocaleDateString('zh-CN')} ${d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} · ${w.stems.length} 枝</small></div><button data-a="load">打开</button><button data-a="del" aria-label="删除作品 ${escapeHtml(w.name)}">删除</button>`;
    li.querySelector('[data-a=load]').onclick = () => { loadWork(w); toast(`已打开「${w.name}」`); };
    li.querySelector('[data-a=del]').onclick = async (e) => {
      const ok = await confirmDialog(`删除「${w.name}」？`, { triggerEl: e.currentTarget });
      if (!ok) return;
      deleteWork(workKey(w));
    };
    el.appendChild(li);
  }
}
/** v3.0-C′：按作品 id（旧数据用 savedAt + 名称）删除，不再用渲染时的下标 */
export function deleteWork(key) {
  const r = removeWork(loadWorks(), key);
  if (r.removed) { try { localStorage.setItem(WORKS_KEY, JSON.stringify(r.list)); } catch { toast('存储失败'); } }
  else toast('该作品已不存在（可能在其他标签页里删除了）');
  renderWorks();
  return r.removed;
}
export function saveWork(name) {
  name = (name || $('#work-name').value || '').trim() || `作品 ${new Date().toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  const d = workData(name);
  d.id = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  d.thumb = renderImage(120, 150, { ss: 1.5, type: 'image/jpeg', quality: 0.8, frame: true });
  const list = loadWorks();
  const idx = list.findIndex(w => w.name === name);
  if (idx >= 0) list.splice(idx, 1);
  list.unshift(d);
  try { localStorage.setItem(WORKS_KEY, JSON.stringify(list.slice(0, 40))); } catch { toast('存储空间不足，保存失败'); return; }
  renderWorks();
  toast(`已保存「${name}」`);
  return d;
}
$('#btn-save').onclick = () => saveWork();
export function exportJSON() {
  const d = workData($('#work-name').value.trim());
  const json = JSON.stringify(d, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  download(url, `自由兰插花-${stamp()}.json`);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return json;
}
$('#btn-export').onclick = exportJSON;
$('#file-import').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const w = loadWork(JSON.parse(await f.text())); toast(`已导入 ${w.stems.length} 枝`); } catch (err) { toast('导入失败：' + err.message); }
  e.target.value = '';
};

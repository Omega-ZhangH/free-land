// v3.1 花头面板（agent bc-9b0f5279 的 head-style-panel）接入宿主：
// 花头大小 → stem.headScale（0.5–2，默认 1 不写入）；花色 → 沿用 stem.color（#hex，或调色板预设 id，如双色 'bicolour'）。
// 拖动只预览（beginPending），松手记一步撤销（commitPending）；拖出去又拖回来不留空撤销（cancelPending）。
import { PLANTS } from '../plants.js';
import { $ } from './util.js';
import { stemById, hooks } from './store.js';
import { beginPending, commitPending, cancelPending } from './history.js';
import { createHeadStylePanel } from './head-style-panel.js';
import { patchesEqual } from './head-style-logic.js';
import { headScaleOf } from './solver.js';

/** 每个花材的花色预设：有调色板（多色玫瑰 / 多头玫瑰）用调色板 id；否则用 colors + colorNames */
export function headPresetsOf(type) {
  const p = PLANTS[type];
  if (!p) return [];
  if (Array.isArray(p.palette) && p.palette.length) {
    return p.palette.map((c, i) => ({ id: c.id, label: c.name, color: c.color2 ? [c.color, c.color2] : c.color, ...(i === 0 ? { default: true } : {}) }));
  }
  if (p.fixedColor) return [{ id: 'c0', label: `${p.colorNames?.[0] || '原色'}（品种固定花色）`, color: p.colors[0].toLowerCase(), default: true }];
  return (p.colors || []).map((c, i) => ({ id: `c${i}`, label: p.colorNames?.[i] || `色${i + 1}`, color: c.toLowerCase(), ...(i === 0 ? { default: true } : {}) }));
}
/** stem.color → 面板的 headColor（预设 id 或自定义 #hex） */
export function headColorOfStem(s) {
  const list = headPresetsOf(s.type);
  const c = (s.color || PLANTS[s.type]?.colors?.[0] || '').toLowerCase();
  const hit = list.find(p => p.id.toLowerCase() === c) || list.find(p => !Array.isArray(p.color) && p.color.toLowerCase() === c);
  return hit ? hit.id : c;
}
/** 面板的 headColor → stem.color：调色板 id 原样保存（双色需构建时处理），单色预设保存为 #hex */
export function stemColorOf(type, headColor) {
  const p = PLANTS[type];
  const hit = headPresetsOf(type).find(x => x.id === headColor);
  if (!hit) return /^#[0-9a-f]{6}$/i.test(headColor || '') ? headColor.toLowerCase() : p.colors[0];
  if (Array.isArray(hit.color)) return hit.id;
  return hit.color;
}
const viewOf = s => ({ id: s.id, type: s.type, name: PLANTS[s.type]?.name || '', headScale: headScaleOf(s), headColor: headColorOfStem(s) });

let panel = null, shownId = null;
function apply(s, patch) {
  if (patch.headScale != null) { const v = Math.round(Math.min(2, Math.max(0.5, +patch.headScale)) * 20) / 20; if (v === 1) delete s.headScale; else s.headScale = v; }
  // P2-6：品种固定花色的花材忽略改色（品种名与颜色必须对得上）
  if (patch.headColor != null && !PLANTS[s.type]?.fixedColor) s.color = stemColorOf(s.type, patch.headColor);
}
export function initHeadPanel() {
  const host = $('#head-host');
  if (!host || panel) return;
  panel = createHeadStylePanel({
    container: host,
    getPresets: headPresetsOf,
    onPreview(id, patch) { const s = stemById(id); if (!s) return; beginPending(); apply(s, patch); hooks.sync(); },
    onCommit(id, before, after) { if (patchesEqual(before, after)) { cancelPending(); return; } commitPending(); },
  });
}
/** updatePanel 里调用：选中变化 / 撤销重做后把控件拨回 */
export function updateHeadPanel(s) {
  if (!panel) initHeadPanel();
  if (!panel) return;
  if (!s) { if (shownId != null) panel.hide(); shownId = null; return; }
  if (s.id !== shownId) { panel.show(viewOf(s)); shownId = s.id; } else panel.refresh(viewOf(s));
}
export const headPanel = () => panel;

// 首次选中花枝时的手势提示（可关闭；关闭后记在 localStorage，不再出现）
import { stageEl } from './renderer.js';
const KEY = 'fl.gestureHint.v1';
let el = null;
const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export function hideGestureHint() {
  try { localStorage.setItem(KEY, '1'); } catch { /* 隐私模式 */ }
  el?.remove(); el = null;
}
export function showGestureHint() {
  if (el || seen() || new URLSearchParams(location.search).has('nohint')) return;
  el = document.createElement('div');
  el.id = 'gesture-hint';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span>拖花头调角度 · 拖底部换位置 · 上下拖茎调高度 · 双指捏合调弯曲 · 双指旋转调朝向</span><small>桌面：滚轮调高度 · Alt+滚轮调弯曲 · Shift+拖转朝向</small><button type="button" aria-label="关闭提示">×</button>';
  el.querySelector('button').addEventListener('click', e => { e.stopPropagation(); hideGestureHint(); });
  stageEl.appendChild(el);
}

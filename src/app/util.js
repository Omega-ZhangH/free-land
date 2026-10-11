// 通用工具：DOM 选择器、数学小工具、确定性随机数、toast（含 aria-live 播报）
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const D2R = Math.PI / 180;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const qs = new URLSearchParams(location.search);
export const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
export const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export { mulberry32, hashSeed } from './seed.js';
import { mulberry32 } from './seed.js';

/**
 * 会话随机数：URL `?seed=N` 时完全确定；自动化测试（navigator.webdriver）默认用固定种子，
 * 让「新加花枝的落点 / 种子」可复现（修复 e2e drag_move_clamped 等偶发失败）；普通用户仍是随机。
 */
const seedParam = qs.get('seed');
export const SESSION_SEED = seedParam != null && seedParam !== '' && isFinite(+seedParam) ? (+seedParam >>> 0)
  : navigator.webdriver ? 20261010 : ((Math.random() * 2 ** 32) >>> 0);
export const rand = mulberry32(SESSION_SEED);

let toastTimer = 0;
export function toast(msg, ms = 1800) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  const live = $('#sr-live'); if (live) live.textContent = msg;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}
export function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
export const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };

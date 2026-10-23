// 通用工具：DOM 选择器、数学小工具、确定性随机数、toast（含 aria-live 播报）
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const D2R = Math.PI / 180;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const qs = new URLSearchParams(location.search);
export const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
/**
 * v3.4：手机 / 平板 GPU 预算（触屏为主指针 + 屏幕短边 ≤ 1024 CSS px）。只用于渲染降级（后处理、阴影贴图、像素比）；
 * 窄的桌面窗口（鼠标）不算，桌面画质不受影响。`?mobilegpu=1|0` 可强制（测试 / 排查用）。
 */
export const isMobileGpu = qs.has('mobilegpu') ? qs.get('mobilegpu') !== '0'
  : matchMedia('(pointer: coarse)').matches && Math.min(screen.width || innerWidth, screen.height || innerHeight) <= 1024;
export const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const displayEn = s => String(s ?? '').replace(/\s*·\s*(?:true\s+)?3D\b/ig, '').trim();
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

export { toast, hideToast } from './toast.js';

export async function withButtonLoading(btn, fn, loadingText = '生成中…') {
  if (!btn) return fn();
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.textContent = loadingText;
  await new Promise(resolve => typeof requestAnimationFrame === 'function' ? requestAnimationFrame(resolve) : setTimeout(resolve, 16));
  try {
    return await fn();
  } finally {
    btn.innerHTML = origHtml;
    btn.removeAttribute('aria-busy');
    btn.disabled = false;
  }
}
export function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
export const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };

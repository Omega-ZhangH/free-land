// 设置持久化（v3.0-C′：损坏的 localStorage 不再导致启动崩溃）
export const SETTINGS_KEY = 'zhujian.settings.v2';
export const DEFAULT_SETTINGS = Object.freeze({ light: 'morning', wind: false, shadow: true, quality: null });
const QUALITIES = ['high', 'medium', 'low'];

/** 解析设置 JSON：失败或类型不对时回退默认值。返回 { ok, value }（纯函数，Node 可测） */
export function parseSettings(raw) {
  const value = { ...DEFAULT_SETTINGS };
  if (raw == null || raw === '') return { ok: true, value };
  let d;
  try { d = JSON.parse(raw); } catch { return { ok: false, value }; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, value };
  if (typeof d.light === 'string') value.light = d.light;
  if (typeof d.wind === 'boolean') value.wind = d.wind;
  if (typeof d.shadow === 'boolean') value.shadow = d.shadow;
  if (QUALITIES.includes(d.quality)) value.quality = d.quality;
  return { ok: true, value };
}
/** 从 storage 读取；解析失败时清除坏键并回退默认值 */
export function loadSettings(storage) {
  let raw = null;
  try { raw = storage?.getItem(SETTINGS_KEY); } catch { /* 隐私模式等：当作没有设置 */ }
  const r = parseSettings(raw);
  if (!r.ok) { try { storage?.removeItem(SETTINGS_KEY); } catch { /* ignore */ } console.info('设置数据损坏，已恢复默认设置'); }
  return r.value;
}
export const settings = loadSettings(typeof localStorage !== 'undefined' ? localStorage : null);
export function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 配额 / 隐私模式 */ } }

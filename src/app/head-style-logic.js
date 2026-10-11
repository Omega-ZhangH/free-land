// 花头大小 / 花色的纯逻辑：钳制、预设、一次拖动一次提交。不碰 DOM，也不保留全局状态。

export const HEAD_SCALE_MIN = 0.5;
export const HEAD_SCALE_MAX = 2;
export const HEAD_SCALE_STEP = 0.05;
export const HEAD_SCALE_DEFAULT = 1;

const PCT_MIN = 50;
const PCT_MAX = 200;
const PCT_STEP = 5;

/** 把任意输入收成 0.5–2，步进 0.05（也就是 5%）。非法值回到 100%。 */
export function clampHeadScale(value) {
  if (value == null || value === '') return HEAD_SCALE_DEFAULT;
  const n = Number(value);
  if (!Number.isFinite(n)) return HEAD_SCALE_DEFAULT;
  let pct = Math.round(n * 100);
  pct = Math.round(pct / PCT_STEP) * PCT_STEP;
  pct = Math.min(PCT_MAX, Math.max(PCT_MIN, pct));
  return pct / 100;
}

/** 0.5–2 → 50–200 的整数百分比。 */
export function scaleToPercent(scale) {
  return Math.round(clampHeadScale(scale) * 100);
}

/** 百分比（滑块的 value）→ 0.5–2。 */
export function percentToScale(percent) {
  if (percent == null || percent === '') return HEAD_SCALE_DEFAULT;
  const n = Number(percent);
  if (!Number.isFinite(n)) return HEAD_SCALE_DEFAULT;
  let pct = Math.round(n / PCT_STEP) * PCT_STEP;
  pct = Math.min(PCT_MAX, Math.max(PCT_MIN, pct));
  return pct / 100;
}

export function patchesEqual(a, b) {
  if (!a || !b) return false;
  return a.headScale === b.headScale && String(a.headColor ?? '') === String(b.headColor ?? '');
}

/** #RGB / #RRGGBB → 小写 #rrggbb；对不上返回 null。 */
export function normalizeHex(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  const short = /^#?([0-9a-fA-F]{3})$/.exec(s);
  if (short) {
    const h = short[1];
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase();
  }
  const full = /^#?([0-9a-fA-F]{6})$/.exec(s);
  return full ? `#${full[1].toLowerCase()}` : null;
}

function asHexList(raw) {
  if (!raw || typeof raw !== 'object') return [];
  const src = Array.isArray(raw.color)
    ? raw.color
    : raw.hex2
      ? [raw.color ?? raw.hex, raw.hex2]
      : [raw.color ?? raw.hex];
  return src.map(normalizeHex).filter(Boolean).slice(0, 2);
}

/**
 * 预设：{ id, label, color: '#rrggbb' | ['#rrggbb', '#rrggbb'], default? }
 * 缺 id 时用主色；没有任何 default 时第一项视为默认。重复 id 丢掉。
 */
export function normalizePresets(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const label = String(raw.label ?? raw.name ?? '').trim();
    const hexes = asHexList(raw);
    if (!label || !hexes.length) continue;
    const id = String(raw.id ?? hexes[0]).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      label,
      color: hexes.length > 1 ? hexes : hexes[0],
      default: !!raw.default,
    });
  }
  if (out.length && !out.some((p) => p.default)) out[0] = { ...out[0], default: true };
  return out;
}

export function defaultPreset(presets) {
  if (!Array.isArray(presets) || !presets.length) return null;
  return presets.find((p) => p.default) || presets[0];
}

export function findPreset(presets, headColor) {
  if (headColor == null || headColor === '' || !Array.isArray(presets)) return null;
  const key = String(headColor);
  const byId = presets.find((p) => p.id === key);
  if (byId) return byId;
  const hex = normalizeHex(key);
  if (!hex) return null;
  return presets.find((p) => !Array.isArray(p.color) && p.color === hex) || null;
}

/**
 * 写入补丁的花色：预设 id，或自定义的小写 #rrggbb。
 * 空值 / 无法识别的值回到该花材的默认预设。
 * 与某个单色预设 hex 相同的自定义色，收回成那个预设的 id。
 */
export function canonicalHeadColor(presets, value) {
  const list = Array.isArray(presets) ? presets : [];
  const fallback = defaultPreset(list)?.id ?? null;
  if (value == null || value === '') return fallback;
  const byId = list.find((p) => p.id === String(value));
  if (byId) return byId.id;
  const hex = normalizeHex(String(value));
  if (!hex) return fallback;
  const byHex = list.find((p) => !Array.isArray(p.color) && p.color === hex);
  return byHex ? byHex.id : hex;
}

/** 用来画色点 / 花头的颜色。双色预设返回 [主色, 副色]。 */
export function colorValue(presets, headColor) {
  const id = canonicalHeadColor(presets, headColor);
  const preset = Array.isArray(presets) ? presets.find((p) => p.id === id) : null;
  if (preset) return preset.color;
  return id || '#cccccc';
}

export function primaryHex(color) {
  const c = Array.isArray(color) ? color[0] : color;
  return normalizeHex(c) || '#cccccc';
}

export function isCustomColor(presets, headColor) {
  if (headColor == null || headColor === '') return false;
  if (findPreset(presets, headColor)) return false;
  return !!normalizeHex(String(headColor));
}

/** 面板对外的补丁。headScale 已钳制，headColor 已收成 id 或 #hex。 */
export function stylePatchFromStem(stem, presets) {
  const list = Array.isArray(presets) ? presets : [];
  return {
    headScale: clampHeadScale(stem?.headScale ?? HEAD_SCALE_DEFAULT),
    headColor: canonicalHeadColor(list, stem?.headColor),
  };
}

/**
 * 一次连续手势（拖动滑块、拖动取色器）。
 * preview 可以调用很多次；commit 只成功一次，之后 preview / commit 都返回 null。
 * 数值没变时仍然返回 { before, after, changed: false }，方便宿主清掉 pending 快照。
 */
export function createGesture(before) {
  const start = {
    headScale: before.headScale,
    headColor: before.headColor,
  };
  let current = { ...start };
  let committed = false;
  let previewCount = 0;
  return {
    get before() { return { ...start }; },
    get current() { return { ...current }; },
    get previewCount() { return previewCount; },
    get committed() { return committed; },
    preview(patch) {
      if (committed || !patch) return null;
      current = {
        headScale: patch.headScale != null ? clampHeadScale(patch.headScale) : current.headScale,
        headColor: patch.headColor !== undefined ? patch.headColor : current.headColor,
      };
      previewCount += 1;
      return { ...current };
    },
    commit() {
      if (committed) return null;
      committed = true;
      const after = { ...current };
      return { before: { ...start }, after, changed: !patchesEqual(start, after) };
    },
  };
}
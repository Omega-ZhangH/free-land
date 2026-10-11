// 花头样式面板：选中一枝花之后调节花头大小与花色。
// 无框架、无全局状态。拖动只预览，松手（或销毁未结束的手势）才 onCommit 一次。
//
// createHeadStylePanel({ container, getPresets, onPreview, onCommit })
//   → { show(stem), hide(), refresh(stem), destroy() }
// 补丁：{ headScale, headColor }

import {
  clampHeadScale,
  percentToScale,
  scaleToPercent,
  patchesEqual,
  normalizePresets,
  stylePatchFromStem,
  canonicalHeadColor,
  colorValue,
  primaryHex,
  isCustomColor,
  defaultPreset,
  createGesture,
} from './head-style-logic.js';

const SCALE_DEFAULT = 1;

export function createHeadStylePanel(options = {}) {
  const container = options.container;
  if (!container || typeof container.appendChild !== 'function') {
    throw new Error('createHeadStylePanel: 需要 container');
  }
  const presetsOf = typeof options.getPresets === 'function' ? options.getPresets : () => [];
  const onPreview = typeof options.onPreview === 'function' ? options.onPreview : () => {};
  const onCommit = typeof options.onCommit === 'function' ? options.onCommit : () => {};

  let destroyed = false;
  let view = null;
  let presets = [];
  let gesture = null;
  let gestureSource = null;
  let presetKey = '';
  let lastPreview = null;

  const root = document.createElement('div');
  root.className = 'head-style-root';
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', '花头样式');

  const uid = `hs-${Math.random().toString(36).slice(2, 8)}`;
  root.innerHTML = `
    <button type="button" class="sheet-handle" data-part="handle" aria-expanded="true" aria-label="展开或收起花头面板"><span></span></button>
    <nav class="panel-nav" aria-label="花头面板">
      <button type="button" class="active" data-part="tab" aria-current="page">花头</button>
    </nav>
    <section class="sec head-style-sec" aria-labelledby="${uid}-title">
      <div class="sec-title" id="${uid}-title">
        <span class="num">花</span> 花头
        <small class="hint" data-part="name">未选中花枝</small>
      </div>
      <div class="sel-hint" data-part="empty">
        <b>先点一枝花，再调花头</b>
        <span>选中花枝后，可以改花头大小和花色。拖动滑块时实时预览，松手后只记入一步撤销。</span>
      </div>
      <div data-part="body" class="hidden">
        <div class="height-card head-card">
          <div class="hc-head">
            <label for="${uid}-scale"><b>花头大小</b></label>
            <small>相对默认</small>
            <span class="hc-val" data-part="readout" aria-hidden="true">100%</span>
          </div>
          <div class="hc-row">
            <button type="button" class="btn step" data-part="minus" aria-label="花头缩小 5%">−</button>
            <input type="range" id="${uid}-scale" data-part="slider" min="50" max="200" step="5" value="100" aria-label="花头大小（%）" aria-valuemin="50" aria-valuemax="200" aria-valuetext="100%" />
            <button type="button" class="btn step" data-part="plus" aria-label="花头放大 5%">+</button>
          </div>
          <div class="hc-sub">
            <span>50%</span>
            <button type="button" class="btn" data-part="reset">重置</button>
            <span>200%</span>
          </div>
        </div>
        <div class="head-color">
          <div class="color-label" id="${uid}-color">花色</div>
          <div class="head-swatches" role="radiogroup" aria-labelledby="${uid}-color" data-part="swatches"></div>
          <div class="head-color-actions">
            <label class="custom-color" data-part="custom">
              <span>自定义</span>
              <input type="color" data-part="picker" value="#c23b3b" aria-label="自定义花色" />
            </label>
            <button type="button" class="btn" data-part="restore">恢复默认</button>
          </div>
        </div>
        <p class="tip">拖动时实时预览，松手后记入一步撤销。</p>
      </div>
    </section>
    <div class="sr-only" data-part="live" aria-live="polite" aria-atomic="true"></div>
  `;
  container.appendChild(root);

  const $ = (part) => root.querySelector(`[data-part="${part}"]`);
  const handle = $('handle');
  const tab = $('tab');
  const nameEl = $('name');
  const emptyEl = $('empty');
  const bodyEl = $('body');
  const readout = $('readout');
  const slider = $('slider');
  const minus = $('minus');
  const plus = $('plus');
  const resetBtn = $('reset');
  const swatches = $('swatches');
  const picker = $('picker');
  const customLabel = $('custom');
  const restoreBtn = $('restore');
  const live = $('live');

  function patchOf() {
    return stylePatchFromStem(view, presets);
  }

  function loadPresets(type) {
    let raw = [];
    try { raw = presetsOf(type) || []; } catch { raw = []; }
    presets = normalizePresets(raw);
  }

  function swatchBackground(color) {
    if (Array.isArray(color) && color.length > 1) {
      return `linear-gradient(135deg, ${color[0]} 50%, ${color[1]} 50%)`;
    }
    return Array.isArray(color) ? color[0] : color;
  }

  function buildSwatches() {
    swatches.replaceChildren();
    presets.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'head-swatch';
      b.setAttribute('role', 'radio');
      b.dataset.color = p.id;
      b.setAttribute('aria-label', p.label);
      b.title = p.label;
      b.tabIndex = -1;
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = swatchBackground(p.color);
      dot.setAttribute('aria-hidden', 'true');
      const lab = document.createElement('span');
      lab.className = 'lab';
      lab.textContent = p.label;
      b.append(dot, lab);
      b.addEventListener('click', () => selectColor(p.id));
      swatches.appendChild(b);
    });
  }

  function updateSwatchActive(headColor) {
    const id = canonicalHeadColor(presets, headColor);
    const custom = isCustomColor(presets, headColor);
    const buttons = [...swatches.querySelectorAll('.head-swatch')];
    let any = false;
    buttons.forEach((b) => {
      const on = !custom && b.dataset.color === id;
      if (on) any = true;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    if (!any && buttons[0]) buttons[0].tabIndex = 0;
    customLabel.classList.toggle('is-active', custom);
  }

  function paint(opts = {}) {
    const empty = !view;
    emptyEl.classList.toggle('hidden', !empty);
    bodyEl.classList.toggle('hidden', empty);
    nameEl.textContent = view ? (view.name || '已选花枝') : '未选中花枝';
    if (!view) return;
    const patch = patchOf();
    const pct = scaleToPercent(patch.headScale);
    readout.textContent = `${pct}%`;
    slider.setAttribute('aria-valuetext', `${pct}%`);
    slider.setAttribute('aria-valuenow', String(pct));
    if (!opts.holdSlider) slider.value = String(pct);
    if (!opts.holdPicker) {
      const hex = primaryHex(colorValue(presets, patch.headColor));
      if (/^#[0-9a-f]{6}$/.test(hex)) picker.value = hex;
    }
    minus.disabled = patch.headScale <= 0.5;
    plus.disabled = patch.headScale >= 2;
    resetBtn.disabled = patch.headScale === SCALE_DEFAULT;
    const def = defaultPreset(presets);
    restoreBtn.disabled = !def || patch.headColor === def.id;
    const key = JSON.stringify(presets);
    if (key !== presetKey) {
      presetKey = key;
      buildSwatches();
    }
    updateSwatchActive(patch.headColor);
  }

  function announce(patch) {
    const preset = presets.find((p) => p.id === patch.headColor);
    const colorName = preset ? preset.label : (patch.headColor ? '自定义' : '默认');
    live.textContent = `花头大小 ${scaleToPercent(patch.headScale)}%，花色 ${colorName}`;
  }

  function openGesture(source) {
    if (gesture && gestureSource !== source) closeGesture(true);
    if (!gesture) {
      gesture = createGesture(patchOf());
      gestureSource = source;
      lastPreview = null;
    }
    return gesture;
  }

  function emitPreview(patch) {
    lastPreview = { headScale: patch.headScale, headColor: patch.headColor };
    onPreview(view.id, lastPreview);
  }

  /** 结束当前手势。每个手势最多 onCommit 一次；末值若还没预览过，会先补一次 onPreview。 */
  function closeGesture(emit) {
    if (!gesture) return null;
    if (view) {
      if (gestureSource === 'slider') gesture.preview({ headScale: percentToScale(slider.value) });
      else if (gestureSource === 'color') gesture.preview({ headColor: canonicalHeadColor(presets, picker.value) });
    }
    const result = gesture.commit();
    gesture = null;
    gestureSource = null;
    if (!result || !view) return null;
    view.headScale = result.after.headScale;
    view.headColor = result.after.headColor;
    if (emit) {
      if (!lastPreview || !patchesEqual(lastPreview, result.after)) emitPreview(result.after);
      onCommit(view.id, result.before, result.after);
      if (result.changed) announce(result.after);
      lastPreview = null;
    }
    return result;
  }

  function applyDiscrete(next) {
    if (destroyed || !view) return;
    closeGesture(true);
    const before = patchOf();
    const after = {
      headScale: clampHeadScale(next.headScale),
      headColor: canonicalHeadColor(presets, next.headColor),
    };
    if (patchesEqual(before, after)) return;
    view.headScale = after.headScale;
    view.headColor = after.headColor;
    paint();
    onPreview(view.id, after);
    onCommit(view.id, before, after);
    announce(after);
  }

  function selectColor(id) {
    if (destroyed || !view) return;
    applyDiscrete({ ...patchOf(), headColor: id });
  }

  function stepScale(deltaPct) {
    if (destroyed || !view) return;
    const before = patchOf();
    applyDiscrete({ ...before, headScale: percentToScale(scaleToPercent(before.headScale) + deltaPct) });
  }

  function onSliderInput() {
    if (destroyed || !view) return;
    const g = openGesture('slider');
    const next = g.preview({ headScale: percentToScale(slider.value) });
    if (!next) return;
    view.headScale = next.headScale;
    view.headColor = next.headColor;
    paint({ holdSlider: true });
    emitPreview(next);
  }

  function onSliderFinish() {
    if (destroyed || gestureSource !== 'slider') return;
    closeGesture(true);
    paint();
  }

  function onPickerInput() {
    if (destroyed || !view) return;
    const g = openGesture('color');
    const next = g.preview({ headColor: canonicalHeadColor(presets, picker.value) });
    if (!next) return;
    view.headScale = next.headScale;
    view.headColor = next.headColor;
    paint({ holdPicker: true });
    emitPreview(next);
  }

  function onPickerFinish() {
    if (destroyed || gestureSource !== 'color') return;
    closeGesture(true);
    paint();
  }

  function onSwatchKey(e) {
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    const buttons = [...swatches.querySelectorAll('.head-swatch')];
    if (!buttons.length) return;
    e.preventDefault();
    let i = buttons.findIndex((b) => b === document.activeElement);
    if (i < 0) i = buttons.findIndex((b) => b.getAttribute('aria-checked') === 'true');
    if (i < 0) i = 0;
    if (e.key === 'Home') i = 0;
    else if (e.key === 'End') i = buttons.length - 1;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') i = (i + 1) % buttons.length;
    else i = (i - 1 + buttons.length) % buttons.length;
    buttons[i].focus();
    buttons[i].click();
  }

  function toggleSheet() {
    const collapsed = root.classList.toggle('collapsed');
    handle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }

  slider.addEventListener('input', onSliderInput);
  slider.addEventListener('change', onSliderFinish);
  slider.addEventListener('pointerup', onSliderFinish);
  slider.addEventListener('pointercancel', onSliderFinish);
  slider.addEventListener('keyup', onSliderFinish);
  slider.addEventListener('blur', onSliderFinish);
  minus.addEventListener('click', () => stepScale(-5));
  plus.addEventListener('click', () => stepScale(5));
  resetBtn.addEventListener('click', () => applyDiscrete({ ...patchOf(), headScale: SCALE_DEFAULT }));
  restoreBtn.addEventListener('click', () => {
    const def = defaultPreset(presets);
    if (!def) return;
    applyDiscrete({ ...patchOf(), headColor: def.id });
  });
  picker.addEventListener('input', onPickerInput);
  picker.addEventListener('change', onPickerFinish);
  picker.addEventListener('blur', onPickerFinish);
  swatches.addEventListener('keydown', onSwatchKey);
  handle.addEventListener('click', toggleSheet);
  tab.addEventListener('click', () => {
    root.classList.remove('collapsed');
    handle.setAttribute('aria-expanded', 'true');
  });

  function show(stem) {
    if (destroyed) return;
    if (!stem || stem.id == null) return;
    closeGesture(true);
    view = {
      id: stem.id,
      type: stem.type ?? '',
      name: stem.name ?? '',
      headScale: stem.headScale,
      headColor: stem.headColor,
    };
    loadPresets(view.type);
    presetKey = '';
    paint();
  }

  function hide() {
    if (destroyed) return;
    closeGesture(true);
    view = null;
    presets = [];
    presetKey = '';
    paint();
  }

  function refresh(stem) {
    if (destroyed || !view) return;
    if (stem && stem.id != null && stem.id !== view.id) {
      show(stem);
      return;
    }
    if (gesture) return;
    const prev = patchOf();
    if (stem) {
      view = {
        id: view.id,
        type: stem.type ?? view.type,
        name: stem.name ?? view.name,
        headScale: stem.headScale,
        headColor: stem.headColor,
      };
      loadPresets(view.type);
    }
    paint();
    const next = patchOf();
    if (!patchesEqual(prev, next)) announce(next);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    const pending = gesture;
    const source = gestureSource;
    if (pending && view) {
      if (source === 'slider') pending.preview({ headScale: percentToScale(slider.value) });
      else if (source === 'color') pending.preview({ headColor: canonicalHeadColor(presets, picker.value) });
    }
    const result = pending ? pending.commit() : null;
    const id = view?.id;
    gesture = null;
    gestureSource = null;
    root.remove();
    if (result && id != null) {
      onCommit(id, result.before, result.after);
    }
    view = null;
  }

  paint();

  return { show, hide, refresh, destroy };
}

export {
  clampHeadScale,
  percentToScale,
  scaleToPercent,
  patchesEqual,
  normalizePresets,
  stylePatchFromStem,
  canonicalHeadColor,
  createGesture,
} from './head-style-logic.js';
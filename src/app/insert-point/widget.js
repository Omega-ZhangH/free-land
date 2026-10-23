import { snapPoint, linkDepth, legalSpots, windowSpots, ringCells } from './insert-point.js';
/** 世界坐标到圆盘坐标：前方 +Z 位于 SVG 底部。 */
export function worldToDisc(x, z, cx, cy, scale) {
  return { x: cx + x * scale, y: cy + z * scale };
}
/** 圆盘坐标反算世界坐标。 */
export function discToWorld(x, y, cx, cy, scale) {
  return { x: (x - cx) / scale, z: (y - cy) / scale };
}
/** 创建可拖拽的 SVG 插点控件。 */
export function createInsertWidget(container, options = {}) {
  let {
    cfg,
    size = 140,
    stemLen = 20,
    vesselDepth = 10,
    depth = 4,
    value = { x: 0, z: 0 },
    onChange,
  } = options;
  const el = document.createElement('div');
  el.className = 'insert-widget';
  el.style.width = `${size}px`;
  el.innerHTML = `
    <svg viewBox="0 0 140 155" role="img" aria-label="插点">
      <circle class="rim" cx="70" cy="65" r="55"/>
      <circle class="legal" cx="70" cy="65" r="52"/>
      <path class="window-shade"/>
      <g class="construction"></g>
      <g class="spots"></g>
      <circle class="point" r="5"/>
      <text class="orientation front" x="70" y="132" text-anchor="middle">前</text>
      <text class="orientation back" x="70" y="2" text-anchor="middle">后</text>
      <text class="orientation left" x="2" y="69">左</text>
      <text class="orientation right" x="138" y="69">右</text>
      <text class="label" x="70" y="148" text-anchor="middle"></text>
    </svg>
    <input class="depth" type="range" min="0" step="0.1">
    <div class="depth-text"></div>`;
  container.append(el);
  const svg = el.querySelector('svg');
  const spotsGroup = el.querySelector('.spots');
  const construction = el.querySelector('.construction');
  const point = el.querySelector('.point');
  const label = el.querySelector('.label');
  const shade = el.querySelector('.window-shade');
  const slider = el.querySelector('.depth');
  const depthText = el.querySelector('.depth-text');
  const cx = 70;
  const cy = 65;
  const discScale = 52 / (cfg.rimR || cfg.r || 1);
  function draw() {
    spotsGroup.innerHTML = '';
    construction.innerHTML = '';
    shade.setAttribute('d', '');
    const radius = cfg.rimR || cfg.r || 1;
    const scale = 52 / radius;
    if (cfg.legalR) {
      // 可选半径小于圆盘半径时（剑山 openR < 针座半径）画一圈虚线
      const limit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      limit.setAttribute('cx', cx);
      limit.setAttribute('cy', cy);
      limit.setAttribute('r', cfg.legalR * scale);
      limit.setAttribute('class', 'legal-limit');
      construction.append(limit);
    }
    if (cfg.mode === 'window') {
      const inner = Math.max(0, radius - (cfg.depthIn ?? radius * 0.35));
      const a0 = ((cfg.angleDeg - cfg.widthDeg / 2) * Math.PI) / 180;
      const a1 = ((cfg.angleDeg + cfg.widthDeg / 2) * Math.PI) / 180;
      const p = (r, a) => worldToDisc(r * Math.sin(a), r * Math.cos(a), cx, cy, scale);
      const o0 = p(radius, a0);
      const o1 = p(radius, a1);
      const i1 = p(inner, a1);
      const i0 = p(inner, a0);
      // svgY = cy + z*k 会翻转 y 轴，所以世界坐标里顺时针增加的极角在屏幕上是逆时针：外弧 sweep=0，内弧 sweep=1。
      const large = cfg.widthDeg > 180 ? 1 : 0;
      const innerR = inner * scale;
      shade.setAttribute(
        'd',
        `M ${o0.x} ${o0.y} A 52 52 0 ${large} 0 ${o1.x} ${o1.y} ` +
          `L ${i1.x} ${i1.y} A ${innerR} ${innerR} 0 ${large} 1 ${i0.x} ${i0.y} Z`,
      );
      // 竹壁在开窗处被切开：在口沿上覆盖一段浅色弧线表示缺口。
      const r0 = p((radius * 55) / 52, a0);
      const r1 = p((radius * 55) / 52, a1);
      const cut = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      cut.setAttribute('d', `M ${r0.x} ${r0.y} A 55 55 0 ${large} 0 ${r1.x} ${r1.y}`);
      cut.setAttribute('class', 'window-cut');
      construction.append(cut);
    }
    if (cfg.mode === 'ring') {
      for (let i = 1; i <= cfg.rings; i += 1) {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('cx', cx);
        c.setAttribute('cy', cy);
        c.setAttribute('r', (52 * i) / cfg.rings);
        c.setAttribute('class', 'ring-line');
        construction.append(c);
      }
      for (let i = 0; i < cfg.sectors; i += 1) {
        const a = (i * 2 * Math.PI) / cfg.sectors;
        const q = worldToDisc(radius * Math.sin(a), radius * Math.cos(a), cx, cy, scale);
        const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        l.setAttribute('x1', cx);
        l.setAttribute('y1', cy);
        l.setAttribute('x2', q.x);
        l.setAttribute('y2', q.y);
        l.setAttribute('class', 'ring-line');
        construction.append(l);
      }
    }
    for (const s of legalSpots(cfg)) {
      const q = worldToDisc(s.x, s.z, cx, cy, scale);
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', q.x);
      dot.setAttribute('cy', q.y);
      dot.setAttribute('r', cfg.mode === 'kenzan' ? 1.5 : 1.8);
      dot.setAttribute('class', 'spot');
      spotsGroup.append(dot);
    }
    const snapped = snapPoint(value.x, value.z, cfg);
    value = snapped;
    const p = worldToDisc(snapped.x, snapped.z, cx, cy, scale);
    point.setAttribute('cx', p.x);
    point.setAttribute('cy', p.y);
    label.textContent = `「${snapped.label}」`;
    slider.max = Math.min(stemLen, vesselDepth);
    slider.value = linkDepth({ stemLen, depth, vesselDepth }).depth;
    const percent = Number(slider.max) ? (Number(slider.value) / Number(slider.max)) * 100 : 0;
    slider.style.setProperty('--p', `${percent}%`);
    const linked = linkDepth({ stemLen, depth, vesselDepth });
    depthText.textContent = `入深 ${linked.depth.toFixed(1)} cm · 露出 ${linked.visible.toFixed(1)} cm`;
  }
  function emit() {
    const linked = linkDepth({ stemLen, depth, vesselDepth });
    const detail = {
      x: value.x,
      z: value.z,
      depth: linked.depth,
      visible: linked.visible,
      label: value.label,
      mode: cfg.mode,
    };
    el.dispatchEvent(new CustomEvent('change', { detail }));
    if (onChange) onChange(detail);
  }
  function move(event) {
    const rect = svg.getBoundingClientRect();
    const localX = ((event.clientX - rect.left) / rect.width) * 140;
    const localY = ((event.clientY - rect.top) / rect.height) * 155;
    const world = discToWorld(localX, localY, cx, cy, discScale);
    value = snapPoint(world.x, world.z, cfg);
    draw();
    emit();
  }
  svg.addEventListener('pointerdown', event => {
    svg.setPointerCapture(event.pointerId);
    move(event);
  });
  svg.addEventListener('pointermove', event => {
    if (svg.hasPointerCapture(event.pointerId)) move(event);
  });
  slider.addEventListener('input', () => {
    depth = Number(slider.value);
    draw();
    emit();
  });
  el.tabIndex = 0;
  el.addEventListener('keydown', event => {
    const delta = 0.2;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    value = snapPoint(
      value.x + (event.key === 'ArrowRight' ? delta : event.key === 'ArrowLeft' ? -delta : 0),
      value.z + (event.key === 'ArrowDown' ? delta : event.key === 'ArrowUp' ? -delta : 0),
      cfg,
    );
    draw();
    emit();
  });
  draw();
  return {
    el,
    setCfg(next) {
      cfg = next;
      draw();
    },
    setValue(next) {
      value = next;
      draw();
    },
    setDepth(next) {
      depth = next;
      draw();
    },
    setStemLen(next) {
      stemLen = next;
      draw();
    },
    getValue() {
      return {
        x: value.x,
        z: value.z,
        depth: linkDepth({ stemLen, depth, vesselDepth }).depth,
      };
    },
    destroy() {
      el.remove();
    },
  };
}

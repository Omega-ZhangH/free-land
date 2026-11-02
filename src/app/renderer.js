// 渲染：WebGL 渲染器、场景与灯光、画质、相机/视角、按需渲染循环、资源释放工具
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRoom, setGlassQuality } from '../vessels.js';
import { setPlantQuality, QUALITY_TYPES } from '../plants.js';
import { TRIANGLE_BUDGET, triangleBudgetDecision } from '../model-detail.js';
import { setMaxAnisotropy, onTexturesUpdated } from '../textures.js';
import { $, $$, D2R, qs, isMobile, isMobileGpu, toast } from './util.js';
import { settings, saveSettings } from './settings.js';
import { app, objects, stemById, hooks } from './store.js';
import { pixelRatioCapFor } from './scene-prefs.js';
import { frameSpherePose, sphereFromAabb } from './framing.js';

export const stageEl = $('#stage');

/* ---------------- 渲染器 ---------------- */
export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
// 一帧里阴影和后处理会多次 render()。关掉自动清零，在 renderNow 开头手动清一次，三角形才是整帧合计。
renderer.info.autoReset = false;
stageEl.prepend(renderer.domElement);
export const canvas = renderer.domElement;
setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

function gpuName() {
  try { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; }
}
export const GPU = gpuName();
function autoQuality() {
  if (/swiftshader|llvmpipe|software|basic render/i.test(GPU)) return 'low';
  if (isMobile) return 'medium';
  return (navigator.hardwareConcurrency || 4) >= 6 ? 'high' : 'medium';
}
app.qualityAuto = !settings.quality && !qs.get('quality');
app.quality = qs.get('quality') || settings.quality || autoQuality();

/* ---------------- 场景 / 灯光 ---------------- */
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe6dfd2);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

export const camera = new THREE.PerspectiveCamera(32, 1, 1, 2000);
const hemi = new THREE.HemisphereLight(0xfff6e6, 0x8a7a62, 0.6);
export const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.6);
keyLight.castShadow = true;
Object.assign(keyLight.shadow.camera, { left: -75, right: 75, top: 120, bottom: -30, near: 10, far: 500 });
keyLight.shadow.bias = -0.0002; keyLight.shadow.normalBias = 0.03;
keyLight.target.position.set(0, 25, 0);
const fill = new THREE.DirectionalLight(0xe8eefc, 0.5);
const lamp = new THREE.SpotLight(0xffb46a, 0, 0, 0.55, 0.75, 0);
lamp.castShadow = true;
lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.03;
Object.assign(lamp.shadow.camera, { near: 20, far: 500 });
lamp.target.position.set(0, 20, 0);
scene.add(hemi, keyLight, keyLight.target, fill, lamp, lamp.target);
/** 工作室木桌场景（木桌 + 亚麻背景布）；v3.2 微缩展台打开时隐藏 */
export const room = buildRoom();
scene.add(room);
/** 宿主灯光（微缩展台打开时关掉，展台用自己的灯） */
export const hostLights = [hemi, keyLight, fill, lamp];
/**
 * v3.2 场景钩子（由 app/stage-host.js 填入，避免循环依赖）：
 * active() 微缩展台是否打开；light(name) 展台的时段；quality(q) 画质变化时按需重建展台；base() 展台台面以下到地面的高度（取景用）
 */
export const sceneHook = { active: () => false, light: null, quality: null, base: () => 0, view: null };

export const LIGHTS = {
  morning: { bg: 0xe7e6e0, hemi: [0xe6eeff, 0x8a7a62, 0.55], key: [0xfff3e6, 2.7, [-95, 75, 85]], fill: [0xdfe8ff, 0.45, [90, 40, -30]], lamp: 0, lampAngle: 0.55, lampPenumbra: 0.75, lampDecay: 0, lampDistance: 0, env: 0.5, exp: 1.0 },
  afternoon: { bg: 0xeadcc6, hemi: [0xfff0d8, 0x8a6a4a, 0.5], key: [0xffc98c, 3.3, [115, 85, 55]], fill: [0xc8d4ff, 0.35, [-90, 40, 20]], lamp: 0, lampAngle: 0.55, lampPenumbra: 0.75, lampDecay: 0, lampDistance: 0, env: 0.45, exp: 1.04 },
  night: { bg: 0x1c1713, hemi: [0x46506a, 0x2a2016, 0.03], key: [0x8899cc, 0.0, [-80, 90, 60]], fill: [0xffc890, 0.045, [-70, 50, 90]], lamp: 7.5, lampAngle: 0.4, lampPenumbra: 0.9, lampDecay: 0.01, lampDistance: 260, env: 0.021, exp: 0.85 },
};
/** v3.2：当前场景在用的光线（展台有自己的一套，存作品时记这个） */
export const activeLight = () => (sceneHook.active() ? sceneHook.time?.() || settings.light : settings.light);
export function applyLight(name) {
  if (!LIGHTS[name]) name = 'morning';
  if (sceneHook.active()) {
    // v3.2：微缩展台用展台自己的光线预设（单独保存）；工作室的光线设置不动
    sceneHook.light?.(name);
    $$('#light-seg button').forEach(b => { const a = b.dataset.light === name; b.classList.toggle('active', a); b.setAttribute('aria-pressed', String(a)); });
    invalidate(); return;
  }
  const L = LIGHTS[name];
  settings.light = name; saveSettings();
  if (!sceneHook.active()) scene.background.set(L.bg);
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  keyLight.color.set(L.key[0]); keyLight.intensity = L.key[1]; keyLight.position.set(...L.key[2]); keyLight.castShadow = L.key[1] > 0;
  fill.color.set(L.fill[0]); fill.intensity = L.fill[1]; fill.position.set(...L.fill[2]);
  lamp.intensity = L.lamp; lamp.castShadow = L.lamp > 0; lamp.position.set(45, 130, 70);
  lamp.angle = L.lampAngle; lamp.penumbra = L.lampPenumbra; lamp.decay = L.lampDecay; lamp.distance = L.lampDistance;
  scene.environmentIntensity = L.env;
  renderer.toneMappingExposure = L.exp;
  $$('#light-seg button').forEach(b => { const a = b.dataset.light === name; b.classList.toggle('active', a); b.setAttribute('aria-pressed', String(a)); });
  invalidate();
}

/* ---------------- 画质 ---------------- */
/** 阴影贴图尺寸：桌面不变（4096 / 2048 / 1024）；v3.0-C′ 手机端封顶 1536 / 1024，v3.4 手机 / 平板 GPU 全档封顶 1024 */
export function shadowSizeFor(q, mobile = isMobile, mobileGpu = isMobileGpu) {
  if (mobileGpu) return 1024;
  if (mobile) return q === 'high' ? 1536 : 1024;
  return q === 'high' ? 4096 : q === 'medium' ? 2048 : 1024;
}
function setShadowSize(n) {
  for (const l of [keyLight, lamp]) {
    if (l.shadow.mapSize.x !== n) { l.shadow.mapSize.set(n, n); l.shadow.map?.dispose(); l.shadow.map = null; }
  }
}
function markMaterialsDirty() { scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
export function applyQuality(q, { rebuild = true } = {}) {
  app.quality = q;
  sceneHook.quality?.(q); // v3.2：展台的高 / 低档随画质切换重建（重建会改写像素比，下面再按画质设回）
  const cap = pixelRatioCapFor(q, isMobileGpu); // v3.4：手机 / 平板 GPU 封顶 1.5
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  setShadowSize(shadowSizeFor(q));
  const sh = settings.shadow;
  if (renderer.shadowMap.enabled !== sh) { renderer.shadowMap.enabled = sh; markMaterialsDirty(); }
  const glassChanged = setGlassQuality(q !== 'low');
  const plantChanged = setPlantQuality(q === 'low' ? 0.6 : q === 'medium' ? 0.85 : 1);
  $$('#quality-seg button').forEach(b => { const a = b.dataset.q === q; b.classList.toggle('active', a); b.setAttribute('aria-pressed', String(a)); });
  // v3.0-C′：只重建受画质影响的对象（玻璃瓶材质、绣球/满天星的小花数量），其余花枝不动
  if (rebuild && app.vessel && (glassChanged || plantChanged)) {
    if (app.vessel.glass && glassChanged) app.vessel._key = null;
    if (plantChanged) for (const [id, o] of objects) { const s = stemById(id); if (s && QUALITY_TYPES.has(s.type)) o.builtKey = ''; }
    hooks.sync();
  }
  resize();
  updatePerfInfo();
  invalidate();
}
export function updatePerfInfo() {
  const el = $('#perf-info');
  if (!qs.has('debug')) { el.textContent = ''; el.hidden = true; return; }
  el.hidden = false;
  el.textContent = `${sceneHook.active() ? `${sceneHook.label?.() || '微缩展台'} · ` : ''}像素比 ${renderer.getPixelRatio().toFixed(2)} · 阴影 ${settings.shadow ? keyLight.shadow.mapSize.x + 'px' : '关'} · ${app.qualityAuto ? '自动画质' : '手动画质'}${GPU ? ' · ' + GPU.replace(/\(.*?\)/g, '').slice(0, 40) : ''}`;
}

/* ---------------- 文字精灵 ---------------- */
const LABEL_FONT = '600 40px "PingFang SC","Noto Sans SC","Noto Sans CJK SC",sans-serif';
export function labelSprite(text, color = '#4f6b3b', size = 3.6) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = LABEL_FONT;
  const w = Math.ceil(g.measureText(text).width) + 28;
  c.width = w; c.height = 60;
  g.font = LABEL_FONT;
  g.fillStyle = 'rgba(250,247,240,.88)';
  g.beginPath(); g.roundRect(0, 4, w, 52, 14); g.fill();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 14, 31);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(size * w / 60, size, 1);
  s.renderOrder = 30;
  return s;
}

/** 隐形拾取材质（拾取代理、手柄触控区共用） */
export const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, colorWrite: false });
/** 导出图片时隐藏的辅助对象（选中框、手柄、警示、角色标、重心），由 overlays.js 注册 */
export const exportHidden = [];

/* ---------------- 资源释放 ---------------- */
/** 释放一枝花材：几何 + InstancedMesh 缓冲 + 本枝独占材质（accent）。共享缓存材质不释放。 */
export function disposeTree(g) {
  if (!g) return;
  g.traverse(x => { if (x.isMesh) { x.geometry.dispose(); if (x.isInstancedMesh) x.dispose(); } });
  for (const m of g.userData.accent || []) m.dispose();
}
/** 释放 Group 里所有子对象（几何、材质、材质贴图）后清空；只用于内容全是独占资源的 Group（参考带、模板参考线等） */
export function clearAndDispose(group) {
  group.traverse(o => {
    if (o === group) return;
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
  });
  group.clear();
}
/** 原地改写两点线段（不重新分配 GPU 缓冲；虚线的 lineDistance 一并更新） */
export function setSegment(line, a, b) {
  const g = line.geometry;
  let p = g.getAttribute('position');
  if (!p || p.count !== 2) { p = new THREE.BufferAttribute(new Float32Array(6), 3); p.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', p); }
  p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true;
  if (line.material.isLineDashedMaterial) {
    let d = g.getAttribute('lineDistance');
    if (!d || d.count !== 2) { d = new THREE.BufferAttribute(new Float32Array(2), 1); g.setAttribute('lineDistance', d); }
    d.setX(0, 0); d.setX(1, a.distanceTo(b)); d.needsUpdate = true;
  }
  g.computeBoundingSphere();
}
/** 两点线段对象（预分配缓冲） */
export function segmentLine(material) {
  const l = new THREE.Line(new THREE.BufferGeometry(), material);
  setSegment(l, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  return l;
}

/* ---------------- 相机 / 视角 ---------------- */
export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 12; controls.maxDistance = 420;
controls.maxPolarAngle = Math.PI * 0.495;
// v3.4 触控：单指旋转、双指捏合缩放（+ 平移）；拖花枝 / 手柄时由 interaction.js 先拦下，不会误转视角
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.addEventListener('change', () => invalidate());

export const view = { current: 'front', tween: null, manual: false };
export const STUDIO_FOV = 32;
/** 上次取景时装下的花束最高点（cm）。长高超过它时自动再适配。 */
export const frameState = { bouquetTop: 0 };
controls.addEventListener('start', () => { view.manual = true; });
const _bounds = new THREE.Box3(), _stemBox = new THREE.Box3();
/** 整束花（含器皿，以及台面以下一小段）的包围球。工作室和展台共用。 */
export function arrangementSphere() {
  const box = _bounds.makeEmpty();
  const v = app.vessel;
  if (v?.group) { v.group.updateMatrixWorld(true); box.expandByObject(v.group); }
  for (const o of objects.values()) {
    if (!o?.plant || !o.localBox || o.localBox.isEmpty()) continue;
    o.plant.updateMatrixWorld(true);
    const b = _stemBox.copy(o.localBox).applyMatrix4(o.plant.matrixWorld);
    if (!b.isEmpty()) box.union(b);
  }
  if (box.isEmpty()) {
    const h = v?.visualH || v?.height || 24;
    box.set(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, h * 1.7, 10));
  }
  box.min.y = Math.min(box.min.y, 0);
  const base = sceneHook.base?.() || 0;
  if (base > 0) box.min.y = Math.min(box.min.y, -Math.min(base * 0.45, 14));
  const sph = sphereFromAabb([box.min.x, box.min.y, box.min.z], [box.max.x, box.max.y, box.max.z], 1.04);
  sph.maxY = box.max.y;
  return sph;
}
function viewPose(v) {
  const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
  // v3.2：微缩展台用展台机位（stage-host 覆盖）；工作室也改用整束花的包围球
  const sv = sceneHook.view?.(v, aspect); if (sv) return sv;
  const sph = arrangementSphere();
  frameState.bouquetTop = sph.maxY;
  const p = frameSpherePose(v, { center: sph.center, radius: sph.radius, aspect, margin: 0.22, fov: STUDIO_FOV });
  return { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target), fov: p.fov };
}
export function setView(v, instant = false) {
  view.current = v;
  // v3.4：清掉 OrbitControls 阻尼里残留的旋转 / 缩放 / 平移增量（否则捏合或拖转后点「正面」，镜头会再漂一点）
  if (controls.enableDamping) { controls.enableDamping = false; controls.update(); controls.enableDamping = true; }
  $$('#view-seg button').forEach(b => { const a = b.dataset.view === v; b.classList.toggle('active', a); b.setAttribute('aria-pressed', String(a)); });
  const p = viewPose(v);
  view.manual = false;
  invalidate();
  if (instant) { view.tween = null; camera.position.copy(p.pos); controls.target.copy(p.target); setFov(p.fov); controls.update(); return; }
  view.tween = { t0: performance.now(), dur: 550, fromPos: camera.position.clone(), fromT: controls.target.clone(), fromFov: camera.fov, ...p };
}
function setFov(f) { if (f && Math.abs(camera.fov - f) > 1e-4) { camera.fov = f; camera.updateProjectionMatrix(); } }

export function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(h, 1);
  camera.updateProjectionMatrix();
  invalidate();
}

/* ---------------- 按需渲染循环 ---------------- */
// v3.0-C′：只有在「有风 / 相机补间或阻尼中 / 拖动中 / 微风回落中 / 有编辑或界面变化（dirty）」时才渲染。
let dirty = 2;
/** 标记需要重画（n 帧） */
export function invalidate(n = 1) { if (n > dirty) dirty = n; }
/** 每帧回调：(t, dt) => 是否仍在动画（返回 true 会继续渲染） */
export const frameHooks = [];
/** 渲染前回调（手柄跟随相机缩放等） */
export const beforeRender = [];
/** v3.4：渲染后回调（?fps 统计角标用；默认为空，不影响渲染） */
export const afterRender = [];
export const loopStats = { frames: 0, rendered: 0, fps: 60 };
onTexturesUpdated(() => invalidate(2));
// 任何界面操作都重画两帧（开关、滑块、按钮、键盘）；3D 相关的编辑另外在 sync / afterChange 里标记
for (const ev of ['input', 'change', 'click', 'keydown', 'pointerup']) document.addEventListener(ev, () => invalidate(2), true);
document.addEventListener('visibilitychange', () => { clock.getDelta(); invalidate(2); });

/** 超预算：自动画质降一档；手动画质或已经是低档则只提示一次。低于预算 85% 后允许再次提示。 */
let budgetWarned = false;
let budgetStep = '';
let budgetBusy = false;
function considerTriangleBudget(triangles) {
  if (budgetBusy) return;
  if (triangles < TRIANGLE_BUDGET * 0.85) { budgetWarned = false; budgetStep = ''; return; }
  const d = triangleBudgetDecision({ triangles, quality: app.quality, qualityAuto: app.qualityAuto, warned: budgetWarned });
  if (d.action === 'downgrade' && budgetStep !== d.tier) {
    budgetBusy = true;
    budgetStep = d.tier;
    try { applyQuality(d.tier); toast(d.message, 4200); }
    finally { budgetBusy = false; }
  } else if (d.action === 'warn') {
    budgetWarned = true;
    toast(d.message, 4200);
  }
}
/** 立即渲染一帧（导出 / 测试用） */
export function renderNow() {
  renderer.info.reset();
  for (const f of beforeRender) f();
  renderer.render(scene, camera);
  loopStats.rendered++;
  for (const f of afterRender) f();
  considerTriangleBudget(renderer.info.render.triangles);
}
const clock = new THREE.Clock();
let fpsAcc = 0, fpsFrames = 0, lowStreak = 0, lastRendered = false;
function tick(now) {
  const dt = Math.min(0.1, clock.getDelta());
  const t = clock.elapsedTime;
  let active = false;
  const tw = view.tween;
  if (tw) {
    let k = Math.min(1, (now - tw.t0) / tw.dur);
    k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(tw.fromPos, tw.pos, k);
    controls.target.lerpVectors(tw.fromT, tw.target, k);
    if (tw.fov) setFov(tw.fromFov + (tw.fov - tw.fromFov) * k);
    if (k >= 1) view.tween = null;
    active = true;
  }
  if (controls.update()) active = true;
  for (const f of frameHooks) if (f(t, dt)) active = true;
  if (app.drag) active = true;
  loopStats.frames++;
  const doRender = active || dirty > 0;
  if (doRender) {
    renderNow();
    if (dirty > 0) dirty--;
    // 帧率只在连续渲染时统计（空闲时不渲染，不应被当成低帧率）
    if (lastRendered) { fpsAcc += dt; fpsFrames++; }
    if (fpsAcc > 2) {
      loopStats.fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0;
      const q = app.quality, fps = loopStats.fps;
      if (app.qualityAuto && document.visibilityState === 'visible' && fps < 26 && q !== 'low') {
        if (++lowStreak >= 2) { lowStreak = 0; const nq = q === 'high' ? 'medium' : 'low'; applyQuality(nq); toast(`帧率较低（${fps.toFixed(0)} fps），已自动切换到${nq === 'medium' ? '中' : '低'}画质`); }
      } else lowStreak = 0;
    }
  }
  lastRendered = doRender;
  requestAnimationFrame(tick);
}
export function startLoop() { requestAnimationFrame(tick); }

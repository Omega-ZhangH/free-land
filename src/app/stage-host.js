// v3.2 微缩展台（src/stage，agent bc-9aa333e4）接入：默认首屏场景。原「工作室木桌」仍可在「场景」里切换。
// 做法：展台的 renderer / 环境 / 灯光接管按 INTEGRATION.md；app 的器皿和花枝仍在世界原点（台面 = y 0），
// 所以把展台根节点整体下移 plinthTopY（台面对齐 y 0），并按器皿占地等比放大底座，
// 求解、拾取、手柄、导出等全部沿用原来的世界坐标，不需要把器皿挂到 anchor 下。
// 不跟随指针倾斜（会和拖花枝 / 转视角的手势打架）；展台的风（0.18）跟随 app 的「微风」开关。
// 机位用展台 hero 机位（heroPose）；光线用展台自己的预设，默认午后（单独存，不改工作室的光线设置）。
import * as THREE from 'three';
import { loadPost } from '../stage/post-loader.js';
import { createStage, STAGE_ID, STAGE_NAME, PLINTH_IDS, PLINTH_LABELS } from '../stage/index.js';
import { renderer, scene, camera, room, hostLights, sceneHook, frameHooks, invalidate, setView, view, applyLight, applyQuality } from './renderer.js';
import { $, $$, qs, toast } from './util.js';
import { settings } from './settings.js';
import { app, objects } from './store.js';
import { isMobile, isMobileGpu } from './util.js';
import { SCENES, DEFAULT_SCENE, parseScenePrefs, stageTierFor, stageCapsFor, heroPose, STAGE_TIMES, SCENE_PREF_KEY as PREF_KEY } from './scene-prefs.js';

export { STAGE_ID, STAGE_NAME, PLINTH_IDS, PLINTH_LABELS };
export { SCENES, DEFAULT_SCENE, parseScenePrefs, stageTierFor, heroPose };

const prefs = (() => { let raw = null; try { raw = localStorage.getItem(PREF_KEY); } catch { /* ignore */ } return parseScenePrefs(raw); })();
if (SCENES[qs.get('scene')]) prefs.scene = qs.get('scene');
if (PLINTH_IDS.includes(qs.get('plinth'))) prefs.plinth = qs.get('plinth');
if (STAGE_TIMES.includes(qs.get('light'))) prefs.time = qs.get('light');
// v3.4：展台高档要用后处理 → 模块一加载就并行下载后处理 chunk（首帧前大多已就绪；手机默认的低档不下载）
if (prefs.scene === 'miniature' && stageTierFor(app.quality, isMobile) === 'high') loadPost().catch(() => {});
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } };

let windOn = false, framedCrown = 0;
const HEADROOM = 14; // cm
let stage = null, tier = null, k = 1, footprint = { hw: 10.5, hd: 7.6 }, keyLight = null;
const rootOf = () => stage?.exhibit.parent;

function create(q) {
  tier = stageTierFor(q, isMobile);
  stage = createStage({ renderer, scene, camera, quality: tier, caps: stageCapsFor(tier, isMobileGpu), onChange: () => invalidate(2) });
  windOn = !!settings.wind; stage.setWind(windOn ? 0.18 : 0);
  stage.setTilt(false);
  stage.setTimeOfDay(prefs.time);
  keyLight = rootOf().children.find(o => o.isDirectionalLight && o.castShadow) || null;
  applyPlinth(prefs.plinth);
}
function destroy() {
  if (!stage) return;
  // 展台 dispose 不释放灯光的阴影贴图（每次重建漏 1 张纹理）—— 宿主这里补上
  const lights = []; rootOf()?.traverse(o => { if (o.isLight && o.shadow) lights.push(o); });
  stage.dispose();
  for (const l of lights) l.shadow.dispose();
  stage = null; keyLight = null;
}

/** 底座：切换后按器皿占地放大，台面对齐 y = 0 */
function applyPlinth(id) {
  const r = rootOf();
  r.scale.setScalar(1); r.position.set(0, 0, 0); r.updateMatrixWorld(true);
  prefs.plinth = stage.setPlinth(id);
  // 底座（不含 anchor 下的东西）在比例 1 时的占地
  const box = new THREE.Box3();
  for (const c of stage.exhibit.children) if (c !== stage.anchor && c.isGroup && c.children.length) box.expandByObject(c);
  if (!box.isEmpty()) footprint = { hw: Math.max(box.max.x, -box.min.x), hd: Math.max(box.max.z, -box.min.z) };
  fit();
  return prefs.plinth;
}
/** 器皿占地半径（cm） */
let vrCache = { v: null, r: 5 };
function vesselRadius() {
  const v = app.vessel; if (!v?.group) return 5;
  if (vrCache.v !== v) { const b = new THREE.Box3().setFromObject(v.group); vrCache = { v, r: Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) }; }
  return vrCache.r;
}
const _b = new THREE.Box3();
/** 整束花（含器皿）的最高点与最大半径（世界坐标，cm） */
function bouquetExtent() {
  let top = app.vessel?.visualH || app.vessel?.height || 20, rad = vesselRadius();
  for (const o of objects.values()) { if (!o.plant || !o.localBox) continue; o.plant.updateMatrixWorld(); const b = _b.copy(o.localBox).applyMatrix4(o.plant.matrixWorld); if (!b.isEmpty()) { top = Math.max(top, b.max.y); rad = Math.max(rad, b.max.x, -b.min.x, b.max.z, -b.min.z); } }
  return { top, rad };
}
/** 按器皿放大底座、对齐台面、把主光阴影的正交视锥扩到整束花（原来只按底座 +16 cm，高花枝的上半截会没有阴影） */
export function fit() {
  if (!stage) return;
  const r = rootOf(), vr = vesselRadius();
  k = Math.max(1, (vr + 1.6) / Math.min(footprint.hw, footprint.hd));
  r.scale.setScalar(k);
  r.position.set(0, -stage.plinthTopY * k, 0);
  r.updateMatrixWorld(true);
  if (keyLight) {
    const { top, rad } = bouquetExtent();
    const reach = Math.max(Math.hypot(footprint.hw, footprint.hd) * k + 16, rad + 12, top * 0.62 + 14);
    const c = keyLight.shadow.camera;
    c.left = -reach; c.right = reach; c.top = reach; c.bottom = -reach;
    c.near = 10; c.far = Math.max(240, 150 * k + top * 1.5 + 40);
    c.updateProjectionMatrix();
  }
  // hero 机位：花束长高到超出当前取景时，自动拉远（用户自己转过视角就不动）
  // 拖动花枝 / 高度手柄时不动镜头（否则手柄会从指针下面跑开），松手后再补拉远
  if (view.current === 'front' && !view.tween && !view.manual && !app.drag && bouquetExtent().top > framedCrown - HEADROOM + 3) setView('front');
  invalidate(2);
}

for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => setTimeout(() => { if (stage && !app.drag) fit(); }, 0));

/** 展台机位（renderer.viewPose 调用）；工作室场景返回 null */
function stageView(v, aspect) {
  if (!stage) return null;
  const { top, rad } = bouquetExtent();
  const vh = app.vessel?.visualH || app.vessel?.height || 20;
  // 空瓶时头顶留出插花的空间（器皿 + 底座约占画面六成、偏下，不压住画布上方的提示）；有花后装下整束
  // 有花时花尖以上留 HEADROOM：高度手柄（花尖上方）和画布顶部的高度快捷条不能压在一起
  const crown = Math.max(vh * 1.8, top + HEADROOM); framedCrown = crown;
  const halfW = Math.max(footprint.hw * k, footprint.hd * k, rad);
  const p = heroPose(v, { base: stage.plinthTopY * k, crown, halfW, aspect, topY: app.vessel?.height || 20 });
  return { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target), fov: p.fov };
}

/* ---------------- 场景切换 ---------------- */
export const currentScene = () => (stage ? 'miniature' : 'studio');
export function setScene(name, { reframe = true, save = true } = {}) {
  if (!SCENES[name]) name = DEFAULT_SCENE;
  const want = name === 'miniature';
  if (want && !stage) create(app.quality);
  if (!want && stage) destroy();
  room.visible = !want;
  for (const l of hostLights) l.visible = !want;
  prefs.scene = name; if (save) savePrefs();
  applyLight(want ? prefs.time : settings.light); // 展台用展台自己的光线预设（默认午后），工作室用原设置
  applyQuality(app.quality, { rebuild: false }); // 像素比 / 阴影开关按 app 画质设回（展台创建时改写过）
  $$('#scene-seg button').forEach(b => b.classList.toggle('active', b.dataset.scene === name));
  $('#plinth-field')?.classList.toggle('hidden', !want);
  paintPlinthButtons();
  if (reframe) setView(view.current, true);
  invalidate(2);
  return name;
}
export function setPlinth(id) {
  if (!stage) { prefs.plinth = PLINTH_IDS.includes(id) ? id : 'wood'; savePrefs(); paintPlinthButtons(); return prefs.plinth; }
  const got = applyPlinth(id);
  savePrefs(); paintPlinthButtons();
  setView(view.current, true);
  return got;
}
function paintPlinthButtons() { $$('#plinth-seg button').forEach(b => b.classList.toggle('active', b.dataset.plinth === prefs.plinth)); }

/* ---------------- 接到 renderer 的钩子 ---------------- */
sceneHook.active = () => !!stage;
sceneHook.light = name => { if (!stage) return; prefs.time = STAGE_TIMES.includes(name) ? name : prefs.time; savePrefs(); stage.setTimeOfDay(prefs.time); };
sceneHook.quality = q => { if (stage && stageTierFor(q, isMobile) !== tier) { destroy(); create(q); } };
sceneHook.view = stageView;
sceneHook.time = () => prefs.time;
sceneHook.base = () => (stage ? stage.plinthTopY * k : 0);
frameHooks.push((t, dt) => {
  if (!stage) return false;
  if (!!settings.wind !== windOn) { windOn = !!settings.wind; stage.setWind(windOn ? 0.18 : 0); }
  return stage.update(dt, null);
});

/* ---------------- 「场景」面板 ---------------- */
export function initSceneUI() {
  $$('#scene-seg button').forEach(b => b.onclick = () => { if (currentScene() !== b.dataset.scene) setScene(b.dataset.scene); });
  $$('#plinth-seg button').forEach(b => b.onclick = () => { setPlinth(b.dataset.plinth); toast(`底座：${PLINTH_LABELS[prefs.plinth]}`); });
}
export const scenePrefs = () => ({ ...prefs });
export const stageTime = () => prefs.time;
/** 调试 / 测试 */
export const stageInfo = () => (stage ? { ...stage.getState(), scale: k, rootY: rootOf().position.y, shadowReach: keyLight?.shadow.camera.right ?? null } : null);

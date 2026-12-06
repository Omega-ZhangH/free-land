// 自由兰 Free Land · 3D 插花练习 —— 入口：装配各模块、启动、调试 / 测试钩子
// 模块划分（v3.0-C′）：app/renderer（渲染、画质、按需渲染循环）· app/solver（物理求解集成）· app/overlays（3D 辅助层 + HUD）
// · app/history（撤销/重做）· app/sync（编辑后统一刷新）· app/panel · app/practice · app/interaction（UI）
// · app/works + app/workformat（作品持久化）· app/exporter（高清导出 / 明信片）· app/shop-ui（花材信息卡，数据在 shop.js）
import * as THREE from 'three';
import { APP_VERSION, APP_DISPLAY_VERSION, APP_COMMIT, APP_BUILD_TIME } from './version.js';

console.info('[自由兰] v' + APP_VERSION + ' · commit ' + APP_COMMIT + ' · built ' + APP_BUILD_TIME);
window.__ikebanaVersion = { version: APP_VERSION, commit: APP_COMMIT, buildTime: APP_BUILD_TIME };
const versionEl = document.getElementById('app-version');
if (versionEl) {
  versionEl.textContent = APP_DISPLAY_VERSION;
  if (qs.has('debug')) {
    versionEl.textContent = `${APP_DISPLAY_VERSION} · ${APP_COMMIT}`;
    versionEl.title = `built ${APP_BUILD_TIME}`;
  }
}
const buildInfoEl = document.getElementById('build-info');
if (buildInfoEl && qs.has('debug')) buildInfoEl.textContent = `版本 ${APP_DISPLAY_VERSION} · commit ${APP_COMMIT} · 构建 ${APP_BUILD_TIME}`;
import { PLANTS, buildPlant } from './plants.js';
import { TEMPLATES, dirOf } from './templates.js';
import { droopDeg } from './physics.js';
import { texTimes, texturesReady, texturesPending, leafTextures, petalTextures, barkTextures, fuzzTextures } from './textures.js';
import { D2R, clamp, qs, SESSION_SEED, toast, download, stamp, isMobile, isMobileGpu, withButtonLoading } from './app/util.js';
import { settings } from './app/settings.js';
import { app, objects, analysis, stemById } from './app/store.js';
import { scene as mainScene, keyLight, renderer, camera, controls, canvas, stageEl, LIGHTS, applyLight, activeLight, applyQuality, setView, view, resize, invalidate, renderNow, startLoop, frameHooks, loopStats } from './app/renderer.js';
import { solveAll, tipOf, totalHeight, setStemHeight, settleTilt, stemGeomWorld, mouthLoad } from './app/solver.js';
import { comBall, tipKnob, ringKnob, hKnob, bKnob, updateGizmo, midWorld, tplGroup, setCleanRender } from './app/overlays.js';
import './app/sel-label.js'; // 选中花枝名称标签
import { record, undo, redo, undoStack } from './app/history.js';
import { sync, afterChange } from './app/sync.js';
import { select, addStem, switchVessel, renderVessels, renderCats, renderCards, settle, settleAll, nudgeHeight, raiseAll, scaleAll } from './app/panel.js';
import { setTemplate, demoThree, startChallenge } from './app/practice.js';
import { pickStem, touchCount } from './app/interaction.js';
import { saveWork, loadWork, exportJSON, workData, loadWorks, deleteWork, renderWorks } from './app/works.js';
import { renderImage, screenshot, postcard } from './app/exporter.js';
import { FEATURES } from './features.js';
import { openInfo, currentList, flowerData, fieldOf } from './app/shop-ui.js';
import { initAppreciate, enterAppreciate, leaveAppreciate, appreciateOpen, appreciateSnapshot, appreciateFrame } from './app/appreciate.js';
import { VESSELS } from './vessels.js';
import { XZS_ARRANGEMENTS, XZS_DEMO_VESSELS } from './xzs-arrangements.js';
import './xinzhongshi-vessels.js'; // 新中式花器：青花将军罐 / 绿地青花大圆罐
import './porcelain.js'; // v3.3：注册观音瓶 / 梅瓶（追加进 VESSELS）
import { setInsertion, clearInsertion, setMechanic } from './app/insert-ui.js';
import { headPanel } from './app/head-ui.js';
import { setScene, setPlinth, initSceneUI, scenePrefs, currentScene, stageInfo, fit as fitStage } from './app/stage-host.js';
import { initScanStems, onScanStart, onScanLoaded, ensureScan, scanStatus, isScanType } from './scan/scanStems.js';
import { hooks } from './app/store.js';
import { scanParams, lenRange, planRaise } from './app/solver.js';
import { openModal, closeModal } from './app/modal.js';

/* ---------------- 微风（每帧）：只有开风或摆动回落时才要求渲染 ---------------- */
frameHooks.push(t => {
  let moving = false;
  for (const s of app.state.stems) {
    const o = objects.get(s.id); if (!o) continue;
    if (settings.wind) {
      const A = (0.012 + s.length * 0.00035) * (app.vessel.kenzan ? 1.2 : 1);
      const gust = 0.6 + 0.4 * Math.sin(t * 0.37 + o.phase * 0.3);
      o.sway.rotation.x = A * gust * Math.sin(t * (1.3 + o.phase * 0.05) + o.phase);
      o.sway.rotation.z = A * 0.7 * gust * Math.sin(t * 1.7 + o.phase * 1.7);
      moving = true;
    } else if (o.sway.rotation.x || o.sway.rotation.z) {
      o.sway.rotation.x *= 0.9; o.sway.rotation.z *= 0.9;
      if (Math.abs(o.sway.rotation.x) < 1e-5 && Math.abs(o.sway.rotation.z) < 1e-5) o.sway.rotation.set(0, 0, 0);
      moving = true;
    }
  }
  return moving;
});

/* ---------------- 缩略图 ---------------- */
// P1-5：卡片用 public/thumbs/<id>.png（扫描花仍是 public/scans/*.thumb.png），启动时不再开第二个 WebGL 上下文。
// 只有 ?bakeThumbs=1 才离屏重渲，给 scripts/bake-thumbs.py 写文件。平时只渲染当前分类的卡片（renderCards 已按分类过滤）。
let thumbsDone = false;
function bakeThumbs() {
  const W = 160, H = 200;
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch { thumbsDone = true; return {}; }
  r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0xf1ece2);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x9c8c74, 1.4));
  const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(-30, 60, 50); sc.add(dl);
  const cam = new THREE.PerspectiveCamera(30, W / H, 1, 1000);
  const out = {};
  for (const k of Object.keys(PLANTS)) {
    const p = PLANTS[k];
    if (p.scan) continue;
    const g = buildPlant(k, p.defLen, 7, p.colors[0]);
    if (g.userData.faceAxis) g.rotation.y = Math.PI / 2; // 蝴蝶兰：花面(-X)转向卡片镜头(+Z)
    sc.add(g);
    const b = new THREE.Box3().setFromObject(g); b.min.y = Math.max(b.min.y, 0);
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const t15 = Math.tan(15 * D2R);
    const d = Math.max(sz.y / (2 * t15), sz.x / (2 * t15 * (W / H))) * 1.1 + sz.z / 2;
    cam.position.set(c.x, c.y + sz.y * 0.05, c.z + d); cam.lookAt(c);
    r.render(sc, cam);
    out[k] = r.domElement.toDataURL('image/png');
    sc.remove(g); g.traverse(x => { if (x.isMesh) { x.geometry.dispose(); if (x.isInstancedMesh) x.dispose(); } }); for (const m of g.userData.accent || []) m.dispose();
  }
  r.dispose(); r.forceContextLoss();
  thumbsDone = true;
  return out;
}

/** v3.2：单张缩略图（扫描花下载完成后补上卡片图；静态图 public/scans/*.thumb.png 也是用它生成的） */
function renderThumb(k) {
  const W = 160, H = 200, p = PLANTS[k];
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch { return null; }
  r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0xf4efe6);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x9c8c74, 1.4));
  const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(-30, 60, 50); sc.add(dl);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.5, 1000);
  const g = buildPlant(k, p.defLen, 7, p.colors[0], 1, p.scan ? { cutY: -2, stripCm: null } : undefined);
  if (g.userData.faceAxis) g.rotation.y = Math.PI / 2;
  sc.add(g);
  const b = new THREE.Box3().setFromObject(g);
  const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  const t15 = Math.tan(15 * D2R);
  const d = Math.max(sz.y / (2 * t15), sz.x / (2 * t15 * (W / H))) * 1.1 + sz.z / 2;
  cam.position.set(c.x, c.y + sz.y * 0.05, c.z + d); cam.lookAt(c);
  r.render(sc, cam);
  const url = r.domElement.toDataURL('image/png');
  sc.remove(g); g.traverse(x => { if (x.isMesh) x.geometry.dispose(); }); for (const m of g.userData.accent || []) m.dispose();
  r.dispose(); r.forceContextLoss();
  return url;
}

/* ---------------- v3.2 扫描花：懒加载完成后重建对应花枝 ---------------- */
initScanStems(renderer);
const activeScanLoads = new Set();
function updateScanCards() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.card[data-type]').forEach(card => {
    card.classList.toggle('loading', activeScanLoads.has(card.dataset.type));
  });
}
onScanStart((type, meta = {}) => {
  activeScanLoads.add(type);
  updateScanCards();
  if (!meta.silent) toast('加载扫描模型…', 60000);
});
onScanLoaded((type, ok, meta = {}) => {
  activeScanLoads.delete(type);
  updateScanCards();
  // 花材库后台静默预载失败：卡片保留静态图即可，不打扰用户
  if (!ok && meta.silent) return;
  if (!ok) { toast(`「${PLANTS[type]?.name || type}」扫描模型加载失败，先显示占位`); return; }
  if (activeScanLoads.size === 0) {
    const tEl = document.querySelector('#toast');
    if (tEl && tEl.textContent.includes('加载扫描模型')) {
      tEl.classList.add('hidden');
    }
  }
  // 卡片已经用静态缩略图，扫描下载完成不再为它单开一个 WebGL 上下文
  for (const s of app.state.stems) if (s.type === type) { const o = objects.get(s.id); if (o) o.builtKey = ''; }
  sync();
});
hooks.onUnknownVessel = (k, fb) => toast(`没有「${k}」这个器皿，已改用「${VESSELS[fb].name}」`);

/* ---------------- 启动 ---------------- */
new ResizeObserver(resize).observe(stageEl);
renderVessels();
renderCats();
renderCards();
renderWorks();
if (VESSELS[qs.get('vessel')]) app.state.vessel = qs.get('vessel');
if (qs.get('glaze')) app.state.glaze = qs.get('glaze');
sync();
// v3.2：微缩展台是默认首屏（?scene=studio 或「场景」面板可切回工作室木桌）
initSceneUI();
setScene(scenePrefs().scene, { reframe: false, save: false });
applyQuality(app.quality, { rebuild: false });
applyLight(LIGHTS[qs.get('light')] ? qs.get('light') : activeLight()); // 展台激活时用展台自己的光线（不把工作室光线写进展台偏好）
document.querySelector('#t-wind').checked = settings.wind = qs.has('wind') ? qs.get('wind') !== '0' : settings.wind;
document.querySelector('#t-shadow').checked = settings.shadow;
setTemplate(TEMPLATES[qs.get('tpl')] ? qs.get('tpl') : '');
resize();
setView('front', true);
initAppreciate();
[leafTextures, petalTextures, barkTextures, fuzzTextures].forEach(f => f());
if (qs.has('bakeThumbs')) texturesReady().then(() => { window.__bakedThumbs = bakeThumbs(); });
else thumbsDone = true;

const DEMOS = {
  bamboo: [
    ['reed', 0.8, -0.8, 64, 12, 330, '#a89070'], ['eucalyptus', -1.4, 0.4, 40, 48, 255], ['rose', 0.3, 1.0, 30, 18, 20, '#9e1b2c'],
    ['rose', 1.1, 0.4, 25, 38, 70, '#f3c9c0'], ['hydrangea', -0.4, 0.9, 16, 40, 330, '#8fa6d6'], ['chrysanthemum', -1.2, -0.9, 30, 40, 125, '#f4efe2'],
    ['orchid', 1.2, -0.2, 38, 30, 90, '#f7f4f0'], ['gypsophila', -0.3, -1.6, 34, 28, 200], ['camellia', 0.2, -0.3, 33, 22, 160, '#b3222f'],
    ['bunnytail', -1.8, 0.2, 26, 55, 220], ['lotus', 1.6, 0.8, 36, 26, 40],
  ],
  closeup: [['rose', 0, 0.6, 22, 14, 10, '#c8334a'], ['hydrangea', -0.5, -0.4, 16, 38, 300, '#8fa6d6'], ['rose', 1.0, -0.2, 18, 40, 70, '#f3c9c0'], ['chrysanthemum', -1.2, 0.4, 24, 45, 230, '#f2d24a'], ['eucalyptus', 1.2, -1.0, 30, 50, 140]],
  // 书房「清雅留白」：瓶口一团白芍药样的大白山茶，粉白小花和暗绿叶托着，向左下散开；一枝梅向右上斜出。
  // 第 8 项是花头缩放（可省）。用 ?demo=study 打开，器皿换观音瓶。
  study: [
    ['camellia', 0.0, 0.7, 9, 36, 355, '#f6f1e6', 2.0],
    ['camellia', -0.7, 0.4, 17, 64, 290, '#f6f1e6', 1.1],
    ['camellia', 0.6, 0.3, 16, 50, 50, '#f6f1e6', 1.15],
    ['camellia', -0.3, -0.4, 22, 22, 330, '#f6f1e6', 1.0],
    ['camellia', -0.5, 0.5, 21, 76, 255, '#f3b3c0', 0.85],
    ['camellia', 0.7, 0.4, 18, 80, 100, '#f6f1e6', 0.8],
    ['camellia', 0.2, -0.6, 20, 40, 30, '#f3b3c0', 0.75],
    ['camellia', -0.6, -0.2, 26, 48, 300, '#f6f1e6', 0.8],
    ['camellia', 0.4, -0.4, 24, 62, 130, '#f6f1e6', 0.7],
    ['sprayrose', -0.6, 0.0, 26, 86, 275, '#f3c9c0', 0.65],
    ['sprayrose', 0.3, 0.6, 20, 70, 20, '#f7f4ef', 0.65],
    ['plumtwig', -0.6, 0.2, 46, 84, 268, '#6e5640'],
    ['plumtwig', -0.3, -0.4, 38, 56, 318, '#6e5640'],
    ['plumtwig', -0.2, 0.4, 34, 104, 245, '#6e5640'],
    ['plumtwig', 0.5, 0.3, 30, 72, 75, '#6e5640'],
    ['plumtwig', 0.3, -0.2, 118, 42, 86, '#4a3428'],
    ['camellia', 0.1, -0.2, 28, 14, 300, '#f6f1e6', 0.9],
    ['camellia', 0.3, 0.1, 26, 24, 60, '#f3b3c0', 0.7],
    ['plumtwig', -0.5, 0.5, 30, 118, 275, '#6e5640'],
  ],
  ...XZS_ARRANGEMENTS,
  closeup2: [['camellia', 0, 0.4, 24, 18, 20, '#b3222f'], ['orchid', -0.6, -0.4, 30, 22, 300, '#f2b6cf'], ['chrysanthemum', 1.0, 0.0, 22, 40, 80, '#f4efe2'], ['lotus', -1.0, 0.8, 26, 36, 230], ['reed', 0.5, -1.0, 44, 15, 160]],
};
function loadDemo(name = 'bamboo') {
  const list = DEMOS[name] || DEMOS.bamboo;
  if (name === 'study' && VESSELS.guanyin) switchVessel('guanyin');
  const xzsVessel = XZS_DEMO_VESSELS[name];
  // 先清空再换器皿：否则旧作品塞不进小口瓶时 switchVessel 会拒绝（梅瓶 / 观音瓶）
  if (xzsVessel && VESSELS[xzsVessel] && app.state.vessel !== xzsVessel) { app.state.stems = []; switchVessel(xzsVessel); }
  app.state.stems = list.filter(([type]) => PLANTS[type]).map(([type, x, z, length, tilt, rot, color, headScale, bend], i) => ({ id: app.nextId++, type, seed: 1000 + i * 77, x, z, length, tilt, rot, color: color || PLANTS[type].colors[0], ...(headScale ? { headScale } : {}), ...(bend != null ? { bend } : {}) }));
  sync();
}
if (qs.has('demo')) loadDemo(qs.get('demo') === '1' ? 'bamboo' : qs.get('demo'));
startLoop();
// v3.4：?fps 统计角标（懒加载；不带参数时不下载、不改界面）
let fpsStats = null;
if (qs.has('debug') && qs.has('fps')) import('./app/fps-badge.js').then(m => { fpsStats = m.installFpsBadge(); });

/* ---------------- v3.4 意向卡（点按钮时才加载 app/intent-card.js） ---------------- */
const loadIntent = () => import('./app/intent-card.js');
let intentUrl = null, intentBusy = false;
async function refreshIntent() {
  if (intentBusy) return intentUrl;
  intentBusy = true; qs0('#intent-busy').classList.remove('hidden');
  try {
    await new Promise(r => setTimeout(r, 30)); // 先让「正在生成…」画出来（导出渲染是同步的）
    const m = await loadIntent();
    intentUrl = await m.intentCardURL({ note: qs0('#intent-note').value.trim() });
    qs0('#intent-img').src = intentUrl;
  } catch (e) { console.error(e); toast('意向卡生成失败，请重试'); }
  finally { intentBusy = false; qs0('#intent-busy').classList.add('hidden'); }
  return intentUrl;
}
function qs0(s) { return document.querySelector(s); }
function openIntent(trigger) {
  const trig = trigger instanceof Element ? trigger : (trigger?.currentTarget instanceof Element ? trigger.currentTarget : qs0('#btn-intent'));
  openModal(qs0('#intent-modal'), trig);
  return refreshIntent();
}
qs0('#btn-intent').onclick = (e) => withButtonLoading(e.currentTarget, () => openIntent(e.currentTarget));
qs0('#btn-intent2').onclick = (e) => withButtonLoading(e.currentTarget, () => openIntent(e.currentTarget));
qs0('#intent-close').onclick = () => closeModal(qs0('#intent-modal'));
qs0('#intent-render').onclick = (e) => withButtonLoading(e.currentTarget, () => refreshIntent());
qs0('#intent-download').onclick = async () => { const u = intentUrl || await refreshIntent(); if (u) { download(u, `自由兰意向卡-${stamp()}.png`); toast('已导出意向卡图片'); } };

/* ---------------- 调试 / 自动化测试钩子 ---------------- */
const vessel = () => app.vessel;
const hooksApi = {
  get state() { return app.state; }, get selectedId() { return app.selectedId; }, get practice() { return app.practice; }, get settings() { return settings; },
  get quality() { return app.quality; }, get fps() { return loopStats.fps; }, get overlaps() { return analysis.overlaps; }, get lastScore() { return analysis.lastScore; },
  get seed() { return SESSION_SEED; },
  planRaise: (id, target) => { const s = app.state.stems.find(x => x.id === id); return s ? planRaise(s, target) : null; },
  get thumbsReady() { return thumbsDone && [...document.querySelectorAll('.card img')].every(i => i.complete && i.naturalWidth > 0); },
  PLANTS, TEMPLATES,
  // v3.1：插点 / 花头（测试与截图脚本用）
  setInsertion(id, ins) { return setInsertion(id, ins); },
  clearInsertion() { clearInsertion(); },
  setMechanic(m) { setMechanic(m); },
  insertionOf(id) { const r = objects.get(id)?.pose?.insertion; return r ? { mechanic: r.mechanic, x: r.insertPoint.x, z: r.insertPoint.z, depth: r.depth, tilt: r.tilt, maxTilt: r.maxTilt, support: r.support, score: r.stability.score, reason: r.stability.reason, entryY: objects.get(id).pose.y } : null; },
  setHeadStyle(id, { headScale, color } = {}) { const s = stemById(id); if (!s) return; record(); if (headScale != null) { if (+headScale === 1) delete s.headScale; else s.headScale = Math.round(Math.min(2, Math.max(0.5, +headScale)) * 20) / 20; } if (color != null) s.color = color; sync(); },
  headPanelReady() { return !!headPanel(); },
  // v3.0-D：模板引导内容（目标枝 / 辅助枝 / 半透明轮廓）
  tplGuideInfo() {
    let silhouette = null, extras = 0, meshes = 0;
    tplGroup.traverse(m => { if (m.isMesh && m.geometry?.type === 'ShapeGeometry') silhouette = { opacity: m.material.opacity, transparent: m.material.transparent }; if (m.isMesh) meshes++; if (m.isLine && m.material.color?.getHex() === 0x7a6f60) extras++; });
    return { children: tplGroup.children.length, meshes, silhouette, extras };
  },
  vesselInfo: () => { const v = vessel(); return { key: v._key, height: v.height, openR: v.openR, kenzan: !!v.kenzan, size: v.size, bottomY: v.bottomY, waterY: v.waterY, pinned: !!v.pinned }; },
  stemInfo: id => ({ ...objects.get(id)?.info }),
  addStem, undo, redo, setView, select, setTemplate, startChallenge, demoThree, applyLight, applyQuality, loadDemo,
  enterAppreciate, leaveAppreciate, appreciateFrame,
  appreciateOpen: () => appreciateOpen(),
  appreciateState: () => appreciateSnapshot(),
  frameHookCount: () => frameHooks.length,
  // v3.2：未知器皿名不再崩溃（回退并提示，不留空撤销步）
  setVessel: k => { if (!VESSELS[k] || typeof VESSELS[k].build !== 'function') { hooks.onUnknownVessel(k, app.state.vessel); return false; } if (app.state.vessel === k) { setView('front', true); return true; } const ok = switchVessel(k); setView('front', true); return ok; },
  // v3.3：瓷瓶釉色 / 小口瓶容量
  setGlaze: g => { record(); app.state.glaze = g; sync(); return app.vessel._glaze; },
  mouthLoad: () => mouthLoad(),
  get lastMouthFull() { return app.lastMouthFull || null; },
  vesselExtra: () => { const v = vessel(); return { glaze: v._glaze ?? null, throatR: v.throatR ?? null, mouthR: v.mouthR ?? null, mass: v.mass, visualH: v.visualH ?? v.height, baseR: v.baseR }; },
  // v3.2：场景 / 展台 / 扫描花
  setScene: n => setScene(n), setPlinth: id => setPlinth(id), scenePrefs: () => scenePrefs(), get scene() { return currentScene(); }, stageInfo,
  scanStatus, ensureScan: t => ensureScan(t), lenRange: id => lenRange(stemById(id)), renderThumb: k => renderThumb(k),
  scanInfo(id) {
    const s = stemById(id), o = objects.get(id); if (!s || !o?.plant || !isScanType(s.type)) return null;
    const sc = o.plant.userData.scan; let leaves = 0, heads = 0, tris = 0, minLeafY = Infinity, nan = 0, interleaved = 0;
    o.root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    o.plant.traverse(m => { if (!m.isMesh) return; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (m.userData.scanRole === 'leaf' && m.visible) { leaves++; const p = g.attributes.position; for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y < minLeafY) minLeafY = v.y; } }
      if (m.userData.scanRole === 'head') heads++;
      for (const a of Object.values(g.attributes)) { if (a.isInterleavedBufferAttribute) interleaved++; const arr = a.array; for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) { nan++; break; } } });
    const tint = o.plant.userData.accent?.find(m => m.userData?.tint)?.userData.tint;
    // 扫描花头 + 程序茎：接缝（程序茎顶圈中心）的世界坐标
    let seamWorld = null; const ps = o.plant.getObjectByName('proc_stem');
    if (ps) { const p = ps.geometry.attributes.position, c = new THREE.Vector3(), n = 13; for (let i = p.count - n; i < p.count; i++) c.add(v.fromBufferAttribute(p, i)); seamWorld = c.multiplyScalar(1 / n).applyMatrix4(ps.matrixWorld).toArray(); }
    return { procStem: !!sc?.procStem, seam: sc?.seam || null, seamWorld, keptLeaves: sc?.leaves || null, leafTemplate: sc?.leafTemplate || null, leafTris: sc?.leafTris ?? null, pending: !!sc?.pending, cutY: sc?.cutY, stripCm: sc?.stripCm ?? null, strippedHeads: sc?.strippedHeads || [], stripped: sc?.stripped || [], waterHidden: sc?.waterHidden || [], nanAttrs: nan, interleaved, leafMeshes: leaves, headMeshes: heads, triangles: Math.round(tris),
      minLeafWorldY: isFinite(minLeafY) ? minLeafY : null, waterY: app.vessel.waterY, insertVisible: o.insert.visible, headScale: s.headScale || 1, tintStrength: tint ? tint.uTintStrength.value : null, tint: tint ? '#' + tint.uTint.value.getHexString() : null, params: scanParams({ ...s }, o), length: s.length };
  },
  update: (id, patch) => { const s = stemById(id); Object.assign(s, patch); sync(); return { ...s }; },
  undoDepth: () => undoStack.length,
  screenOf(id, what = 'mid') {
    const o = objects.get(id); let p;
    if (what === 'tip') { updateGizmo(); p = tipKnob.getWorldPosition(new THREE.Vector3()); }
    else if (what === 'ring') { updateGizmo(); p = ringKnob.getWorldPosition(new THREE.Vector3()); }
    else if (what === 'height') { updateGizmo(); p = hKnob.getWorldPosition(new THREE.Vector3()); }
    else if (what === 'bend') { updateGizmo(); p = bKnob.getWorldPosition(new THREE.Vector3()); }
    else if (what === 'com') { p = comBall.position.clone(); }
    else { const s = stemById(id); o.root.updateMatrixWorld(true); p = midWorld(s, o, typeof what === 'number' ? what : 0.5); }
    p.project(camera); const r = canvas.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  },
  /** 屏幕坐标处会被点中的花枝 id（e2e 用来确认拖动起点确实落在目标花枝上） */
  pickAt: (x, y) => { camera.updateMatrixWorld(); return pickStem({ clientX: x, clientY: y }); },
  // 瓶内茎段最外点到瓶壁的余量（>0 表示未穿壁）
  wallClearance(id) {
    const v = vessel(), s = stemById(id), o = objects.get(id), info = o.info, p = o.pose;
    if (v.kenzan) return { kenzan: true, x: s.x, z: s.z, pitch: v.kenzan.pitch };
    const d = dirOf(p.tilt, p.rot); let min = Infinity;
    for (let k = 0; k <= 20; k++) { const t = info.lin * k / 20, qx = p.x - d[0] * t, qy = v.height - d[1] * t, qz = p.z - d[2] * t; min = Math.min(min, v.innerR(qy) - o.plant.userData.stemR - Math.hypot(qx, qz)); }
    return { min, lin: info.lin, tilt: s.tilt, poseTilt: p.tilt, bottomY: v.height - d[1] * info.lin };
  },
  /** v3.2：整枝几何（含叶、扫描网格、插入圆柱）在瓶口以下的顶点离瓶内壁的最大越界（cm，>0 = 穿出瓶壁）。按网格分项。 */
  vesselPoke(id) {
    const v = vessel(), o = objects.get(id); if (!o?.plant || v.kenzan || !v.innerR) return null;
    o.root.updateMatrixWorld(true); const w = new THREE.Vector3(); let worst = -Infinity; const parts = {};
    const rim = v.height - 0.05;
    // crossing：同一网格既有在瓶内（瓶口以下、内壁以内）的顶点，又有瓶口 0.6 cm 以下却在内壁以外的顶点 = 穿出瓶壁
    let crossing = 0;
    const scanMesh = m => { if (!m.isMesh || !m.visible || !m.geometry?.attributes?.position) return; const p = m.geometry.attributes.position; let mx = -Infinity, at = null, inside = false, out = false;
      const mats = m.isInstancedMesh ? Array.from({ length: m.count }, (_, i) => { const M = new THREE.Matrix4(); m.getMatrixAt(i, M); return M.premultiply(m.matrixWorld); }) : [m.matrixWorld];
      for (const M of mats) for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(p, i).applyMatrix4(M); if (w.y >= rim || w.y < 0) continue; const d = Math.hypot(w.x, w.z) - v.innerR(w.y);
        if (d < 0) inside = true; if (w.y < rim - 0.6 && d > 0.02) out = true; if (d > mx) { mx = d; at = [+w.x.toFixed(2), +w.y.toFixed(2), +w.z.toFixed(2)]; } }
      if (mx > -Infinity) { const k = (m === o.insert ? 'insert' : m.userData.scanRole || m.name || m.type) + (m.isInstancedMesh ? '[inst]' : ''); const x = inside && out;
        if (x) crossing++; if (!parts[k] || parts[k].d < mx) parts[k] = { d: +mx.toFixed(3), at, crossing: x || parts[k]?.crossing || false }; if (mx > worst) worst = mx; } };
    o.plant.traverse(scanMesh); if (o.insert?.visible) scanMesh(o.insert);
    return { worst: worst === -Infinity ? null : +worst.toFixed(3), crossing, parts, wallR: o.plant.userData.wallR ?? null, stemR: o.plant.userData.stemR, pose: o.pose && { tilt: o.pose.tilt, x: o.pose.x, z: o.pose.z, lin: o.pose.lin } };
  },
  /** 世界点 → 画布像素 */
  projectPoint(a) { const p = new THREE.Vector3(...a).project(camera); const r = canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, w: r.width, h: r.height, top: r.top }; },
  cameraInfo() { const t = controls.target, d = camera.position.clone().sub(t); const L = d.length(), el = Math.asin(d.y / L) / D2R, az = Math.atan2(d.x, d.z) / D2R; return { fov: camera.fov, dist: L, elev: el, az, elevDeg: el, azDeg: az, target: t.toArray(), view: view.current, tween: !!view.tween }; },
  /** v3.2：瓶内入水段材质（隔玻璃看到的茎） */
  insertLook(id) { const o = objects.get(id); if (!o?.insert) return null; const m = o.insert.material, b = o.plant.userData.stemMat, h = {}, h0 = {}; m.color.getHSL(h); b.color.getHSL(h0); return { visible: o.insert.visible, submerged: !!m.userData.submerged, shared: m === b, color: '#' + m.color.getHexString(), l: h.l, s: h.s, l0: h0.l, s0: h0.s, emissive: m.emissive ? m.emissive.getHexString() : null, receiveShadow: o.insert.receiveShadow }; },
  saveWork, loadWork, exportJSON, workData, listWorks: loadWorks, deleteWork,
  // v3.0-B
  features: FEATURES, flowerData, fieldOf: (t, k) => fieldOf(t, k), shoppingList: currentList, openInfo,
  screenshot, postcard, renderImage,
  setWind: on => { settings.wind = on; document.querySelector('#t-wind').checked = on; },
  swayOf: id => { const o = objects.get(id); return { x: o.sway.rotation.x, z: o.sway.rotation.z }; },
  camera, controls, frameClose(target, dist, dir = [0.25, 0.35, 1]) { view.tween = null; const t = new THREE.Vector3(...target); const d = new THREE.Vector3(...dir).normalize(); camera.position.copy(t).addScaledVector(d, dist); controls.target.copy(t); controls.update(); },
  texTimes, texturesPending, texturesReady: () => texturesReady().then(() => true),
  buildTime: (type, len) => { const t = performance.now(); const g = buildPlant(type, len || PLANTS[type].defLen, 5); const dt = performance.now() - t; let v = 0; g.traverse(o => { if (o.isMesh) v += o.geometry.attributes.position.count * (o.isInstancedMesh ? o.count : 1); }); g.traverse(x => { if (x.isMesh) { x.geometry.dispose(); if (x.isInstancedMesh) x.dispose(); } }); for (const m of g.userData.accent || []) m.dispose(); return { ms: Math.round(dt), verts: v }; },
  tipHeight: id => tipOf(stemById(id)), totalHeight, nudgeHeight, raiseAll, scaleAll,
  setStemHeight: (id, h) => { record(); const s = stemById(id); const r = setStemHeight(s, h); sync(); return { tip: tipOf(s), length: s.length, limit: r }; },
  // 用 AABB 之外的方法交叉校验：逐顶点求世界坐标最高点（不含摆动）
  exactTop(id) { const o = objects.get(id); const sw = [o.sway.rotation.x, o.sway.rotation.z]; o.sway.rotation.set(0, 0, 0); o.root.updateMatrixWorld(true); let m = -Infinity; const v = new THREE.Vector3(); o.plant.traverse(x => { if (x.isMesh && !x.isInstancedMesh) { const p = x.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(x.matrixWorld); if (v.y > m) m = v.y; } } }); o.sway.rotation.x = sw[0]; o.sway.rotation.z = sw[1]; return m; },
  headOf: id => stemGeomWorld(stemById(id)).head.toArray(),
  focusOf: id => {
    const o = objects.get(id);
    const f = o?.plant?.userData?.focus;
    if (!f) return stemGeomWorld(stemById(id)).head.toArray();
    o.plant.updateMatrixWorld(true);
    return f.clone().applyMatrix4(o.plant.matrixWorld).toArray();
  },
  focusDirOf: id => {
    const o = objects.get(id);
    const f = o?.plant?.userData?.focusDir;
    if (!f) return [0, 0.25, 1];
    o.plant.updateMatrixWorld(true);
    return f.clone().transformDirection(o.plant.matrixWorld).toArray();
  },
  // v3 物理
  timeSolve(force = false) { if (force) for (const o of objects.values()) o.defKey = ''; const t = performance.now(); solveAll(); afterChange(); return +(performance.now() - t).toFixed(2); },
  poseOf: id => { const p = objects.get(id)?.pose; return p && { x: p.x, z: p.z, tilt: p.tilt, rot: p.rot, lin: p.lin, thB: p.thB, thD: p.thD, rest: p.rest, lean: p.lean, pushDeg: p.pushDeg, resting: !!p.info?.resting, casc: p.casc, chordTilt: p.chordTilt, cascadeLimited: !!p.cascadeLimited }; },
  // v3.0-D：垂枝检查——瓶口以下的茎点到瓶身内壁轮廓的最小水平余量（cm，含 0.9 cm 壁厚）与最低点高度
  hangCheck(id) {
    const o = objects.get(id), v = vessel(); if (!o?.poly) return null;
    let clear = Infinity, minY = Infinity;
    for (const q of o.poly) { minY = Math.min(minY, q[1]); if (q[1] < v.height && q[1] > v.bottomY - 1) clear = Math.min(clear, Math.hypot(q[0], q[2]) - v.innerR(Math.max(q[1], v.bottomY)) - 0.9); }
    return { clear: isFinite(clear) ? clear : null, minY, rim: v.height };
  },
  get stability() { const stab = analysis.stab; return stab && { margin: stab.margin, off: stab.off, tips: stab.tips, com: stab.com, mass: stab.mass, r: stab.r, label: stab.support.label, water: stab.support.water, valid: stab.valid }; },
  settle, settleAll, settleTilt: id => settleTilt(stemById(id)), droopDeg,
  setWater: f => { record(); app.state.water = clamp(f, 0, 1); sync(); return vessel().waterY; },
  midOf: id => midWorld(stemById(id), objects.get(id)).toArray(),
  // 茎是否真的弯了：中段到入口-花头连线的距离
  bendOffset(id) { const s = stemById(id), o = objects.get(id); const q = { ...o.spine.sample(s.length * 0.5) }, e = { ...o.spine.sample(s.length) }; const L = Math.hypot(e.cy, e.cz) || 1; return (q.cy * e.cz - q.cz * e.cy) / L * -1; },
  // v3.0-C′：资源 / 渲染统计（泄漏回归测试）
  renderNow() { renderNow(); return { ...renderer.info.memory }; },
  triangles() { renderNow(); return renderer.info.render.triangles; },
  /** 花枝几何三角形数（遍历每枝的可见网格，实例化按实例数计；不含器皿 / 展台） */
  /** 干净出图：clean(true) 隐藏重叠红圈 / 调试 UI（也可用 URL ?clean） */
  clean(on = true) { return setCleanRender(on); },
  /** 整个场景（花枝 + 器皿 + 展台 + 背景，可见网格，每个几何只算一次绘制）的三角形数；不含阴影 pass 的重复绘制 */
  sceneTriangles() {
    let n = 0;
    mainScene.traverseVisible(m => { if (!m.isMesh || !m.geometry) return; const g = m.geometry; const c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += c * (m.isInstancedMesh ? m.count : 1); });
    return Math.round(n);
  },
  stemTriangles() {
    let n = 0;
    for (const o of objects.values()) o.root?.traverseVisible(m => { if (!m.isMesh || !m.geometry) return; const g = m.geometry; const c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += c * (m.isInstancedMesh ? m.count : 1); });
    return Math.round(n);
  },
  memory: () => ({ ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 }),
  loopStats: () => ({ ...loopStats }),
  objectCount: () => objects.size,
  /** v3.4：?fps 角标的统计（没带 ?fps 时为 null） */
  frameStats: () => (fpsStats ? { ...fpsStats } : null),
  // v3.4：意向卡 / 触控 / 设备档位
  intentCard: (opts) => loadIntent().then(m => m.intentCardURL(opts)),
  intentRows: () => loadIntent().then(m => { const { L, rows } = m.cardRows(); return { kinds: L.kinds, stems: L.stems, rows, vessel: m.vesselName() }; }),
  get dragging() { return app.drag ? app.drag.kind : null; },
  touchCount: () => touchCount(),
  device: () => ({ isMobile, isMobileGpu, dpr: renderer.getPixelRatio(), shadowMap: currentScene() === 'miniature' ? stageInfo()?.shadowMap : keyLight.shadow.mapSize.x, post: stageInfo()?.passes ?? null }),
  get view() { return view.current; },
};
// 测试钩子直接改场景时也要重画（按需渲染）
for (const k of Object.keys(hooksApi)) {
  const d = Object.getOwnPropertyDescriptor(hooksApi, k);
  if (typeof d.value === 'function' && !['memory', 'loopStats', 'objectCount', 'renderNow', 'frameStats', 'intentCard', 'intentRows', 'touchCount', 'device'].includes(k)) {
    const f = d.value;
    hooksApi[k] = function (...a) { const r = f.apply(this, a); invalidate(2); return r; };
  }
}
window.__ikebana = hooksApi;
if (new URLSearchParams(location.search).has('clean')) setCleanRender(true);

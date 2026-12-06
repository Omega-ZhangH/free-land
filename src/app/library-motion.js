// 花材库卡片的轻量动态预览：相机左右轻摆、茎叶随风、窗光缓移、墙面淡淡的窗格光。
// 数学部分都是纯函数（无 DOM / WebGL），方便 node 测试；渲染共用一个离屏 WebGLRenderer。
import * as THREE from 'three';
import { PLANTS, buildPlant } from '../plants.js';
import { ensureScan, scanStatus, onScanLoaded, buildScanPlant } from '../scan/scanStems.js';

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;

/** 卡片的动态花材类型：扫描 / 家族卡优先使用 motionType。 */
export function resolveMotionType(card) {
  return card?.dataset?.motionType || card?.dataset?.type || '';
}

export const params = Object.freeze({
  yawAmplitude: 12 * D2R, // 相机左右摆 ±12°，不转整圈
  period: 24,             // 一个来回 24 秒
  dollyAmplitude: 0.02,   // 呼吸推拉 ±2%
  swayHead: 1 * D2R,      // 花头轻摆
  swayLeaf: 2.8 * D2R,    // 叶子摆得更多
  windPeriod: 6,
  lightPeriod: 40,        // 窗光 40 秒缓移
  resumeDelay: 3,         // 松手 3 秒后再动
  easeIn: 1,              // 1 秒缓入
  maxCards: 6,            // 每帧最多渲染 6 张卡
  fps: 30, fpsCoarse: 20,
});

/** 相机偏航角（弧度）：正弦来回，幅度恒定 ≤ yawAmplitude */
export const yaw = (t, reduced = false) => reduced ? 0 : params.yawAmplitude * Math.sin(TAU * t / params.period);
/** 相机距离倍数 */
export const dolly = (t, reduced = false) => reduced ? 1 : 1 + params.dollyAmplitude * Math.sin(TAU * t / params.period + Math.PI / 2);
/** 风摆角（弧度）：每枝 / 每片叶子相位不同，叶子幅度大于花头 */
export const sway = (t, phase = 0, isLeaf = false, reduced = false) => {
  if (reduced) return 0;
  const a = isLeaf ? params.swayLeaf : params.swayHead;
  const w = TAU * t / params.windPeriod + phase;
  return a * (0.8 * Math.sin(w) + 0.2 * Math.sin(2.3 * w + 1.1));
};
/** 窗光方向（单位尺度，乘以花的尺寸用）：从左上前方缓慢平移 */
export const lightPosition = (t) => {
  const a = TAU * t / params.lightPeriod;
  return { x: -0.9 + 0.55 * Math.sin(a), y: 1.4 + 0.15 * Math.cos(a), z: 1.1 + 0.2 * Math.sin(a + 1.2) };
};
/** 墙面窗格光的横向偏移（与灯光同周期） */
export const windowOffset = (t) => 0.12 * Math.sin(TAU * t / params.lightPeriod);
/** 0→1 平滑缓入 */
export const easeRamp = (e) => e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e);
/**
 * 暂停状态机（now 用真实时间秒）：按住期间完全停；最后一次松手 / 滚轮 / 按键后 resumeDelay 秒开始缓入。
 * @param {number} now
 * @param {{held?: boolean, lastActive?: number, reduced?: boolean}} s
 */
export function pauseState(now, s = {}) {
  if (s.reduced) return { paused: true, amp: 0 };
  if (s.held) return { paused: true, amp: 0 };
  const since = now - (s.lastActive ?? -Infinity);
  if (since < params.resumeDelay) return { paused: true, amp: 0 };
  return { paused: false, amp: easeRamp((since - params.resumeDelay) / params.easeIn) };
}

/** 墙面贴图：暖色竖向渐变 + 很淡的四格窗光（柔边，对比约 8%） */
function wallTexture() {
  const W = 256, H = 256, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f4efe6'); g.addColorStop(1, '#ece5d8');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.filter = 'blur(6px)';
  x.fillStyle = 'rgba(255,250,236,0.10)';
  const px = 70, py = 40, pw = 48, ph = 60, gap = 8;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) x.fillRect(px + i * (pw + gap), py + j * (ph + gap), pw, ph);
  x.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

let manager;
export function initLibraryMotion() {
  if (manager || typeof document === 'undefined') return manager;
  const q = new URLSearchParams(location.search);
  const disabled = q.get('libmotion') === '0';
  const forced = q.has('libmotionT') ? Number(q.get('libmotionT')) : null;
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const coarse = () => !!window.matchMedia?.('(pointer: coarse)').matches || innerWidth < 760;
  const dpr = () => coarse() ? 1 : Math.min(devicePixelRatio || 1, 1.25);
  const nowSec = () => performance.now() / 1000;

  const st = { reduced: !!media?.matches, held: false, lastActive: -Infinity, paused: false, amp: 1, clock: forced ?? 0, visibleCount: 0, staticDone: false };
  let lastScroll = -Infinity;
  const cards = new Map(), protos = new Map();
  // ?libprof=1：记录各阶段耗时，用来给长任务归因（默认关闭，零开销）
  const prof = q.has('libprof') ? (window.__libMotionProf = []) : null;
  const timed = (kind, fn) => { if (!prof) return fn(); const t0 = performance.now(); try { return fn(); } finally { prof.push({ kind, start: t0, dur: performance.now() - t0 }); } };
  // 实物扫描卡：下载 / 建模都只在「滚动停 ≥500 ms + 浏览器空闲」时做，并且分片：
  // 一次空闲只做一步（下载一种 → 建一个原型 → 装一张卡），做完再等下一次空闲。
  const SCAN_IDLE_MS = 500;
  const scanCap = () => coarse() ? 2 : Infinity; // 手机同一时间最多 2 张扫描卡在动
  const scanQueue = [], setupQueue = []; let scanBusy = false, idleArmed = false, capped = false;
  const scrollIdle = () => performance.now() - lastScroll >= SCAN_IDLE_MS;
  const ric = window.requestIdleCallback ? (fn => window.requestIdleCallback(fn, { timeout: 1500 })) : (fn => setTimeout(() => fn({ timeRemaining: () => 8, didTimeout: true }), 50));
  const liveScans = () => [...cards.values()].filter(x => x.scan && x.root && x.visible).length;
  const armIdle = () => {
    if (idleArmed || disabled || capped || (!scanQueue.length && !setupQueue.length)) return;
    idleArmed = true;
    const wait = () => {
      const left = SCAN_IDLE_MS - (performance.now() - lastScroll);
      if (left > 0) { setTimeout(wait, left + 16); return; }
      ric(dl => { idleArmed = false; if (!scrollIdle()) { armIdle(); return; } scanStep(dl); armIdle(); });
    };
    wait();
  };
  function scanStep(dl) {
    // 先装已下载好的卡（每次空闲最多一张），装满上限就不再装
    while (setupQueue.length) {
      const card = setupQueue.shift(), x = cards.get(card);
      if (!x || x.root || !card.isConnected || !x.visible) continue;
      if (liveScans() >= scanCap()) { setupQueue.unshift(card); capped = true; return; }
      const p = PLANTS[x.type];
      if (!protos.has(x.type)) { // 这一步只建原型，装卡留到下一次空闲
        protos.set(x.type, timed('build-scan', () => buildScanPlant(x.type, p.defLen, { cutY: -2, stripCm: null })));
        setupQueue.unshift(card); return;
      }
      cards.delete(card); io.unobserve(card); timed('scan-card-setup', () => build(card));
      const y = cards.get(card); if (y) y.visible = true;
      schedule(); return;
    }
    if (scanBusy || !scanQueue.length) return;
    if (liveScans() >= scanCap()) { capped = true; return; }
    // 只下载此刻还在视口里的扫描卡；滑走了的等它再进来时重新排队
    const wanted = t => [...cards.values()].some(x => x.type === t && x.scan && !x.root && x.visible);
    while (scanQueue.length && !wanted(scanQueue[0])) scanQueue.shift();
    if (!scanQueue.length) return;
    const type = scanQueue.shift();
    if (scanStatus(type) === 'ready' || scanStatus(type) === 'error') return;
    scanBusy = true; const t0 = performance.now();
    ensureScan(type, { silent: true }).finally(() => { prof?.push({ kind: 'scan-inflight', type, start: t0, dur: performance.now() - t0 }); scanBusy = false; armIdle(); });
  }
  const queueScan = type => {
    if (disabled) return;
    if (scanStatus(type) === 'ready') { for (const [card, x] of cards) if (x.type === type && !x.root && x.visible && !setupQueue.includes(card)) setupQueue.push(card); armIdle(); return; }
    if (scanStatus(type) === 'error' || scanQueue.includes(type)) return;
    scanQueue.push(type); armIdle();
  };
  onScanLoaded((type, ok) => {
    if (ok) queueScan(type); // 下载好了也不立即建模：排进空闲队列
  });
  let renderer, scene, camera, light, wallTex, raf = 0, last = 0, round = 0;

  function ensure() {
    if (renderer || disabled) return;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true }); } catch { return; }
    renderer.setPixelRatio(dpr());
    renderer.setSize(160, 200, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1ece2);
    camera = new THREE.PerspectiveCamera(30, 0.8, 0.5, 2000);
    scene.add(new THREE.HemisphereLight(0xfff8ed, 0x9c8c74, 1.2));
    light = new THREE.DirectionalLight(0xfff1da, 2.3);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.radius = 4;
    scene.add(light, light.target);
    wallTex = wallTexture();
  }

  // 每张卡一个小场景组：花 + 地面 + 墙（墙地都接阴影）
  function build(card) {
    if (cards.has(card)) return;
    const type = resolveMotionType(card), p = PLANTS[type];
    const thumb = card.querySelector('.thumb');
    if (!p || !thumb) return;
    if (p.scan && (scanStatus(type) !== 'ready' || !protos.has(type))) {
      const entry = { type, root: null, visible: false, scan: true }; cards.set(card, entry);
      io.observe(card);
      return;
    }
    ensure(); if (!renderer) return;
    let proto = protos.get(type);
    if (!proto) { proto = timed(p.scan ? 'build-scan' : 'build-proc', () => p.scan ? buildScanPlant(type, p.defLen, { cutY: -2, stripCm: null }) : buildPlant(type, p.defLen, 7, p.colors[0], 1)); protos.set(type, proto); }
    const plant = timed('clone', () => proto.clone(true));
    if (plant.userData.faceAxis) plant.rotation.y = Math.PI / 2;
    const root = new THREE.Group();
    root.add(plant);
    const box = new THREE.Box3().setFromObject(plant);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const H = Math.max(size.y, 1), R = Math.max(size.x, size.z, H * 0.3);
    // 叶子：材质名 / 节点名带 leaf，或包围盒中心低于 60% 株高的网格
    const leaves = [];
    let idx = 0;
    plant.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      const nm = `${o.name} ${o.material?.name || ''} ${o.userData?.part || ''}`;
      const cy = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).y;
      if (/leaf|foliage|叶/i.test(nm) || (cy - box.min.y) < H * 0.6) {
        leaves.push({ o, base: o.rotation.clone(), phase: (idx++) * 0.9 });
      }
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8), new THREE.MeshBasicMaterial({ color: 0xf1ece2, toneMapped: false }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(center.x, box.min.y - 0.05, center.z);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8), new THREE.ShadowMaterial({ opacity: 0.16 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(center.x, box.min.y - 0.045, center.z); shadow.receiveShadow = true;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, H * 3), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }));
    wall.position.set(center.x, box.min.y + H * 1.2, box.min.z - R * 0.6); wall.receiveShadow = true;
    // 墙面也叠一层只接阴影的透明面：花影投在墙上，随窗光移动
    const wallShadow = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, H * 3), new THREE.ShadowMaterial({ opacity: 0.14 }));
    wallShadow.position.copy(wall.position); wallShadow.position.z += 0.02; wallShadow.receiveShadow = true;
    root.add(ground, shadow, wall, wallShadow);
    root.visible = false;
    scene.add(root);
    const t15 = Math.tan(15 * D2R);
    const dist = Math.max(H / (2 * t15), size.x / (2 * t15 * 0.8)) * 1.1 + size.z / 2;
    const canvas = document.createElement('canvas');
    canvas.className = 'lib-motion-canvas';
    canvas.width = Math.round(160 * dpr()); canvas.height = Math.round(200 * dpr());
    thumb.appendChild(canvas);
    cards.set(card, { type, root, plant, plantBase: plant.rotation.clone(), leaves, center, H, R, dist, wallMat: wall.material, canvas, phase: cards.size * 1.73, visible: false, scan: !!p.scan });
    io.observe(card);
  }

  function renderOne(x, t) {
    const a = st.amp, r = st.reduced;
    for (const y of cards.values()) if (y.root) y.root.visible = y === x;
    // 整枝随风轻摆（花头幅度），叶子在原有姿态上再加更大的摆
    x.plant.rotation.set(x.plantBase.x + sway(t, x.phase, false, r) * a * 0.5, x.plantBase.y, x.plantBase.z + sway(t, x.phase + 0.6, false, r) * a);
    for (const l of x.leaves) l.o.rotation.set(l.base.x, l.base.y, l.base.z + sway(t, x.phase + l.phase, true, r) * a);
    // 相机绕花左右摆 + 呼吸推拉
    const ang = yaw(t, r) * a, d = x.dist * (1 + (dolly(t, r) - 1) * a);
    const ty = x.center.y;
    camera.position.set(x.center.x + Math.sin(ang) * d, ty + x.H * 0.05, x.center.z + Math.cos(ang) * d);
    camera.lookAt(x.center.x, ty, x.center.z);
    // 窗光缓移，阴影跟着走
    const L = lightPosition(r ? 0 : t), s = Math.max(x.H, x.R) * 1.6;
    light.position.set(x.center.x + L.x * s, x.center.y + L.y * s, x.center.z + L.z * s);
    light.target.position.copy(x.center); light.target.updateMatrixWorld(); light.updateMatrixWorld();
    const sc = light.shadow.camera, e = Math.max(x.H, x.R) * 1.8;
    sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 0.5; sc.far = s * 5; sc.updateProjectionMatrix();
    wallTex.offset.x = r ? 0 : windowOffset(t);
    st.renders = (st.renders || 0) + 1; timed(x.scan ? 'render-scan' : 'render', () => renderer.render(scene, camera));
    const ctx = x.canvas.getContext('2d');
    ctx.drawImage(renderer.domElement, 0, 0, x.canvas.width, x.canvas.height);
  }

  function visibleList() {
    let n = 0; const cap = scanCap();
    return [...cards.values()].filter(x => x.visible && x.root?.parent && (!x.scan || n++ < cap));
  }

  function tick(now) {
    raf = 0;
    if (disabled || document.hidden) return;
    const vis = visibleList();
    st.visibleCount = vis.length;
    if (!vis.length) return;
    // 滚动中先不画（滚动停 150 ms 后再画），保证手机滚动不掉帧
    if (performance.now() - lastScroll < 150) { raf = requestAnimationFrame(tick); return; }
    const fps = coarse() ? params.fpsCoarse : params.fps;
    if (now - last < 1000 / fps - 1) { raf = requestAnimationFrame(tick); return; }
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    const ps = pauseState(nowSec(), st);
    st.paused = ps.paused; st.amp = st.reduced ? 0 : ps.amp;
    document.body.classList.toggle('lib-motion-paused', st.paused);
    if (st.reduced) {
      // 减少动态：每张可见卡只画一帧静态，然后停
      // 按卡记录：之后新出现/重建的卡也只补画一次
      vis.forEach(x => { if (x.staticDrawn !== x.root) { renderOne(x, 0); x.staticDrawn = x.root; } });
      st.staticDone = true;
      return;
    }
    if (forced != null) st.clock = forced;
    else st.clock += dt * st.amp; // 暂停时时钟也停：相机、灯光、风全部定格
    if (st.amp > 0 || !st.drawnOnce) {
      const n = Math.min(params.maxCards, vis.length);
      for (let i = 0; i < n; i++) renderOne(vis[(round + i) % vis.length], st.clock);
      round = (round + n) % vis.length;
      st.drawnOnce = true;
    }
    raf = requestAnimationFrame(tick);
  }
  const schedule = () => { if (!raf && !disabled && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };

  const io = new IntersectionObserver(es => {
    for (const e of es) { const x = cards.get(e.target); if (x) { x.visible = e.isIntersecting; if (e.isIntersecting && x.scan && !x.root) queueScan(x.type); } }
    st.drawnOnce = false; st.staticDone = false;
    capped = false; armIdle();
    schedule();
  });
  const scan = () => {
    // 换分类后旧卡片被移除：把它们的场景组摘掉
    for (const [card, x] of cards) if (!card.isConnected) { io.unobserve(card); scene?.remove(x.root); cards.delete(card); }
    document.querySelectorAll('#cards .card[data-type], #cards .card[data-motion-type]').forEach(card => {
      const type = resolveMotionType(card), old = cards.get(card);
      if (old && old.type !== type) {
        io.unobserve(card); if (old.root) scene?.remove(old.root);
        old.canvas?.remove(); cards.delete(card);
      }
      build(card);
    });
    schedule();
  };

  const down = () => { st.held = true; st.lastActive = nowSec(); schedule(); };
  const up = () => { st.held = false; st.lastActive = nowSec(); schedule(); };
  document.addEventListener('scroll', () => { lastScroll = performance.now(); }, { capture: true, passive: true });
  const poke = () => { st.lastActive = nowSec(); schedule(); };
  ['pointerdown', 'touchstart'].forEach(ev => document.addEventListener(ev, down, true));
  ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(ev => document.addEventListener(ev, up, true));
  ['wheel', 'keydown'].forEach(ev => document.addEventListener(ev, poke, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', schedule);
  media?.addEventListener?.('change', e => { st.reduced = e.matches; st.staticDone = false; cards.forEach(x => { x.staticDrawn = null; }); st.drawnOnce = false; schedule(); });
  document.body.classList.toggle('lib-motion-reduced', st.reduced);
  const host = document.querySelector('#cards');
  if (host) new MutationObserver(scan).observe(host, { childList: true, subtree: true });
  scan();

  manager = {
    params,
    setTime(sec) { st.clock = Number(sec) || 0; st.drawnOnce = false; schedule(); },
    pauseNow() { down(); },
    release() { up(); },
    state: () => ({ renders: st.renders || 0, clock: st.clock, amp: st.amp, paused: st.paused, reduced: st.reduced, running: !!raf, visibleCount: st.visibleCount, cards: cards.size }),
  };
  window.__libMotion = manager;
  return manager;
}

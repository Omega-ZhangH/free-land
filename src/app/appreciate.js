// 整枝赏花：复用工作台的同一块画布和同一条渲染循环。
// 只藏起器皿、地面和编辑手柄，不另建 renderer，也不改作品数据。
import { Box3, Fog, Color, Group, HemisphereLight, DirectionalLight } from 'three';
import { PLANTS, buildPlant, refreshPlantOpening } from '../plants.js';
import { scene, camera, controls, renderer, frameHooks, invalidate, disposeTree, view, resize } from './renderer.js';
import { app, selected } from './store.js';
import { $ } from './util.js';
import { closeModal } from './modal.js';
import { clampPlantOpening, plantOpeningLabels, plantOpeningPhase } from './plant-opening.js';
import { appreciateSpec, appreciateCamera, appreciateRoute, appreciateColors, APPRECIATE_HASH } from './appreciate-logic.js';

const rig = new Group();
rig.name = 'appreciate-rig';
rig.visible = false;
const hemi = new HemisphereLight(0xfffff4, 0x738068, 2.25);
const key = new DirectionalLight(0xfff8e5, 3);
key.position.set(48, 108, 72);
const fill = new DirectionalLight(0xffffff, 2.5);
fill.position.set(-72, 72, -36);
const rim = new DirectionalLight(0xd6e5dd, 0.6);
rim.position.set(-36, 24, 60);
for (const light of [key, fill, rim]) light.castShadow = false;
rig.add(hemi, key, fill, rim);
scene.add(rig);

let plant = null;
let playing = false;
let playedOut = false;
let opening = 0.62;
let active = false;
let spec = null;
let saved = null;
let home = null;
let narrow = false;

frameHooks.push((_t, dt) => {
  if (!active || !playing || !spec?.bloom || !plant) return false;
  opening = Math.min(1, +(opening + dt * 0.045).toFixed(4));
  refreshPlantOpening(plant, { opening });
  paintReadout();
  if (opening >= 0.999) {
    opening = 1;
    playing = false;
    playedOut = true;
    paintPlay();
  }
  return true;
});

function bloomUi(on) {
  for (const id of ['#appreciate-line', '#appreciate-open', '#appreciate-scale', '#appreciate-play', '#appreciate-colors']) {
    $(id)?.classList.toggle('hidden', !on);
  }
}

function paintReadout() {
  const phase = plantOpeningPhase(spec.type, opening);
  const pct = Math.round(opening * 100);
  const phaseEl = $('#appreciate-phase');
  const valueEl = $('#appreciate-value');
  const slider = $('#appreciate-open');
  if (phaseEl) phaseEl.textContent = phase;
  if (valueEl) valueEl.textContent = `${pct}%`;
  if (slider && document.activeElement !== slider) slider.value = String(pct);
  paintPlay();
}

function paintPlay() {
  const btn = $('#appreciate-play');
  if (!btn) return;
  btn.textContent = playing ? '暂停' : (playedOut ? '重新绽放' : '自动绽放');
}

function paintSwatch(hex) {
  const id = appreciateColors(spec.type).find((c) => c.hex === (hex || '').toLowerCase())?.id || null;
  document.querySelectorAll('#appreciate-colors [data-color]').forEach((el) => {
    el.classList.toggle('active', el.dataset.color === id);
  });
}

function copyFor(type) {
  const p = PLANTS[type];
  const lily = type === 'lily';
  return {
    kicker: lily ? '花 材 习 作 / 01' : '花 材 习 作',
    title: lily ? '一枝之间' : (p?.name || '一枝'),
    lede: lily ? '百合，把时间轻轻展开。' : '整枝看看。',
  };
}

function applyPose(pose) {
  camera.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
  camera.fov = pose.fov;
  camera.updateProjectionMatrix();
  controls.minDistance = pose.minDistance;
  controls.maxDistance = pose.maxDistance;
  controls.maxPolarAngle = Math.PI * 0.87;
  controls.update();
  invalidate(2);
}

function frame(side = false) {
  if (!plant) return;
  const box = new Box3().setFromObject(plant);
  const pose = appreciateCamera(
    { minY: box.min.y, maxY: box.max.y },
    { narrow, side },
  );
  home = appreciateCamera({ minY: box.min.y, maxY: box.max.y }, { narrow, side: false });
  applyPose(pose);
}

function showPlant() {
  if (plant) {
    plant.removeFromParent();
    disposeTree(plant);
    plant = null;
  }
  plant = buildPlant(spec.type, spec.length, spec.seed, spec.color, spec.headScale, spec.bloom ? { opening: spec.opening } : undefined);
  plant.name = 'appreciate-plant';
  plant.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  rig.add(plant);
  if (spec.bloom) {
    opening = spec.opening;
    refreshPlantOpening(plant, { opening, color: spec.color });
  }
  paintSwatch(spec.color);
  paintReadout();
  frame(false);
}

export function appreciateOpen() {
  return active;
}

export function appreciateSnapshot() {
  return {
    active,
    type: spec?.type || null,
    opening: active && spec?.bloom ? opening : null,
    playing,
    canvases: document.querySelectorAll('canvas').length,
  };
}

export function appreciateFrame(side = false) {
  if (!active) return false;
  frame(!!side);
  return true;
}

export function enterAppreciate(type, stem = null) {
  if (!PLANTS[type] || active) return false;
  const modal = $('#info-modal');
  if (modal && !modal.classList.contains('hidden')) closeModal(modal);
  spec = appreciateSpec({
    type,
    defLen: PLANTS[type].defLen,
    colors: PLANTS[type].colors,
    stem,
  });
  narrow = window.innerWidth < 600;
  saved = {
    pos: camera.position.clone(),
    target: controls.target.clone(),
    fov: camera.fov,
    near: camera.near,
    view: view.current,
    manual: view.manual,
    minDistance: controls.minDistance,
    maxDistance: controls.maxDistance,
    maxPolarAngle: controls.maxPolarAngle,
    background: scene.background?.isColor ? scene.background.clone() : null,
    fog: scene.fog,
    exposure: renderer.toneMappingExposure,
    env: scene.environmentIntensity,
    hidden: [],
  };
  view.tween = null;
  app.drag = null;
  controls.enabled = true;
  for (const child of scene.children) {
    if (child === rig) continue;
    if (child.visible) {
      saved.hidden.push(child);
      child.visible = false;
    }
  }
  scene.background = new Color(0xe7e7df);
  scene.fog = null;
  scene.environmentIntensity = 0;
  renderer.toneMappingExposure = 1.13;
  scene.userData.directRender = true;
  rig.visible = true;
  app.appreciating = true;
  active = true;
  playing = false;
  document.body.classList.add('appreciating');
  $('#appreciate')?.classList.remove('hidden');
  const copy = copyFor(type);
  $('#appreciate-kicker').textContent = copy.kicker;
  $('#appreciate-title').textContent = copy.title;
  $('#appreciate-lede').textContent = copy.lede;
  bloomUi(spec.bloom);
  if (spec.bloom) {
    const labels = plantOpeningLabels(type);
    document.querySelectorAll('#appreciate-scale span').forEach((el, i) => {
      el.textContent = labels[i];
    });
    $('#appreciate-colors').replaceChildren(...appreciateColors(type).map(({ id, label, hex }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.color = id;
      button.className = `swatch ${id}`;
      button.setAttribute('aria-label', label);
      if (type !== 'lily') button.style.backgroundColor = hex;
      return button;
    }));
  }
  resize();
  try {
    showPlant();
  } catch (err) {
    console.error(err);
    leaveAppreciate(true);
    return false;
  }
  const h = new Box3().setFromObject(plant);
  const height = Math.max(12, h.max.y - h.min.y);
  scene.fog = new Fog(0xe7e7df, height * 2.6, height * 5.6);
  if (location.hash !== APPRECIATE_HASH) {
    history.pushState({ appreciate: { type, stem } }, '', APPRECIATE_HASH);
  }
  invalidate(3);
  return true;
}

export function leaveAppreciate(fromHistory = false) {
  if (!active) return false;
  playing = false;
  playedOut = false;
  if (plant) {
    plant.removeFromParent();
    disposeTree(plant);
    plant = null;
  }
  rig.visible = false;
  for (const child of saved?.hidden || []) child.visible = true;
  if (saved?.background) scene.background = saved.background;
  scene.fog = saved?.fog || null;
  scene.environmentIntensity = saved?.env ?? scene.environmentIntensity;
  renderer.toneMappingExposure = saved?.exposure ?? 1;
  scene.userData.directRender = false;
  if (saved) {
    camera.position.copy(saved.pos);
    controls.target.copy(saved.target);
    camera.fov = saved.fov;
    camera.near = saved.near;
    camera.updateProjectionMatrix();
    controls.minDistance = saved.minDistance;
    controls.maxDistance = saved.maxDistance;
    controls.maxPolarAngle = saved.maxPolarAngle;
    view.current = saved.view;
    view.manual = saved.manual;
    view.tween = null;
    controls.update();
  }
  app.appreciating = false;
  active = false;
  spec = null;
  saved = null;
  document.body.classList.remove('appreciating');
  $('#appreciate')?.classList.add('hidden');
  resize();
  invalidate(3);
  if (!fromHistory && location.hash === APPRECIATE_HASH) {
    if (history.state?.appreciate) history.back();
    else history.replaceState(history.state, '', `${location.pathname}${location.search}`);
  }
  return true;
}

function setOpening(value, { fromPlay = false } = {}) {
  if (!spec?.bloom || !plant) return;
  opening = clampPlantOpening(spec.type, value);
  if (!fromPlay) {
    playing = false;
    if (opening < 1) playedOut = false;
  }
  refreshPlantOpening(plant, { opening });
  paintReadout();
  invalidate(2);
}

function setPreviewColor(id) {
  if (!spec?.bloom || !plant) return;
  const hit = appreciateColors(spec.type).find((c) => c.id === id);
  if (!hit) return;
  spec.color = hit.hex;
  refreshPlantOpening(plant, { color: hit.hex });
  paintSwatch(hit.hex);
  invalidate(2);
}

export function initAppreciate() {
  const syncRoute = () => {
    const route = appreciateRoute(location.hash, selected());
    if (route) {
      const preview = history.state?.appreciate;
      const { type, stem } = preview?.type ? preview : route;
      enterAppreciate(type, stem);
    } else if (active) {
      leaveAppreciate(true);
    }
  };
  window.addEventListener('popstate', syncRoute);
  $('#appreciate-back')?.addEventListener('click', () => leaveAppreciate(false));
  $('#appreciate-reset')?.addEventListener('click', () => { if (home) applyPose(home); });
  $('#appreciate-open')?.addEventListener('input', (e) => setOpening(e.target.value / 100));
  $('#appreciate-play')?.addEventListener('click', () => {
    if (!spec?.bloom) return;
    if (!playing && playedOut) {
      opening = 0;
      playedOut = false;
    }
    playing = !playing;
    if (playing) refreshPlantOpening(plant, { opening });
    paintPlay();
    invalidate(2);
  });
  $('#appreciate-colors')?.addEventListener('click', (e) => {
    const button = e.target.closest('[data-color]');
    if (button) setPreviewColor(button.dataset.color);
  });
  $('#btn-appreciate')?.addEventListener('click', () => {
    const s = selected();
    if (s) enterAppreciate(s.type, s);
  });
  $('#info-appreciate')?.addEventListener('click', () => {
    const type = $('#info-modal')?.dataset.type;
    if (!type || !PLANTS[type]) return;
    const s = selected();
    closeModal($('#info-modal'));
    enterAppreciate(type, s && s.type === type ? s : null);
  });
  document.addEventListener('keydown', (e) => {
    if (active && e.key === 'Escape') leaveAppreciate(false);
  });
  syncRoute();
}

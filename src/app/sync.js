// 编辑后的统一刷新：state → 器皿 / 水位 / 花枝对象 / 物理求解 → 面板、HUD、评分、稳定性
import { PLANTS } from '../plants.js';
import { fallbackPlantType } from '../substitutes.js';
import { $ } from './util.js';
import { app, hooks } from './store.js';
import { invalidate } from './renderer.js';
import { setVessel, pruneObjects, solveAll, stemsRoot, vesselStale } from './solver.js';
import { computeOverlaps, computeStability, measure } from './overlays.js';
import { updateHistoryButtons } from './history.js';
import { updatePanel } from './panel.js';
import { updateScore } from './practice.js';
import { updateShopMini } from './shop-ui.js';
import { fit as fitStage } from './stage-host.js';

/** 旧作品或调试接口里残留的照片贴图 id：能替身就换，不能就去掉，避免求解时读到空花材。 */
function coerceRemovedPhotoStems() {
  const stems = app.state.stems;
  if (!stems?.length) return;
  let changed = false;
  const next = [];
  for (const s of stems) {
    if (s && PLANTS[s.type]) { next.push(s); continue; }
    changed = true;
    const alt = s && fallbackPlantType(s.type, PLANTS);
    if (!alt) continue;
    const p = PLANTS[alt];
    const color = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : p.colors[0];
    next.push({ ...s, type: alt, color });
  }
  if (!changed) return;
  app.state.stems = next;
  if (app.selectedId != null && !next.some(s => s.id === app.selectedId)) app.selectedId = null;
}
export function sync() {
  coerceRemovedPhotoStems();
  const st = app.state;
  if (vesselStale(st)) setVessel(st.vessel);
  if (st.water == null) st.water = 0.6;
  app.vessel.waterY = app.vessel.setWater ? app.vessel.setWater(st.water) : app.vessel.bottomY;
  pruneObjects(); // v3.0-C′：删除的花枝统一走 disposeStemObject（含拾取代理几何）
  solveAll();
  $('#empty-hint').classList.toggle('hidden', st.stems.length > 0);
  updatePanel();
  updateHistoryButtons();
  afterChange();
}
export function afterChange() {
  updateWorld();
  measure();
  computeOverlaps();
  updateScore();
  computeStability();
  updateShopMini();
  fitStage(); // v3.2：展台底座随器皿占地缩放，阴影视锥包住整束花
  invalidate(2);
}
function updateWorld() { stemsRoot.updateMatrixWorld(true); }
hooks.sync = sync;

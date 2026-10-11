// 编辑后的统一刷新：state → 器皿 / 水位 / 花枝对象 / 物理求解 → 面板、HUD、评分、稳定性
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

export function sync() {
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

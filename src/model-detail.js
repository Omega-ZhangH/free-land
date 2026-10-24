// P1-4：真 3D 模型共用的面数 / 细分接口，以及整个场景的三角形预算。
// 百合和切花玫瑰的文件不在这里改几何；buildPlant 把 modelDetail() 传进去，
// 模型文件不读这个参数时行为和现在一样。

/** 走这套接口的花材 id（与 src/models3d 的导出键一致）。 */
export const MODEL3D_TYPES = Object.freeze([
  'rose_cut',
  'manissa',
  'tabledance',
  'siberia',
  'siberia_double',
  'reed',
  'rattan',
  'bamboo',
  'branch',
  'plumtwig',
  'lotus',
  'driedreed',
  'bunnytail',
  'carnation',
  'camellia',
  'orchid',
  'ruiyundian_white',
  'ruiyundian_pink',
  'eucalyptus',
  'aspidistra',
  'orchidleaf',
  'needlesprig',
  'spider_chrysanthemum',
  'lotus_bud',
  'amaranthus_green',
  'gentian',
  'scabiosa_pod',
  'weeping_sprig',
  'white_spray',
  'monstera_l',
  'monstera_m',
  'monstera_s',
]);


/**
 * 画面三角形预算（含阴影、含后处理 pass，与 ?fps=live 的 frameStats().triangles 同一计数）。
 * 固定 7 枝场景在 cebf797、iPhone 13 视口、SwiftShader、低档测得 664,364。
 * 45 万约为该基线的 68%：这组花会超预算，更少的枝通常不会。
 * 没有真机帧时间，数字是暂定，待真机校准。
 */
export const TRIANGLE_BUDGET = 450_000;
export const TRIANGLE_BUDGET_STATUS = '暂定，待真机校准';

/**
 * @typedef {Object} ModelDetail
 * @property {number} quality 传入的画质系数。高 1、中 0.85、低 0.6，与 setPlantQuality 相同。
 * @property {'low'|'medium'|'high'} tier
 * @property {number} petalScale 花瓣网格两条边的段数倍率。高 1，中 0.85，低 0.65。
 * @property {number} leafScale 叶片数量倍率。高 1，中 0.75，低 0.5。
 * @property {boolean} castShadowSmall 低档为 false：小叶、萼片、苞片不投射阴影。
 * @property {boolean} sharePetalMaterial 始终 true：同枝花瓣共用材质，颜色用顶点色。
 */

/**
 * 由画质系数得到细分描述。不传、或传入 1，得到全细节（tier high）。
 * 调用时机：buildPlant 构建 rose_cut / manissa / tabledance / siberia / siberia_double 时，
 * 读当前 setPlantQuality 的系数并作为第 5 个参数传入。画质切换会把这些花材标成需要重建。
 * @param {number} [quality=1]
 * @returns {ModelDetail}
 */
export function modelDetail(quality = 1) {
  const q = Number.isFinite(+quality) ? +quality : 1;
  const tier = q >= 0.95 ? 'high' : q >= 0.75 ? 'medium' : 'low';
  if (tier === 'high') {
    return Object.freeze({ quality: q, tier, petalScale: 1, leafScale: 1, castShadowSmall: true, sharePetalMaterial: true });
  }
  if (tier === 'medium') {
    return Object.freeze({ quality: q, tier, petalScale: 0.85, leafScale: 0.75, castShadowSmall: true, sharePetalMaterial: true });
  }
  return Object.freeze({ quality: q, tier, petalScale: 0.65, leafScale: 0.5, castShadowSmall: false, sharePetalMaterial: true });
}

/**
 * 超预算时怎么做。纯函数，方便单测。
 * 自动画质且还不是低档：降一档。手动画质，或已经是低档：只提示一次。
 * @param {{ triangles: number, quality: string, qualityAuto: boolean, warned?: boolean }} state
 * @returns {{ action: 'none'|'downgrade'|'warn', tier?: 'medium'|'low', message?: string }}
 */
export function triangleBudgetDecision({ triangles, quality, qualityAuto, warned = false }) {
  if (!(triangles > TRIANGLE_BUDGET)) return { action: 'none' };
  const wan = Math.round(triangles / 10000);
  const cap = TRIANGLE_BUDGET / 10000;
  if (qualityAuto && quality !== 'low') {
    const tier = quality === 'high' ? 'medium' : 'low';
    const name = tier === 'medium' ? '中' : '低';
    return {
      action: 'downgrade',
      tier,
      message: `画面约 ${wan} 万三角形，超过暂定预算 ${cap} 万，已自动切换到${name}画质`,
    };
  }
  if (warned) return { action: 'none' };
  return {
    action: 'warn',
    message: `画面约 ${wan} 万三角形，超过暂定预算 ${cap} 万（${TRIANGLE_BUDGET_STATUS}）。可以把画质调低一档`,
  };
}

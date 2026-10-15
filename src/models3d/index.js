// 真 3D 样品花材注册（玫瑰 / 百合）。花材库里各一条，默认半开、正面；
// 9 种变体（开放度 × 朝向）通过 buildSample3D 取，见 samples3d.html。
import { rng } from '../geom.js';
import { buildRose3D } from './rose3d.js';
import { buildLily3D } from './lily3d.js';
export { STATES, ORIENTS, STATE_NAMES, ORIENT_NAMES, triCount } from './common.js';

const ROSE_COLORS = ['#c8334a', '#9e1b2c', '#e8879a', '#f1e7d2', '#e6b85c'];
const LILY_COLORS = ['#f7f5f2', '#f4b6c8', '#f2c84a'];
export const SAMPLE_BUILDERS = { rose3d: buildRose3D, lily3d: buildLily3D };
export const SAMPLES3D = {
  rose3d: { name: '玫瑰（3D 样品）', tag: '3D 样品', en: 'Rose · true 3D sample', cat: 'main', defLen: 32, colors: ROSE_COLORS, sample3d: true,
    build: (L, r, color) => buildRose3D(L, r, color, { state: 'half', orient: 'front' }) },
  lily3d: { name: '百合（3D 样品）', tag: '3D 样品', en: 'Lily · true 3D sample', cat: 'main', defLen: 48, colors: LILY_COLORS, sample3d: true,
    build: (L, r, color) => buildLily3D(L, r, color, { state: 'half', orient: 'front' }) },
};
/** 取一种变体，返回 THREE.Group（userData 同 buildBasePlant）。 */
export function buildSample3D(type, { state = 'half', orient = 'front', length, seed = 1, color } = {}) {
  const def = SAMPLES3D[type];
  const res = SAMPLE_BUILDERS[type](length || def.defLen, rng(seed), color || def.colors[0], { state, orient });
  const g = res.B.build();
  g.userData = { head: res.head, headR: res.headR, stemR: res.stemR, stemMat: res.stemMat, accent: res.accent, type, state, orient };
  return g;
}

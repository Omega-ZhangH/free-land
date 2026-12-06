// 作品 JSON 格式校验（纯函数，Node 单元测试可用；不依赖 DOM / WebGL）
import { maxTiltFor } from '../physics.js';
import { fallbackPlantType } from '../substitutes.js';
import { clampPlantOpening, supportsPlantOpening } from './plant-opening.js';
import { hashSeed } from './seed.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const BEND_RANGE = [-45, 90];
/** v3.1：颜色可以是 #rrggbb，或该花材调色板里的预设 id（如多色玫瑰的双色 'bicolour'） */
const colorOk = (c, p) => /^#[0-9a-f]{6}$/i.test(c || '') || (typeof c === 'string' && !!p?.palette?.some(x => x.id === c));
/** v3.1：插点 { mech, x, z, depth }，数值有限、机制合法才保留（求解器还会按器皿再校验一次） */
const insOk = i => !!i && typeof i === 'object' && ['free', 'kenzan', 'window', 'ring'].includes(i.mech) && [i.x, i.z, i.depth].every(v => v !== null && v !== '' && isFinite(+v));

/**
 * 校验并规范化导入的作品对象。
 * ctx：{ vessels, plants, templates, lights }（各自为以 key 为键的对象）
 * v3.0-C′：缺失或非法的 seed 用「花材 + 序号」的确定性哈希（原来是 Math.random，导入两次几何会不同）
 */
export function validateWork(d, { vessels, plants, templates, lights }) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.stems)) throw new Error('文件格式不对');
  const vessel = vessels[d.vessel] ? d.vessel : 'bamboo';
  let id = 1;
  // 已删除的照片贴图：替身表里有的改回程序建模花材，没有的丢掉，避免打开旧作品时崩溃
  const kept = [];
  for (const s of d.stems) {
    if (!s) continue;
    const type = fallbackPlantType(s.type, plants);
    if (!type) continue;
    kept.push(type === s.type ? s : { ...s, type });
    if (kept.length >= 80) break;
  }
  const stems = kept.map((s, i) => ({
    id: id++, type: s.type, seed: (s.seed | 0) || hashSeed(s.type, i),
    x: +s.x || 0, z: +s.z || 0, length: clamp(+s.length || plants[s.type].defLen, 4, 110), tilt: clamp(+s.tilt || 0, 0, maxTiltFor(s.type)), rot: ((+s.rot || 0) % 360 + 360) % 360,
    color: colorOk(s.color, plants[s.type]) ? s.color : plants[s.type].colors[0], ...(s.role >= 0 && s.role <= 2 ? { role: s.role | 0 } : {}),
    bend: clamp(Math.round(+s.bend || 0), BEND_RANGE[0], BEND_RANGE[1]),
    ...(isFinite(+s.headScale) && s.headScale !== null && s.headScale !== '' && +s.headScale !== 1 ? { headScale: Math.round(clamp(+s.headScale, 0.5, 2) * 20) / 20 } : {}),
    // 开放度由支持开合的花材保存。缺字段时使用该花材默认值，0 表示含苞。
    ...(supportsPlantOpening(s.type) && s.opening != null && s.opening !== '' && isFinite(+s.opening) ? { opening: clampPlantOpening(s.type, s.opening) } : {}),
    ...(insOk(s.ins) ? { ins: { mech: s.ins.mech, x: +s.ins.x, z: +s.ins.z, depth: clamp(+s.ins.depth, 0, 30) } } : {}),
  }));
  const water = isFinite(+d.water) && d.water !== null && d.water !== '' ? clamp(+d.water, 0, 1) : 0.6;
  // v3.3：瓷瓶釉色（只在该器皿有这个釉色选项时保留）
  const glazes = vessels[vessel]?.glazes;
  const glaze = Array.isArray(glazes) && glazes.includes(d.glaze) ? d.glaze : undefined;
  return { version: +d.version || 1, water, vessel, ...(glaze ? { glaze } : {}), stems, template: templates[d.template] ? d.template : '', light: lights[d.light] ? d.light : null, name: String(d.name || '').slice(0, 30) };
}
/** 作品列表条目的稳定 key（新作品有 id；旧作品用 savedAt + 名称） */
export const workKey = w => w?.id || `${w?.savedAt}|${w?.name}`;
/** 按 key 删除（不依赖渲染时的下标）；返回新数组与是否找到 */
export function removeWork(list, key) {
  const i = list.findIndex(w => workKey(w) === key);
  if (i < 0) return { list, removed: false };
  const out = list.slice(); out.splice(i, 1);
  return { list: out, removed: true };
}

/**
 * 示例用的器皿：直接调用应用 vessels.js（app-ref/ 下的只读副本）里的构建函数，
 * 只取物理模块需要的字段，然后立即释放 three 几何。器皿参数的唯一来源是 vessels.js，这里不写死任何数值。
 */
import {
  buildBamboo, buildTallBamboo, buildCeramic, buildSuiban, buildBasket, buildGlass, disposeVessel,
} from '../../../src/vessels.js';

const BUILDERS = {
  bamboo: buildBamboo,
  tallbamboo: buildTallBamboo,
  ceramic: buildCeramic,
  suiban: buildSuiban,
  basket: buildBasket,
  glass: buildGlass,
};

/** 物理模块读取的器皿字段（见 insphys/API.md 的 vessel 一节）。 */
export const PHYSICS_FIELDS = Object.freeze([
  'name', 'height', 'openR', 'innerR', 'bottomY', 'insertLen', 'baseR', 'mass', 'kenzan', 'pinned', 'foam',
]);

/** 从 vessels.js 构建结果里挑出物理字段；缺的字段不补。 */
export function physicsVessel(built) {
  const out = {};
  for (const key of PHYSICS_FIELDS) if (built[key] !== undefined) out[key] = built[key];
  return out;
}

/** 构建一只应用器皿，取物理字段后释放网格和材质。key 见 vessels.js 的 VESSELS。 */
export function loadAppVessel(key) {
  const build = BUILDERS[key];
  if (!build) throw new Error(`vessels.js 里没有器皿 ${key}`);
  const built = build();
  const vessel = physicsVessel(built);
  disposeVessel(built);
  return vessel;
}

/**
 * 每种机制在示例里配哪只应用器皿，以及传给 mechanicFromVessel 的 key。
 * 自由瓶用玻璃瓶：vessels.js 里没有 Cursor 示例那只「宽口钵」，玻璃瓶在侧视图里看得到入水段。
 */
export const SCENES = Object.freeze({
  free: { app: 'glass', key: 'free' },
  kenzan: { app: 'suiban', key: 'kenzan' },
  window: { app: 'bamboo', key: 'window' },
  ring: { app: 'basket', key: 'basket' },
});

/** 构建四个示例场景的器皿：{ free: vessel, kenzan: vessel, ... }。 */
export function loadSceneVessels() {
  return Object.fromEntries(Object.entries(SCENES).map(([mode, s]) => [mode, loadAppVessel(s.app)]));
}

/** Cursor 示例里的那枝月季（总长 44 cm，想倾 42°）。花枝不在 vessels.js 里。 */
export const rose = Object.freeze({
  id: 'active', name: '月季', type: 'rose', length: 44, tilt: 42, headScale: 1, stemR: 0.28,
});

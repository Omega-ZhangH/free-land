// 共享状态：作品 state（可撤销）、当前器皿、选中、练习模式，以及每枝的场景对象表
import { PLANTS } from '../plants.js';

export const app = {
  /** 作品数据（撤销/重做、保存的对象） */
  state: { vessel: 'guanyin', stems: [], water: 0.6 },
  /** 当前器皿实例（vessels.js build() 的返回值） */
  vessel: null,
  selectedId: null,
  nextId: 1,
  practice: { tpl: '', challenge: null, fineModels: false },
  /** 正在进行的指针拖动（拾取/手柄），见 interaction.js */
  drag: null,
  heightSliding: false,
  scaleBase: null,
};
/** stemId → { root, sway, plant, proxy, insert, pose, ... } */
export const objects = new Map();

/** 下层模块（渲染 / 求解）向上调用的钩子，由 main.js 装配，避免循环依赖 */
export const hooks = {
  sync: () => {},
  onVesselChanged: () => {},
};
/** 编辑后的分析结果（重叠、稳定性、评分），供 HUD / 测试读取 */
export const analysis = { overlaps: [], stab: null, lastScore: null };

export const selected = () => app.state.stems.find(s => s.id === app.selectedId) || null;
export const stemById = id => app.state.stems.find(s => s.id === id) || null;
export const nameOf = id => { const t = stemById(id); return t ? PLANTS[t.type].name : '花枝'; };

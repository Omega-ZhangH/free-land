// v3.0-D 替身表：照片模板用到、但 app 里还没有的器皿 / 花材，暂时映射到最接近的现有对象。
// 新器皿（ikebana-codex/vessels）或新花材（独立仓库）做好后，只要在 VESSELS / PLANTS 里加上同名 key，
// resolve*() 就会自动改用真实对象，模板说明里的「暂用…代替」也随之消失；不需要改模板数据。
export const SUBSTITUTES = {
  // 器皿
  goblet: { kind: 'vessel', name: '高脚玻璃杯', use: 'glass', why: '同为透明玻璃、口径相近；缺高脚与杯身曲线' },
  mushroom_bottle: { kind: 'vessel', name: '绿玻璃蘑菇形瓶', use: 'glass', why: '同为玻璃瓶；缺绿色与上宽球腹' },
  // 花材
  dendrobium: { kind: 'plant', name: '石斛兰', use: 'orchid', why: '同为兰科成串花枝，可垂' },
  fern: { kind: 'plant', name: '蕨叶', use: 'eucalyptus', why: '羽状叶枝，柔软可垂；尤加利的叶串轮廓最接近' },
  palmfan: { kind: 'plant', name: '蒲葵扇叶', use: 'aspidistra', why: '大面积单叶块面；缺扇形' },
  lotus_flower: { kind: 'plant', name: '荷花', use: 'lotus', why: '同为长梗顶生莲类花头' },
  lotus_bud: { kind: 'plant', name: '荷花苞', use: 'lotus', why: '同为长梗顶生莲类花头' },
  lotus_pod_fresh: { kind: 'plant', name: '青莲蓬', use: 'lotus', why: '现有为干莲蓬，形状相同、颜色不同' },
  lotus_leaf: { kind: 'plant', name: '荷叶', use: 'aspidistra', why: '大面积单叶；缺盾状圆叶' },
  curly_willow: { kind: 'plant', name: '卷枝（白卷藤）', use: 'rattan', why: '同为细长卷曲线条材' },
  waxflower: { kind: 'plant', name: '松红梅类细叶', use: 'gypsophila', why: '细碎填充' },
};

/** 花材 key → 实际可用的 PLANTS key（真实存在优先，否则用替身） */
export function resolvePlant(key, plants) {
  if (plants[key]) return key;
  const s = SUBSTITUTES[key];
  return s && plants[s.use] ? s.use : null;
}
/**
 * 作品 / 清单里的花材 id。库里还有的原样保留；已删除的照片贴图若在替身表里，改用程序建模替身；否则返回 null（调用方跳过，不抛错）。
 * 器皿替身不会套到花枝上。
 */
export function fallbackPlantType(type, plants) {
  if (!type || !plants) return null;
  if (plants[type]) return type;
  const s = SUBSTITUTES[type];
  if (s?.kind === 'plant' && plants[s.use]) return s.use;
  return null;
}
/** 器皿 key → 实际可用的 VESSELS key */
export function resolveVessel(key, vessels) {
  if (!key) return null;
  if (vessels[key]) return key;
  const s = SUBSTITUTES[key];
  return s && vessels[s.use] ? s.use : null;
}
/** 列出仍在用替身的项：[{key, name, useName}] */
export function pendingSubs(keys, plants, vessels) {
  const out = [], seen = new Set();
  for (const k of keys) {
    if (!k || seen.has(k)) continue; seen.add(k);
    const s = SUBSTITUTES[k]; if (!s) continue;
    const lib = s.kind === 'vessel' ? vessels : plants;
    if (lib[k]) continue; // 真实对象已就绪
    out.push({ key: k, name: s.name, useName: lib[s.use]?.name || s.use });
  }
  return out;
}
/** 「暂用…代替」说明 */
export function subNote(keys, plants, vessels) {
  const p = pendingSubs(keys, plants, vessels);
  return p.length ? p.map(x => `${x.name}暂用「${x.useName}」代替`).join('；') + '。' : '';
}

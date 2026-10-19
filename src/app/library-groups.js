// 花材库排版：主花里同一品类收成一张卡片，点开再选具体品种。
// 只决定卡片怎么分组，不改花材 id、tag、建模或数据。

/** 主花分组。members 的顺序就是展开后的品种顺序。 */
export const MAIN_FAMILIES = [
  { id: 'rose', name: '玫瑰', members: ['rose', 'mrose', 'sprayrose', 'rose_cut'] },
  { id: 'lily', name: '百合', members: ['lily', 'manissa', 'tabledance', 'siberia', 'siberia_double', 'twlily'] },
  { id: 'chrys', name: '菊', members: ['ruiyundian_white', 'ruiyundian_pink'] },
];

/**
 * 当前分类的卡片列表。
 * 主花：同一品类收成 { kind:'group', id, name, ids }，插在该品类第一张原卡片的位置。
 * 其他分类：每张都是 { kind:'single', id }，顺序与 PLANTS 一致。
 * 组里找不到、或只剩一种的成员，仍按单张卡片出现。
 */
export function libraryItems(plants, cat) {
  const entries = Object.entries(plants).filter(([, p]) => p && p.cat === cat);
  if (cat !== 'main') return entries.map(([id]) => ({ kind: 'single', id }));

  const families = MAIN_FAMILIES.map(f => ({
    id: f.id,
    name: f.name,
    ids: f.members.filter(id => plants[id] && plants[id].cat === 'main'),
  })).filter(f => f.ids.length >= 2);

  const owner = new Map();
  for (const f of families) for (const id of f.ids) owner.set(id, f);

  const emitted = new Set();
  const items = [];
  for (const [id] of entries) {
    const family = owner.get(id);
    if (!family) {
      items.push({ kind: 'single', id });
      continue;
    }
    if (emitted.has(family.id)) continue;
    emitted.add(family.id);
    items.push({ kind: 'group', id: family.id, name: family.name, ids: family.ids.slice() });
  }
  return items;
}

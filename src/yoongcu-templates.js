// 2026-10-20 作品模板：参考 Instagram @yoongcu 三张作品照（照片只在本地作参考，不进仓库）。
// 格式与 photo-templates.js 相同（stems = 主 / 副 / 客三枝，extras = 辅助枝，不计分）；数值由照片目测估计。
// 坐标：tilt 与竖直夹角（°），rot 0 朝观者 / 90 右 / 270 左 / 180 后；len 相对器皿尺寸 S（高 + 口径）。
// 额外字段：glaze 器皿釉色；palette 配色；heightRatio 总高 / 瓶高；
// stage 只是给以后的展台场景用的提示（场景 / 底座 / 背景 / 灯光另有 PR，这里不实现）。
// 花材：mat 是现有花材 key。库里还没有的花材用最接近的现有模型代替，并标 placeholder: true、
// intended（将来的花材 id）与 intendedName；花材做好后只需把 mat 改成 intended、去掉 placeholder。
// color 取自该花材自己的颜色列表（不在列表里的颜色换色面板选不到）。
const ph = (intended, intendedName) => ({ placeholder: true, intended, intendedName });

export const YOONGCU_TEMPLATES = {
  yc_qinghua_oriental: {
    name: '作品 · 青花瓶绿白东方式',
    short: '青花绿白',
    desc: '松枝笔直向上定最高点，白百合在中偏左，绿荷花苞向左伸出作客枝；瓶口右侧以淡黄绿重瓣花和一簇绿蜘蛛菊为焦点，' +
      '绿苋从瓶口垂下，白色小簇花与黄色伞形花点缀，整体为不等边三角形，总高约瓶高的 2.5 倍。',
    photo: true,
    ref: 'Instagram @yoongcu',
    vessel: 'guan',
    glaze: 'qinghua',
    stage: 'chinese_ming_table',
    heightRatio: 2.5,
    stems: [
      { tilt: 4, rot: 340, len: 1.12, mat: 'branch', label: '松枝（主枝，笔直最高）', ...ph('pine_long', '长松枝（约 60 cm）') },
      { tilt: 24, rot: 292, len: 0.92, mat: 'siberia', label: '白百合（中偏左）' },
      { tilt: 72, rot: 268, len: 0.82, mat: 'lotus', label: '绿荷花苞（客枝，向左伸出）', ...ph('lotus_bud', '荷花苞（绿）') },
    ],
    extras: [
      { tilt: 52, rot: 70, len: 0.5, mat: 'carnation', color: '#f0d15a', label: '淡黄绿重瓣花（焦点，待确认）', role: '焦点', ...ph('tbd_double_yellowgreen', '淡黄绿重瓣花（待确认）') },
      { tilt: 62, rot: 105, len: 0.46, mat: 'chrysanthemum', label: '绿蜘蛛菊（焦点一簇）', role: '焦点', ...ph('green_spider_mum', '绿色蜘蛛菊') },
      { tilt: 66, rot: 125, len: 0.44, mat: 'chrysanthemum', label: '绿蜘蛛菊（焦点一簇）', role: '焦点', ...ph('green_spider_mum', '绿色蜘蛛菊') },
      { tilt: 132, rot: 75, len: 0.58, mat: 'eucalyptus', label: '绿苋（瓶口下垂）', role: '辅助/下垂', ...ph('amaranthus', '绿苋（尾穗苋）') },
      { tilt: 40, rot: 320, len: 0.62, mat: 'gypsophila', label: '白色小簇花', role: '辅助/点缀' },
      { tilt: 35, rot: 40, len: 0.7, mat: 'gypsophila', color: '#e6d9b8', label: '黄色伞形花（似莳萝）', role: '辅助/点缀', ...ph('dill', '莳萝类黄色伞形花') },
    ],
    fill: [],
    silhouette: [[-0.06, 1.38], [0.06, 1.38], [0.12, 0.95], [0.5, 0.48], [0.58, 0.18], [0.42, -0.25], [0.3, -0.05],
      [-0.2, 0.05], [-0.82, 0.3], [-0.86, 0.42], [-0.38, 0.85], [-0.12, 1.0]],
    palette: [
      { hex: '#1f3a8a', name: '青花钴蓝' }, { hex: '#f4f6f2', name: '瓷白' }, { hex: '#2f5a33', name: '松针墨绿' },
      { hex: '#f7f5ec', name: '百合白' }, { hex: '#a9c46a', name: '嫩黄绿' }, { hex: '#d9c24a', name: '伞形黄' },
      { hex: '#141414', name: '黑木座' },
    ],
    uncertainties: [
      '照片单张估计：插入角度、长度误差约 ±10°、±10%',
      '焦点处淡黄绿重瓣花品种待确认，暂用康乃馨代替',
      '黑木座只作场景提示（stage），本 PR 不实现',
      '库里的「松枝」是实物扫描，全高约 16 cm，够不到约 2.5 倍瓶高；主枝暂用程序建模「干枝」代替（placeholder: pine_long）',
    ],
  },
  yc_greenjar_warm: {
    name: '作品 · 绿罐暖色张扬式',
    short: '绿罐暖色',
    desc: '鹤望兰在顶部向右上斜出为主线，中层黄色蜘蛛菊向外放射，瓶口两侧是橙粉色球形大丽花，' +
      '底部以针叶小枝打底并点几朵橙色尖瓣小花，整体向右上放射展开。',
    photo: true,
    ref: 'Instagram @yoongcu',
    vessel: 'guan',
    glaze: 'lvdi',
    stage: 'chinese_ming_table',
    heightRatio: 2.2,
    stems: [
      { tilt: 38, rot: 62, len: 1.08, mat: 'bird', label: '鹤望兰（主线，向右上）' },
      { tilt: 48, rot: 100, len: 0.72, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（中层放射）', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 70, rot: 282, len: 0.5, mat: 'pompon', label: '橙粉球形大丽花（瓶口左）', ...ph('dahlia', '球形大丽花（橙粉）') },
    ],
    extras: [
      { tilt: 66, rot: 82, len: 0.48, mat: 'pompon', label: '橙粉球形大丽花（瓶口右）', role: '焦点', ...ph('dahlia', '球形大丽花（橙粉）') },
      { tilt: 28, rot: 25, len: 0.82, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（上）', role: '辅助/放射', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 56, rot: 305, len: 0.62, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（左）', role: '辅助/放射', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 82, rot: 200, len: 0.5, mat: 'azalea', color: '#f6f0ec', label: '针叶小枝（打底，左后）', role: '辅助/打底', ...ph('needle_sprig', '针叶小枝') },
      { tilt: 84, rot: 130, len: 0.46, mat: 'azalea', color: '#f6f0ec', label: '针叶小枝（打底，右）', role: '辅助/打底', ...ph('needle_sprig', '针叶小枝') },
      { tilt: 74, rot: 20, len: 0.44, mat: 'chrysanthemum', color: '#e8a35a', label: '橙色尖瓣小花', role: '辅助/点缀', ...ph('orange_pointed_small', '橙色尖瓣小花（待确认）') },
    ],
    fill: [],
    silhouette: [[0.62, 1.05], [0.78, 0.98], [0.92, 0.62], [0.8, 0.22], [0.5, 0.02], [0.0, -0.06], [-0.5, 0.08],
      [-0.66, 0.3], [-0.52, 0.58], [-0.12, 0.8], [0.3, 0.86]],
    palette: [
      { hex: '#3f7a4a', name: '罐绿地' }, { hex: '#1f3a8a', name: '钴蓝纹' }, { hex: '#f08a3c', name: '鹤望兰橙' },
      { hex: '#f2c230', name: '蜘蛛菊黄' }, { hex: '#f29a7a', name: '大丽花橙粉' }, { hex: '#2e5230', name: '针叶绿' },
    ],
    uncertainties: [
      '照片单张估计：插入角度、长度误差约 ±10°、±10%',
      '橙色尖瓣小花品种待确认，暂用小菊代替',
    ],
  },
  yc_frosted_vertical: {
    name: '作品 · 磨砂玻璃白绿竖线式',
    short: '磨砂竖线',
    desc: '两朵白色喇叭百合一高一低成一条竖线，中段是白雏菊和白绿单瓣花，右下一朵长尖绿瓣的花，' +
      '瓶口垂下细叶藤并点白色小球花；疏朗，大量留白。',
    photo: true,
    ref: 'Instagram @yoongcu',
    vessel: 'frosted_cone',
    stage: 'chinese_ming_table',
    heightRatio: 2.4,
    stems: [
      { tilt: 5, rot: 350, len: 1.2, mat: 'calla', label: '白喇叭百合（高）', ...ph('trumpet_lily', '白色喇叭百合（单头）') },
      { tilt: 22, rot: 25, len: 0.72, mat: 'calla', label: '白喇叭百合（低）', ...ph('trumpet_lily', '白色喇叭百合（单头）') },
      { tilt: 42, rot: 300, len: 0.7, mat: 'daisy', label: '白雏菊（中段）' },
    ],
    extras: [
      { tilt: 34, rot: 60, len: 0.74, mat: 'daisy', label: '白绿单瓣花（中段）', role: '辅助/中段', ...ph('white_green_single', '白绿单瓣花（待确认）') },
      { tilt: 70, rot: 110, len: 0.42, mat: 'chrysanthemum', label: '长尖绿瓣花（右下）', role: '辅助/收底', ...ph('green_pointed_flower', '长尖绿瓣花（待确认）') },
      { tilt: 135, rot: 80, len: 0.78, mat: 'rattan', label: '细叶藤（瓶口下垂）', role: '辅助/下垂', ...ph('fine_leaf_vine', '细叶垂藤') },
      { tilt: 58, rot: 250, len: 0.5, mat: 'pompon', label: '白色小球花', role: '辅助/点缀', ...ph('white_ball_small', '白色小球花（待确认）') },
    ],
    fill: [],
    silhouette: [[-0.08, 1.5], [0.1, 1.5], [0.16, 1.0], [0.32, 0.72], [0.5, 0.3], [0.62, -0.05], [0.5, -0.3],
      [0.3, -0.05], [-0.1, 0.0], [-0.42, 0.22], [-0.5, 0.5], [-0.2, 0.62], [-0.1, 1.0]],
    palette: [
      { hex: '#e8eeeb', name: '磨砂玻璃白' }, { hex: '#fbfbf6', name: '百合白' }, { hex: '#f3d34a', name: '雏菊心黄' },
      { hex: '#c9dbb0', name: '白绿' }, { hex: '#6f8f4a', name: '叶绿' }, { hex: '#3c5a32', name: '藤深绿' },
    ],
    uncertainties: [
      '照片单张估计：插入角度、长度误差约 ±10°、±10%',
      '白绿单瓣花、长尖绿瓣花、白色小球花品种待确认',
      '喇叭百合：「台湾百合」是实物扫描（全高约 31 cm），插进 28 cm 的瓶露不出来；「西伯利亚」白百合一枝多头，会把竖线挤满；暂用单头白色喇叭形的马蹄莲',
    ],
  },
};

/** 某个模板里仍在用替身的花材：[{ label, mat, intended, intendedName }] */
export const placeholdersOf = t => [...(t.stems || []), ...(t.extras || [])].filter(s => s.placeholder)
  .map(({ label, mat, intended, intendedName }) => ({ label, mat, intended, intendedName }));

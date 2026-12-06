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
  // 逐枝位置按原作正面照量取（H = 瓶高；高度从瓶底量起，「向左 / 右」= rot 270 / 90，tilt 与竖直夹角）。
  // len 换算：罐 S≈47（高 24.6 + 口径），磨砂瓶 S≈42；枝长已按实际渲染的枝梢高度（tipHeight）回调过。
  yc_qinghua_oriental: {
    name: '作品 · 青花瓶绿白东方式',
    short: '青花绿白',
    desc: '松枝基本直立定最高点（约 2.4 倍瓶高），白百合在中偏左、花脸朝前，绿荷苞向左斜伸，左上再立一个小荷苞；' +
      '淡黄绿重瓣花在瓶口右上作焦点，绿针菊压在瓶口左侧，千穗谷从瓶口右侧垂下，右侧松针与莳萝向外伸；左上方留白，轮廓不对称。',
    photo: true,
    ref: 'Instagram @yoongcu',
    vessel: 'guan',
    glaze: 'qinghua',
    stage: 'chinese_ming_table',
    heightRatio: 2.4,
    stems: [
      { tilt: 5, rot: 80, len: 0.69, mat: 'bamboo', color: '#4f7a34', label: '松枝（主枝，2.4H，基本直立）', ...ph('pine_long', '长松枝（约 60 cm）') },
      { tilt: 10, rot: 280, len: 0.11, mat: 'lily', color: '#f7f5f2', label: '白百合（1.7H，-10°，花脸朝前）' },
      { tilt: 70, rot: 270, len: 0.5, mat: 'calla', color: '#f2d056', label: '绿荷苞（客枝，1.5H，-50°，向左伸 0.8H）', ...ph('lotus_bud', '荷花苞（绿）') },
    ],
    extras: [
      { tilt: 12, rot: 285, len: 0.11, mat: 'calla', color: '#f2d056', label: '小荷苞（左上直立，2H）', role: '辅助/线', ...ph('lotus_bud', '荷花苞（绿）') },
      { tilt: 55, rot: 70, len: 0.11, mat: 'rose', color: '#f1e7d2', label: '淡黄绿重瓣花（焦点，瓶口右上 1.1H）', role: '焦点', ...ph('tbd_double_yellowgreen', '淡黄绿重瓣花（待确认）') },
      { tilt: 78, rot: 262, len: 0.11, mat: 'hydrangea', color: '#a6c48a', label: '绿针菊（瓶口左，约 1.05H）', role: '焦点', ...ph('green_spider_mum', '绿色针菊') },
      { tilt: 72, rot: 290, len: 0.11, mat: 'hydrangea', color: '#a6c48a', label: '绿针菊（瓶口左前）', role: '焦点', ...ph('green_spider_mum', '绿色针菊') },
      { tilt: 150, rot: 60, len: 0.45, mat: 'eucalyptus', color: '#a7b8a2', label: '千穗谷（瓶口右侧垂下约 0.6H）', role: '辅助/下垂', ...ph('amaranthus', '千穗谷（尾穗苋）') },
      { tilt: 70, rot: 90, len: 0.45, mat: 'bamboo', color: '#6e8f48', label: '松针（右侧外伸 0.9H）', role: '辅助/外伸', ...ph('needle_sprig', '针叶小枝') },
      { tilt: 60, rot: 75, len: 0.34, mat: 'gypsophila', color: '#e6d9b8', label: '莳萝（右侧外伸）', role: '辅助/点缀', ...ph('dill', '莳萝类黄色伞形花') },
    ],
    fill: [],
    silhouette: [[0.0, 0.78], [0.08, 0.78], [0.12, 0.4], [0.5, 0.15], [0.5, -0.05], [0.25, -0.3], [0.1, -0.05],
      [-0.3, 0.0], [-0.42, 0.15], [-0.25, 0.35], [-0.14, 0.55], [-0.06, 0.6]],
    palette: [
      { hex: '#1f3a8a', name: '青花钴蓝' }, { hex: '#f4f6f2', name: '瓷白' }, { hex: '#2f5a33', name: '松针墨绿' },
      { hex: '#f7f5ec', name: '百合白' }, { hex: '#a9c46a', name: '嫩黄绿' }, { hex: '#d9c24a', name: '伞形黄' },
      { hex: '#141414', name: '黑木座' },
    ],
    uncertainties: [
      '照片单张估计：插入角度、长度误差约 ±10°、±10%；原作瓶身比本库的罐更修长',
      '库里的「松枝」是实物扫描，全高约 16 cm，够不到 2.4 倍瓶高；主枝暂用颜色接近的绿色「竹枝」代替（placeholder: pine_long）',
      '荷花苞（#40）、千穗谷（#45）未合并：暂用黄色马蹄莲（花苞状、大小接近）、灰绿色可垂尤加利代替；小菊没有绿色，绿针菊暂用黄绿色绣球（团块大小接近一簇针菊）；淡黄绿重瓣花暂用奶油色玫瑰',
    ],
  },
  yc_greenjar_warm: {
    name: '作品 · 绿罐暖色张扬式',
    short: '绿罐暖色',
    desc: '鹤望兰主枝约 2.3 倍瓶高、向右上斜出，第二枝鹤望兰更低更平、向右伸出约一个瓶高；黄蜘蛛菊分在左右两侧放射，' +
      '左上与瓶口左下各一朵橙粉大丽花，针叶小枝在瓶口一圈打底；整体重心往右上走。',
    photo: true,
    ref: 'Instagram @yoongcu',
    vessel: 'guan',
    glaze: 'lvdi',
    stage: 'chinese_ming_table',
    heightRatio: 2.3,
    stems: [
      { tilt: 30, rot: 85, len: 0.57, mat: 'bird', label: '鹤望兰（主枝，2.3H，+30°）' },
      { tilt: 60, rot: 95, len: 0.45, mat: 'bird', label: '鹤望兰（第二枝，1.5H，+60°，向右伸 1H）' },
      { tilt: 84, rot: 270, len: 0.11, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（左侧最远，伸出 0.7H）', ...ph('spider_mum', '蜘蛛菊（黄）') },
    ],
    extras: [
      { tilt: 55, rot: 275, len: 0.11, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（左）', role: '辅助/放射', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 40, rot: 290, len: 0.23, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（左上 1.4H）', role: '辅助/放射', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 50, rot: 80, len: 0.11, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（右）', role: '辅助/放射', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 80, rot: 100, len: 0.11, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（右下）', role: '辅助/放射', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 35, rot: 20, len: 0.11, mat: 'chrysanthemum', color: '#f2d24a', label: '黄蜘蛛菊（中前）', role: '辅助/放射', ...ph('spider_mum', '蜘蛛菊（黄）') },
      { tilt: 35, rot: 285, len: 0.17, mat: 'rose', color: '#d96a3a', label: '大丽花（左上 1.4H）', role: '焦点', ...ph('dahlia', '球形大丽花（橙粉）') },
      { tilt: 85, rot: 255, len: 0.11, mat: 'rose', color: '#d96a3a', label: '大丽花（左下，压在瓶口外侧）', role: '焦点', ...ph('dahlia', '球形大丽花（橙粉）') },
      { tilt: 85, rot: 0, len: 0.11, mat: 'bamboo', color: '#4f7a34', label: '针叶小枝（瓶口打底，前）', role: '辅助/打底', ...ph('needle_sprig', '针叶小枝') },
      { tilt: 85, rot: 130, len: 0.11, mat: 'bamboo', color: '#4f7a34', label: '针叶小枝（瓶口打底，右后）', role: '辅助/打底', ...ph('needle_sprig', '针叶小枝') },
      { tilt: 85, rot: 220, len: 0.11, mat: 'bamboo', color: '#4f7a34', label: '针叶小枝（瓶口打底，左后）', role: '辅助/打底', ...ph('needle_sprig', '针叶小枝') },
    ],
    fill: [],
    silhouette: [[0.32, 0.72], [0.42, 0.68], [0.6, 0.3], [0.55, 0.05], [0.3, -0.02], [0.0, -0.05], [-0.35, 0.0],
      [-0.42, 0.1], [-0.3, 0.25], [-0.15, 0.3], [0.1, 0.45], [0.25, 0.6]],
    palette: [
      { hex: '#3f7a4a', name: '罐绿地' }, { hex: '#1f3a8a', name: '钴蓝纹' }, { hex: '#f08a3c', name: '鹤望兰橙' },
      { hex: '#f2c230', name: '蜘蛛菊黄' }, { hex: '#f29a7a', name: '大丽花橙粉' }, { hex: '#2e5230', name: '针叶绿' },
    ],
    uncertainties: [
      '照片单张估计：插入角度、长度误差约 ±10°、±10%',
      '大丽花（#39）未合并：暂用橙色玫瑰代替（乒乓菊只有白色，颜色差太远）；针叶小枝暂用绿色竹枝；蜘蛛菊暂用黄色小菊（花头比原作小，试过黄色百合，花头下垂、把瓶口挤满，弃用）',
      '非垂枝倾斜上限 85°：左下那朵大丽花只能压到瓶口高度附近，到不了原作的 0.8H',
    ],
  },
  yc_frosted_vertical: {
    name: '作品 · 磨砂玻璃白绿竖线式',
    short: '磨砂竖线',
    desc: '铁炮百合直立约 2.6 倍瓶高、花朝右上，第二朵百合约 2 倍瓶高、花朝左前，两朵一高一低成一条竖线；' +
      '白雏菊集中在中线偏左，右侧两朵白绿单瓣花斜出，瓶口右下一朵绿色长尖瓣花，细藤从瓶口左侧垂下；整体宽不超过一个瓶高，多留白。',
    photo: true,
    ref: 'Instagram @yoongcu',
    vessel: 'frosted_cone',
    stage: 'chinese_ming_table',
    heightRatio: 2.6,
    stems: [
      { tilt: 3, rot: 60, len: 0.86, mat: 'calla', color: '#f6f3ee', label: '铁炮百合（2.6H，直立，花朝右上）', ...ph('trumpet_lily', '铁炮百合（单头）') },
      { tilt: 12, rot: 300, len: 0.31, mat: 'calla', color: '#f6f3ee', label: '铁炮百合（2H，花朝左前）', ...ph('trumpet_lily', '铁炮百合（单头）') },
      { tilt: 15, rot: 280, len: 0.43, mat: 'daisy', label: '白雏菊（1.6H，中线偏左）' },
    ],
    extras: [
      { tilt: 25, rot: 260, len: 0.11, mat: 'daisy', label: '白雏菊（1.45H）', role: '辅助/中段' },
      { tilt: 8, rot: 320, len: 0.11, mat: 'daisy', label: '白雏菊（1.3H）', role: '辅助/中段' },
      { tilt: 30, rot: 300, len: 0.11, mat: 'daisy', label: '白雏菊（1.5H）', role: '辅助/中段' },
      { tilt: 30, rot: 85, len: 0.19, mat: 'carnation', color: '#f6f3ee', label: '白绿单瓣花（右，1.5H，+30°）', role: '辅助/中段', ...ph('white_green_single', '白绿单瓣花（待确认）') },
      { tilt: 35, rot: 100, len: 0.12, mat: 'carnation', color: '#f6f3ee', label: '白绿单瓣花（右，1.4H）', role: '辅助/中段', ...ph('white_green_single', '白绿单瓣花（待确认）') },
      { tilt: 45, rot: 110, len: 0.11, mat: 'lotuspod_scan', color: '#b9c27a', label: '绿色长尖瓣花（瓶口右下，1H，+45°）', role: '辅助/收底', ...ph('green_pointed_flower', '绿色长尖瓣花（待确认）') },
      { tilt: 150, rot: 270, len: 0.9, mat: 'eucalyptus', color: '#6f8a7a', label: '细藤（瓶口左侧垂下 0.5H）', role: '辅助/下垂', ...ph('fine_leaf_vine', '细叶垂藤') },
    ],
    fill: [],
    silhouette: [[0.02, 1.1], [0.1, 1.1], [0.14, 0.7], [0.36, 0.4], [0.32, 0.05], [0.15, -0.02], [-0.05, 0.0],
      [-0.2, -0.3], [-0.26, 0.05], [-0.3, 0.3], [-0.2, 0.6], [-0.05, 0.75]],
    palette: [
      { hex: '#e8eeeb', name: '磨砂玻璃白' }, { hex: '#fbfbf6', name: '百合白' }, { hex: '#f3d34a', name: '雏菊心黄' },
      { hex: '#c9dbb0', name: '白绿' }, { hex: '#6f8f4a', name: '叶绿' }, { hex: '#3c5a32', name: '藤深绿' },
    ],
    uncertainties: [
      '照片单张估计：插入角度、长度误差约 ±10°、±10%',
      '铁炮百合暂用单头白色马蹄莲（「百合」「西伯利亚」都是一枝多头，会把竖线挤满；台湾百合是扫描件，插进瓶里露不出来）；白绿单瓣花暂用白色康乃馨，绿色长尖瓣花暂用黄绿色莲蓬（扫描件，个头小、颜色接近；绣球太大会压住右侧），细藤暂用灰绿可垂尤加利（品种待确认）',
    ],
  },
};

/** 某个模板里仍在用替身的花材：[{ label, mat, intended, intendedName }] */
export const placeholdersOf = t => [...(t.stems || []), ...(t.extras || [])].filter(s => s.placeholder)
  .map(({ label, mat, intended, intendedName }) => ({ label, mat, intended, intendedName }));

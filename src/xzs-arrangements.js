// 新中式三张实拍复刻（?scene=xinzhongshi&demo=xzs_qinghua / xzs_glass / xzs_greenjar）。
// 器皿：青花将军罐 qinghua_guan / 玻璃瓶 glass（磨砂锥形瓶已弃用）/ 绿地青花大圆罐 green_qinghua_guan（来自 feat/xinzhongshi-vessels）。
// 扫描花 pine / pompon / foxtail 用接枝延长（SCAN_SPECS.pick），枝长不再被扫描剪枝长度截短。
// [类型, x, z, 枝长, 倾斜, 朝向(0 朝观者/90 右/270 左), 颜色, 花头缩放, 弯曲]
// 每束控制在 45 万三角形以内（tests/unit/xzs-arrangements.test.mjs 只校验结构；面数用 window.__ikebana.triangles() 实测）。
export const XZS_ARRANGEMENTS = {
  // 青花将军罐（30 cm）：花团压低、呈竖向椭圆，最高点 ≈ 2.4× 罐高（罐 ≈ 总高 42 %）
  xzs_qinghua: [
    ['pine', -0.3, -0.4, 44, 8, 340],                              // 顶部松枝（扫描真松针，接枝延长）
    ['lotus_bud', -0.1, 0.0, 36, 4, 350, '#a9cf6a', 1.5],          // 顶部青荷苞
    ['foxtail', -0.5, -0.1, 33, 22, 300],                          // 左上狗尾草（扫描）
    ['pine', -0.6, 0.0, 26, 52, 285],                              // 左侧松枝
    ['lotus_bud', -0.7, 0.3, 22, 64, 275, '#a9cf6a', 1.4],         // 左侧横出荷苞
    ['lily', -0.2, 0.3, 27, 22, 320, '#f8f7ee', 1.0],              // 左中白百合
    ['white_spray', 0.2, -0.1, 30, 14, 20],                        // 百合后白色小花
    ['pine', 0.6, -0.3, 28, 50, 75],                               // 右侧松枝
    ['scabiosa_pod', 0.6, 0.0, 30, 40, 60],                        // 右上果球
    ['siberia_double', 0.3, 0.3, 19, 30, 45, '#eef3da', 0.75],      // 中间白绿重瓣（莲形）
    ['siberia_double', 0.4, 0.8, 10, 58, 15, '#eef3da', 0.85],     // 右下大朵莲形花
    ['spider_chrysanthemum', -0.5, 0.7, 8, 62, 305, '#b8d64a', 0.7], // 左下绿蜘蛛菊
    ['spider_chrysanthemum', -0.1, 0.6, 11, 44, 340, '#a8cc3a', 0.65],
    ['spider_chrysanthemum', -0.7, 0.2, 12, 62, 295, '#b8d64a', 0.6],
    ['amaranthus_green', 0.4, 0.8, 8, 40, 20, '#9fb44a'],          // 右前垂苋穗
    ['scabiosa_pod', -0.5, 0.5, 20, 46, 315],                      // 左中绿果
    ['pompon', 0.7, 0.3, 16, 60, 80, '#dfe8b0', 1.0],              // 右侧小绿球
    ['needlesprig', 0.0, -0.7, 22, 34, 180, '#3f6a2c'],            // 背后针叶补满
  ],
  // 玻璃瓶（26 cm）：最高白百合 ≈ 2.4× 瓶高，花团在瓶口上方一拳内
  xzs_glass: [
    ['lily', -0.2, 0.0, 27, 4, 340, '#eef5d8', 0.55],              // 最高白百合
    ['lily', -0.4, 0.2, 20, 32, 280, '#eef5d8', 0.55],             // 左中白百合
    ['needlesprig', -0.6, -0.1, 24, 50, 255, '#7ed24a'],          // 左上绿枝
    ['white_spray', 0.4, -0.2, 22, 28, 60],                       // 右上白小花
    ['camellia', 0.5, 0.2, 24, 30, 75, '#f3f6e4', 1.1],           // 右侧白花
    ['daisy', -0.5, 0.6, 11, 60, 300, '#ffffff', 1.5],            // 左侧雏菊
    ['daisy', -0.2, 0.8, 18, 36, 335, '#ffffff', 1.5],
    ['daisy', 0.0, 0.5, 18, 22, 35, '#ffffff', 1.5],
    ['camellia', -0.1, 0.7, 9, 44, 350, '#f3f6e4', 1.0],
    ['camellia', 0.3, 0.5, 18, 26, 20, '#f3f6e4', 1.1],
    ['siberia', 0.5, 0.6, 11, 56, 45, '#fbfaf4', 0.5],            // 右下白绿百合
    ['eucalyptus', 0.6, -0.3, 22, 56, 105, '#5f9a3a'],             // 右侧绿枝
    ['scabiosa_pod', 0.6, 0.0, 22, 44, 110],                      // 右侧小白球
    ['weeping_sprig', -0.4, 0.4, 16, 80, 320],                    // 左前垂枝
    ['needlesprig', 0.1, -0.7, 20, 30, 170, '#5f9a3a'],
  ],
  // 绿地青花大圆罐（20 cm）：鹤望兰最高 ≈ 2.4× 罐高，大丽花 / 蜘蛛菊团在罐口
  xzs_greenjar: [
    ['bird', 0.2, -0.2, 22, 12, 30, '#2450c8', 1.3, 0.35],        // 顶部右弯鹤望兰
    ['bird', 0.6, 0.0, 15, 44, 70, '#2450c8', 1.1],               // 右侧鹤望兰
    ['bird', 0.3, 0.5, 12, 34, 40, '#2450c8', 1.1],               // 中右
    ['siberia_double', -0.6, 0.0, 22, 34, 300, '#f4a07a', 0.7],   // 左上橙粉大丽花（重瓣花型代）
    ['siberia_double', -0.6, 0.6, 8, 60, 290, '#f4a07a', 0.75],   // 左下
    ['spider_chrysanthemum', 0.0, 0.1, 18, 10, 10, '#ffd21a', 1.2],
    ['spider_chrysanthemum', -0.7, 0.3, 14, 56, 270, '#ffd21a', 1.1],
    ['spider_chrysanthemum', -0.1, 0.8, 8, 50, 330, '#ffd21a', 1.1],
    ['spider_chrysanthemum', 0.7, 0.5, 10, 56, 75, '#ffd21a', 1.05],
    ['spider_chrysanthemum', -0.3, -0.4, 22, 26, 330, '#f5c800', 1.05],
    ['pine', -0.4, -0.5, 18, 36, 320],                            // 松针铺底
    ['pine', 0.5, -0.5, 16, 50, 120],
    ['needlesprig', -0.1, -0.8, 20, 24, 190, '#2f5e24'],
    ['needlesprig', 0.8, 0.2, 12, 62, 95, '#2f5e24'],
  ],
};

/** 实拍复刻用的器皿：青花将军罐、玻璃瓶（磨砂锥形瓶已弃用，用最接近的玻璃瓶）、绿地青花大圆罐 */
export const XZS_DEMO_VESSELS = Object.freeze({ xzs_qinghua: 'qinghua_guan', xzs_glass: 'glass', xzs_greenjar: 'green_qinghua_guan' });

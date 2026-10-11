// 功能开关（唯一配置处）。改这里后重新 npm run build 即可。
// showPrices：花材参考价 / 自填单价 / 小计 / 合计（信息卡、选中面板、采购清单、导出文字与图片）。
//   2026-10-10 决定：价格功能暂不上线 → false。价格数据（public/flower-data.json）、本机自填单价
//   （localStorage 键 zhujian.priceOverride.v1）与全部计算代码都保留，改回 true 即恢复。
export const FEATURES = {
  showPrices: false,
};

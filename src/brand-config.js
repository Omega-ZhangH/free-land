// v3.4 品牌 / 联系方式配置（唯一配置处）。意向卡读取这里。
// 微信二维码：图片放在 public/wechat-qr.png（构建后在站点根目录 wechat-qr.png）。
//   现在这张是「工作室微信二维码（待提供）」占位图；拿到真实二维码后：
//   1) 用真实二维码 PNG（建议 ≥ 480×480、白底）覆盖 public/wechat-qr.png；
//   2) 把下面 wechatQrPending 改成 false（卡片说明文字会从「待提供」改成「扫码添加工作室微信」）；
//   3) 重新 npm run build。
export const BRAND = {
  name: '自由兰',
  en: 'Free Land',
  sub: '3D · 云南花材 · 竹藤干花工作室',
  wechatQr: 'wechat-qr.png',
  wechatQrPending: true,
  wechatQrLabelPending: '工作室微信二维码（待提供）',
  wechatQrLabel: '扫码添加工作室微信',
};

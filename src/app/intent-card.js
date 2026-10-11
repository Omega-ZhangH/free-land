// v3.4 意向卡：把当前作品做成一张可分享的 PNG（作品图 + 花材 / 器皿清单 + 品牌 + 工作室微信二维码区）。
// 只在点「生成意向卡」时才动态加载本模块。不联网、不下单、不支付；价格功能关闭时（FEATURES.showPrices = false）不出现任何价格。
import { VESSELS, GLAZES, glazeOf } from '../porcelain.js';
import { PLANTS } from '../plants.js';
import { FEATURES } from '../features.js';
import { BRAND } from '../brand-config.js';
import { app } from './store.js';
import { isMobile } from './util.js';
import { renderImage } from './exporter.js';
import { currentList } from './shop-ui.js';

export const CARD_W = 1080;
const SANS = '"PingFang SC","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';
const SERIF = '"Songti SC","STSong","Noto Serif SC","Noto Serif CJK SC","Source Han Serif SC",serif';

/** 器皿名（瓷瓶带釉色）；不带尺寸 / 价格（无来源 + 价格功能关闭） */
export function vesselName() {
  const k = app.state.vessel, V = VESSELS[k], g = glazeOf(k, app.state.glaze);
  return g ? `${V.name} · ${GLAZES[g].name}` : V.name;
}
/** 清单行：复用采购清单数据（花材、枝数），另附本作品用到的颜色；价格字段只在 showPrices 打开时才会用到（这里不画） */
export function cardRows() {
  const L = currentList();
  return { L, rows: L.rows.map(r => ({ type: r.type, name: r.name, count: r.count, colors: [...new Set(app.state.stems.filter(s => s.type === r.type).map(s => s.color).filter(Boolean))].slice(0, 6) })) };
}
let qrPromise = null;
function loadQR() {
  if (!qrPromise) qrPromise = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = BRAND.wechatQr; });
  return qrPromise;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

/** 生成意向卡 canvas。note：可选的一句备注（用途 / 期望时间等），只印在卡上，不发送到任何地方。 */
export async function intentCard({ note = '', date = new Date() } = {}) {
  const qr = await loadQR();
  const { L, rows } = cardRows();
  const W = CARD_W, PAD = 64, PH = 860, colW = (W - PAD * 2) / 2, rowH = 58;
  const listRows = Math.max(1, Math.ceil(rows.length / 2));
  const H = 150 + PH + 40 + 96 + listRows * rowH + (note ? 70 : 0) + 40 + 330 + 40;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f1e7'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(120,100,70,${Math.random() * 0.045})`; g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1); }
  g.strokeStyle = '#d8cfbf'; g.lineWidth = 2; g.strokeRect(22, 22, W - 44, H - 44);

  // 抬头
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillStyle = '#3b352c'; g.font = `700 50px ${SERIF}`; g.fillText(BRAND.name, PAD, 104);
  const nw = g.measureText(BRAND.name).width;
  g.font = `500 26px ${SERIF}`; g.fillStyle = '#7a6a4a'; g.fillText(BRAND.en.toUpperCase(), PAD + nw + 16, 104);
  g.textAlign = 'right'; g.fillStyle = '#3b352c'; g.font = `600 34px ${SANS}`; g.fillText('插花意向卡', W - PAD, 98);
  g.font = `400 22px ${SANS}`; g.fillStyle = '#8a8173';
  g.fillText(`${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`, W - PAD, 132);
  g.textAlign = 'left';

  // 作品图
  const PW = W - PAD * 2, y0 = 150;
  let photo = null;
  if (app.state.stems.length || app.vessel) {
    try { photo = renderImage(PW, PH, { ss: isMobile && app.quality !== 'high' ? 1.5 : 2, frame: true, canvasOut: true }); } catch (e) { console.warn('意向卡作品图生成失败', e); }
  }
  g.save(); g.shadowColor = 'rgba(60,40,20,.16)'; g.shadowBlur = 22; g.shadowOffsetY = 6;
  g.fillStyle = '#fff'; g.fillRect(PAD - 8, y0 - 8, PW + 16, PH + 16); g.restore();
  if (photo) g.drawImage(photo, PAD, y0, PW, PH);
  else { g.fillStyle = '#ece5d8'; g.fillRect(PAD, y0, PW, PH); }

  // 清单
  let y = y0 + PH + 40;
  g.fillStyle = '#3b352c'; g.font = `600 30px ${SANS}`;
  g.fillText('花材与器皿', PAD, y + 34);
  g.font = `400 22px ${SANS}`; g.fillStyle = '#8a8173';
  g.textAlign = 'right'; g.fillText(`器皿：${vesselName()}  ·  共 ${L.kinds} 种 ${L.stems} 枝`, W - PAD, y + 34); g.textAlign = 'left';
  y += 60;
  g.strokeStyle = '#d8cfbf'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(PAD, y); g.lineTo(W - PAD, y); g.stroke();
  y += 12;
  if (!rows.length) { g.fillStyle = '#8a8173'; g.font = `400 26px ${SANS}`; g.fillText('还没有花枝（先在「花材」里加几枝）', PAD, y + 38); }
  rows.forEach((r, i) => {
    const cx = PAD + (i % 2) * colW, cy = y + Math.floor(i / 2) * rowH + 38;
    let x = cx;
    for (const col of r.colors) { g.fillStyle = col; g.beginPath(); g.arc(x + 9, cy - 9, 9, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(59,53,44,.25)'; g.lineWidth = 1; g.stroke(); x += 22; }
    if (r.colors.length) x += 6;
    g.fillStyle = '#3b352c'; g.font = `500 28px ${SANS}`;
    let name = r.name; while (name.length > 1 && g.measureText(name).width > colW - (x - cx) - 110) name = name.slice(0, -2) + '…';
    g.fillText(name, x, cy);
    g.textAlign = 'right'; g.fillStyle = '#5a5246'; g.font = `400 26px ${SANS}`; g.fillText(`× ${r.count} 枝`, cx + colW - 24, cy); g.textAlign = 'left';
  });
  y += listRows * rowH;
  if (note) {
    g.fillStyle = '#5a5246'; g.font = `400 26px ${SANS}`;
    let t = `备注：${note}`; while (t.length > 4 && g.measureText(t).width > W - PAD * 2) t = t.slice(0, -2) + '…';
    g.fillText(t, PAD, y + 44); y += 70;
  }
  y += 40;

  // 二维码区 + 说明
  const QS = 260, qx = PAD, qy = y;
  g.fillStyle = '#fff'; roundRect(g, qx - 10, qy - 10, QS + 20, QS + 20, 14); g.fill();
  g.strokeStyle = '#d8cfbf'; g.lineWidth = 1.5; g.stroke();
  if (qr) g.drawImage(qr, qx, qy, QS, QS);
  else {
    g.setLineDash([10, 8]); g.strokeStyle = '#9a8f7c'; g.lineWidth = 3; g.strokeRect(qx + 8, qy + 8, QS - 16, QS - 16); g.setLineDash([]);
    g.fillStyle = '#3b352c'; g.font = `600 24px ${SANS}`; g.textAlign = 'center';
    g.fillText('工作室微信二维码', qx + QS / 2, qy + QS / 2 - 6); g.fillText('（待提供）', qx + QS / 2, qy + QS / 2 + 30); g.textAlign = 'left';
  }
  const tx = qx + QS + 44;
  g.fillStyle = '#3b352c'; g.font = `600 30px ${SANS}`;
  g.fillText(BRAND.wechatQrPending ? BRAND.wechatQrLabelPending : BRAND.wechatQrLabel, tx, qy + 44);
  g.font = `400 23px ${SANS}`; g.fillStyle = '#5a5246';
  const lines = ['把这张卡发给工作室，说明想要的花材、', '颜色和取花时间，工作室会和你确认。', '这是意向，不是订单：不含价格，', '不联网下单，也不涉及支付。'];
  if (FEATURES.showPrices) lines.splice(2, 2, '价格以工作室确认为准。', '这是意向，不是订单，不涉及支付。');
  lines.forEach((t, i) => g.fillText(t, tx, qy + 96 + i * 36));
  // 印章
  g.fillStyle = '#a33a2a'; g.fillRect(W - PAD - 150, qy + QS - 86, 150, 92);
  g.fillStyle = '#f6efe2'; g.textAlign = 'center'; g.font = `700 38px ${SERIF}`; g.fillText(BRAND.name, W - PAD - 75, qy + QS - 36);
  g.font = `600 15px ${SERIF}`; g.fillText(BRAND.en.toUpperCase(), W - PAD - 75, qy + QS - 6); g.textAlign = 'left';
  return c;
}
export async function intentCardURL(opts) { return (await intentCard(opts)).toDataURL('image/png'); }

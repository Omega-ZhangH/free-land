// v3.0-B 真实花材对照：花材信息卡 + 采购清单（纯本地，不联网下单、不支付）
// 数据来自 public/flower-data.json（工作室可直接编辑；无来源字段为「待确认」）
import { FEATURES } from './features.js';
import { fallbackPlantType } from './substitutes.js';
const PENDING = '待确认';
const showPrices = () => FEATURES.showPrices;
/** 数据加载（测试用：直接注入数据对象） */
export function setFlowerData(d) { data = d; loadErr = null; }
const PRICE_KEY = 'zhujian.priceOverride.v1';
const FIELDS = [['season', '昆明斗南常见上市季节'], ['price', '参考价格区间'], ['vaseLife', '瓶插天数'], ['care', '处理要点']];
/** 当前要显示的字段（价格开关关闭时不含 price） */
export const visibleFields = () => FIELDS.filter(([k]) => k !== 'price' || showPrices());
const short = f => (f.pending ? PENDING : Array.isArray(f.value) ? f.value[0] : f.value);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const displayEn = s => String(s ?? '').replace(/\s*·\s*(?:true\s+)?3D\b/ig, '').trim();
const money = v => '¥' + (Math.round(v * 100) / 100).toFixed(2);
const range = (a, b) => (Math.abs(a - b) < 1e-9 ? money(a) : `${money(a)}–${money(b).slice(1)}`);

let data = null, loadErr = null;
export async function loadFlowerData(url = './flower-data.json') {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json();
  } catch (e) { loadErr = e; data = { meta: {}, sources: [], flowers: {} }; console.warn('花材数据读取失败，全部显示待确认：', e.message); }
  return data;
}
export const flowerData = () => data;

/* ---------------- v3.1 别名：app 花材 id → 数据条目 id（数据只存一份，见 flower-data.json meta.appAliases） ---------------- */
const DEFAULT_ALIASES = { mrose: 'rose', bird: 'strelitzia' };
export function dataKeyOf(type) {
  const a = data?.meta?.appAliases || DEFAULT_ALIASES;
  return a[type] || type;
}
export const aliasNoteOf = type => (dataKeyOf(type) !== type ? data?.meta?.appAliasNotes?.[type] || '' : '');

/* ---------------- v3.1 养护文案（public/care-copy.json，来自 ikebana-codex/care-copy.json） ---------------- */
let care = null;
export function setCareCopy(d) { care = d; }
export async function loadCareCopy(url = './care-copy.json') {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status); care = await r.json(); }
  catch (e) { care = { meta: {}, entries: {} }; console.warn('养护文案读取失败：', e.message); }
  return care;
}
/** 某花材的养护文案；没有时返回 null（信息卡显示「待确认」） */
export const careCopyOf = type => care?.entries?.[type] || null;

/** 某花材某字段；缺失时返回「待确认」 */
export function fieldOf(type, key) {
  const f = data?.flowers?.[dataKeyOf(type)]?.[key];
  if (!f || f.value == null || f.value === '' || f.value === PENDING || !f.source) return { value: PENDING, pending: true, source: null, accessed: null, note: f?.note };
  return { ...f, pending: false };
}

/**
 * P2-4：按头数分档的每枝价。数据有 price.perStemByHeads（一头 / 二头 / 三头 / multi）且花材有 headCount
 * （多头模型：开放花 + 花苞总数）时取对应档位；4 头及以上取 multi。没有分档数据时返回 null（沿用整段区间）。
 */
export function tierOf(price, plant) {
  const tiers = price?.perStemByHeads, n = plant?.headCount;
  if (!tiers || !n) return null;
  const t = tiers[n >= 4 ? 'multi' : String(n)];
  return Array.isArray(t) && t.every(Number.isFinite) ? t : null;
}

/* ---------------- 价格覆盖（localStorage） ---------------- */
export function loadOverrides() { try { return JSON.parse(localStorage.getItem(PRICE_KEY) || '{}') || {}; } catch { return {}; } }
function saveOverrides(o) { localStorage.setItem(PRICE_KEY, JSON.stringify(o)); }
export function setOverride(type, v) {
  const o = loadOverrides();
  const n = typeof v === 'string' ? parseFloat(v.replace(/[¥,，\s]/g, '')) : v;
  if (v === null || v === '' || !Number.isFinite(n) || n < 0) delete o[type]; else o[type] = Math.round(n * 100) / 100;
  saveOverrides(o); return o[type] ?? null;
}

/* ---------------- 采购清单计算 ---------------- */
export function shoppingList(stems, PLANTS) {
  const counts = new Map();
  for (const s of stems) {
    const type = fallbackPlantType(s.type, PLANTS);
    if (!type) continue;
    counts.set(type, (counts.get(type) || 0) + 1);
  }
  const ov = loadOverrides();
  const rows = [];
  for (const [type, count] of counts) {
    const p = data?.flowers?.[dataKeyOf(type)]?.price || {};
    let min = null, max = null, from = 'pending';
    if (ov[type] != null) { min = max = ov[type]; from = 'override'; }
    else if (tierOf(p, PLANTS[type])) { [min, max] = tierOf(p, PLANTS[type]); from = 'data'; }
    else if (Number.isFinite(p.perStemMin) && Number.isFinite(p.perStemMax)) { min = p.perStemMin; max = p.perStemMax; from = 'data'; }
    rows.push({ type, name: PLANTS[type]?.name || type, count, min, max, from, pending: from === 'pending',
      subMin: min == null ? null : min * count, subMax: max == null ? null : max * count });
  }
  const order = Object.keys(PLANTS);
  rows.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const priced = rows.filter(r => !r.pending), pending = rows.filter(r => r.pending);
  return {
    rows, stems: rows.reduce((a, r) => a + r.count, 0), kinds: rows.length,
    totalMin: priced.reduce((a, r) => a + r.subMin, 0), totalMax: priced.reduce((a, r) => a + r.subMax, 0),
    pendingCount: pending.length, pendingStems: pending.reduce((a, r) => a + r.count, 0), pendingNames: pending.map(r => r.name),
  };
}
const unitText = r => (r.pending ? PENDING : range(r.min, r.max));
const subText = r => (r.pending ? PENDING : range(r.subMin, r.subMax));
export function totalText(L) {
  if (!L.rows.length) return '¥0.00';
  const t = L.rows.length === L.pendingCount ? '—' : range(L.totalMin, L.totalMax);
  return t;
}
export function totalNote(L) {
  return L.pendingCount ? `合计不含待确认的 ${L.pendingCount} 种花材（${L.pendingNames.join('、')}，共 ${L.pendingStems} 枝）` : '所有花材均已计价';
}

/** 纯文本清单 */
export function shoppingText(L, { vessel = '', date = new Date() } = {}) {
  const d = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const lines = [`自由兰 Free Land · 采购清单（${d}）`];
  if (vessel) lines.push(`器皿：${vessel}`);
  lines.push(`共 ${L.kinds} 种 ${L.stems} 枝`, '');
  if (!showPrices()) {
    // 价格功能关闭：只列花材、枝数与季节 / 瓶插 / 处理要点
    L.rows.forEach((r, i) => {
      lines.push(`${i + 1}. ${r.name} × ${r.count} 枝`);
      lines.push(`   上市季节：${short(fieldOf(r.type, 'season'))}；瓶插：${short(fieldOf(r.type, 'vaseLife'))}；处理要点：${short(fieldOf(r.type, 'care'))}`);
    });
    lines.push('', '「—」表示待确认，暂无可靠公开来源，请向工作室确认。');
    return lines.join('\n');
  }
  L.rows.forEach((r, i) => lines.push(`${i + 1}. ${r.name} × ${r.count} 枝  单价 ${unitText(r)}${r.from === 'override' ? '（自填）' : ''}  小计 ${subText(r)}`));
  lines.push('', `估算合计：${totalText(L)}`, totalNote(L));
  lines.push('说明：参考价为昆明斗南批发参考价（多德花卉网 2026-10-10 报价，C–A 级），每日变动，不含包装/运费；「自填」为本机手动单价。');
  return lines.join('\n');
}

/** 导出 PNG：清单表格 + 可选作品缩略图 */
export function shoppingPNG(L, { photo = null, vessel = '', date = new Date() } = {}) {
  const W = 1080, PAD = 56, rowH = 64, headH = photo ? 560 : 170;
  const H = headH + 70 + rowH * Math.max(1, L.rows.length) + 250;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const sans = '"PingFang SC","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';
  g.fillStyle = '#f6f1e7'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#d8cfbf'; g.lineWidth = 2; g.strokeRect(20, 20, W - 40, H - 40);
  g.fillStyle = '#3b352c'; g.font = `600 44px ${sans}`; g.textBaseline = 'alphabetic';
  g.fillText('自由兰 Free Land · 采购清单', PAD, 96);
  g.font = `400 24px ${sans}`; g.fillStyle = '#8a8173';
  const d = `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
  g.fillText(`${d}${vessel ? '  ·  ' + vessel : ''}  ·  共 ${L.kinds} 种 ${L.stems} 枝`, PAD, 138);
  let y = 170;
  if (photo) {
    const ph = 370, pw = Math.round(photo.width / photo.height * ph);
    g.drawImage(photo, (W - pw) / 2, y + 10, pw, ph); y += ph + 30;
  }
  const cols = [PAD, PAD + 380, PAD + 500, PAD + 740];
  g.fillStyle = '#ebe3d4'; g.fillRect(PAD - 12, y + 10, W - 2 * PAD + 24, 50);
  g.fillStyle = '#5a5246'; g.font = `600 24px ${sans}`;
  const P = showPrices();
  (P ? ['花材', '枝数', '单价（元/枝）', '小计（元）'] : ['花材', '枝数', '上市季节', '瓶插天数']).forEach((t, i) => g.fillText(t, cols[i], y + 44));
  const fit = (t, w) => { t = String(t); while (t.length > 1 && g.measureText(t).width > w) t = t.slice(0, -2) + '…'; return t; };
  y += 60;
  g.font = `400 26px ${sans}`;
  for (const r of L.rows) {
    y += rowH;
    g.fillStyle = '#3b352c'; g.fillText(r.name + (r.from === 'override' ? ' *' : ''), cols[0], y - 22);
    g.fillText(String(r.count), cols[1], y - 22);
    if (P) {
      g.fillStyle = r.pending ? '#b0703c' : '#3b352c';
      g.fillText(unitText(r), cols[2], y - 22); g.fillText(subText(r), cols[3], y - 22);
    } else {
      const se = fieldOf(r.type, 'season'), vl = fieldOf(r.type, 'vaseLife');
      g.fillStyle = se.pending ? '#b0703c' : '#3b352c'; g.fillText(fit(short(se), 225), cols[2], y - 22);
      g.fillStyle = vl.pending ? '#b0703c' : '#3b352c'; g.fillText(fit(short(vl), W - PAD - cols[3]), cols[3], y - 22);
    }
    g.strokeStyle = '#e2d9c8'; g.lineWidth = 1; g.beginPath(); g.moveTo(PAD - 12, y); g.lineTo(W - PAD + 12, y); g.stroke();
  }
  y += 62; g.fillStyle = '#3b352c'; g.font = `600 32px ${sans}`;
  if (!P) {
    g.font = `400 22px ${sans}`; g.fillStyle = '#8a8173';
    g.fillText('处理要点见 app 内花材信息卡。「—」表示待确认，暂无可靠公开来源，请向工作室确认。', PAD, y);
  } else {
  g.fillText(`估算合计：${totalText(L)}`, PAD, y);
  g.font = `400 22px ${sans}`; g.fillStyle = L.pendingCount ? '#b0703c' : '#8a8173';
  g.fillText(totalNote(L), PAD, y + 40);
  g.fillStyle = '#8a8173'; g.font = `400 19px ${sans}`;
  g.fillText('参考价：昆明斗南批发参考价（多德花卉网 2026-10-10 报价，C–A 级），', PAD, y + 78);
  g.fillText('每日变动，不含包装/运费。* 为本机自填单价。', PAD, y + 106);
  g.fillText('「—」表示待确认，暂无可靠公开来源，请向工作室询价。', PAD, y + 134);
  }
  g.fillStyle = '#a33a2a'; g.fillRect(W - PAD - 116, H - PAD - 76, 116, 76);
  g.fillStyle = '#f6efe2'; g.textAlign = 'center';
  g.font = `700 30px ${sans}`; g.fillText('自由兰', W - PAD - 58, H - PAD - 38);
  g.font = `600 13px ${sans}`; g.fillText('FREE LAND', W - PAD - 58, H - PAD - 14); g.textAlign = 'left';
  return c;
}

/* ---------------- 花材信息卡（HTML） ---------------- */
/** 信息卡顶部提醒；纯价格口径的提醒（cardNoteTopic:'price'）随价格开关隐藏 */
export function cardNoteOf(type, PLANTS) {
  const fl = data?.flowers?.[dataKeyOf(type)];
  const own = !fl?.cardNote || (fl.cardNoteTopic === 'price' && !showPrices()) ? '' : fl.cardNote;
  // v3.2：扫描花材没有数据条目（全部字段「待确认」），说明写在花材定义的 note 里
  return [PLANTS?.[type]?.note || '', aliasNoteOf(type), fl?.aliasNote || '', own].filter(Boolean).join(' ');
}
/** Codex 别名定稿里「待确认」的对应（如 尤加利 ↔ 尤加利（银元）），只提示，不合并 */
export function aliasPendingHTML(type) {
  const list = data?.flowers?.[dataKeyOf(type)]?.aliasPending || [];
  return list.map(x => `<div class="fi-row is-pending" data-field="alias-${esc(x.with)}"><div class="fi-lab">同一商品？</div><div class="fi-val">与「${esc(x.name)}」是否同一商品：<span class="pending" title="待确认" aria-label="待确认">—</span><div class="fi-src"><span>Codex 别名定稿 ${esc(x.key)}：缺斗南商品名 ↔ 学名的可靠对应，暂不合并。</span></div></div></div>`).join('');
}
/** 养护文案块：原文 + flag 提醒 + 来源（不含任何价格） */
export function careHTML(type) {
  const c = careCopyOf(type);
  if (!c) return `<div class="fi-care is-pending" data-care="none"><div class="fi-lab">养护要点</div><div class="fi-val"><span class="pending" title="待确认" aria-label="待确认">—</span><div class="fi-src"><span>暂无经核对的养护文案。</span></div></div></div>`;
  const src = c.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title || s.url)}">${esc(s.title || hostOf(s.url))}</a>`).join('、');
  return `<div class="fi-care" data-care="${esc(c.copyId)}"><div class="fi-lab">养护要点</div><div class="fi-val"><p class="care-text">${esc(c.text)}</p>`
    + (c.flag ? `<p class="care-flag" data-flag="1">⚠ 资料说明：${esc(c.flag)}</p>` : '')
    + (src ? `<div class="fi-src">来源：${src}</div>` : '') + '</div></div>';
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const aTag = u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(hostOf(u))}</a>`;
function srcLink(f) {
  // v3.0-D：待确认字段也显示「为什么查不到」的说明；多来源时列出全部
  if (f.pending || !f.source) return f.note ? `<div class="fi-src"><span>${esc(f.note)}</span></div>` : '';
  const more = (f.sources || []).filter(u => u && u !== f.source);
  return `<div class="fi-src">来源：${aTag(f.source)}${more.length ? ` · 另见 ${more.map(aTag).join('、')}` : ''} · 访问 ${esc(f.accessed)}${f.note ? `<br><span>${esc(f.note)}</span>` : ''}</div>`;
}
/** 花材是否在 app 中显示（数据里 inApp:false 的条目等模型做好后再显示） */
export const flowerVisible = (type, PLANTS) => !!PLANTS[type] && data?.flowers?.[dataKeyOf(type)]?.inApp !== false;
export function infoHTML(type, PLANTS, { compact = false } = {}) {
  const p = PLANTS[type];
  // 只改显示：有值的字段在前；值为「待确认」的字段收进「另有 N 项待确认」，默认折叠。
  const fieldRows = visibleFields().map(([k, lab]) => {
    const f = fieldOf(type, k);
    const v = f.pending ? `<span class="pending" title="待确认" aria-label="待确认">—</span>` : Array.isArray(f.value) ? `<ul>${f.value.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(f.value);
    return { pending: !!f.pending, html: `<div class="fi-row${f.pending ? ' is-pending' : ''}" data-field="${k}"><div class="fi-lab">${lab}</div><div class="fi-val">${v}${compact ? '' : srcLink(f)}</div></div>` };
  });
  const known = fieldRows.filter(r => !r.pending).map(r => r.html).join('');
  const pendingFields = fieldRows.filter(r => r.pending).map(r => r.html);
  const care = compact ? '' : careHTML(type);
  const carePending = !compact && !careCopyOf(type);
  const alias = compact ? '' : aliasPendingHTML(type);
  const aliasCount = compact ? 0 : (data?.flowers?.[dataKeyOf(type)]?.aliasPending || []).length;
  const folded = [];
  if (carePending && care) folded.push(care);
  folded.push(...pendingFields);
  if (alias) folded.push(alias);
  const nFold = (carePending ? 1 : 0) + pendingFields.length + aliasCount;
  const fold = nFold ? `<details class="fi-pending"><summary>另有 ${nFold} 项待确认</summary><div class="fi-pending-body">${folded.join('')}</div></details>` : '';
  const tag = p.tag ? `<span class="fi-tag">${esc(p.tag)}</span>` : '';
  const badge = nFold ? `<span class="fi-badge">${nFold} 项待确认</span>` : '';
  return `<div class="fi" data-type="${type}"><div class="fi-head"><b>${esc(p.name)}${tag}</b><small><i>${esc(displayEn(p.en))}</i></small>${badge}</div>${cardNoteOf(type, PLANTS) ? `<p class="fi-note">${esc(cardNoteOf(type, PLANTS))}</p>` : ''}${carePending ? '' : care}${known}${fold}`
    + (compact ? '' : `<p class="fi-foot">${showPrices() ? '价格为斗南批发参考价，每日变动；' : ''}「—」= 暂未找到可靠公开来源，资料整理中。${loadErr ? '<br><b class="warn-text">数据文件读取失败，全部按「—」显示。</b>' : ''}</p>`) + '</div>';
}

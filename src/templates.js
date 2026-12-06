// 练习模板：主枝 / 副枝 / 客枝 的目标角度与长度（相对器皿尺寸 S = 高 + 口径/宽）
// tilt：与竖直方向夹角（°）；rot：朝向（0° 朝向观者，90° 向右，270° 向左，180° 向后）；len：相对 S 的倍数
import { PHOTO_TEMPLATES } from './photo-templates.js';
import { YOONGCU_TEMPLATES } from './yoongcu-templates.js';

export const ROLES = ['主枝', '副枝', '客枝'];
export const ROLE_COLORS = [0xb0573c, 0x5f7c47, 0x4f6f96];

export const TEMPLATES = {
  rishin: {
    name: '池坊 · 立真', short: '立真',
    desc: '主枝挺立略前倾，副枝向左后方展开，客枝向右前方低伸，三枝成不等边三角。',
    stems: [{ tilt: 10, rot: 330, len: 1.5 }, { tilt: 38, rot: 245, len: 1.05 }, { tilt: 58, rot: 50, len: 0.7 }],
  },
  keisha: {
    name: '小原流 · 倾斜型', short: '倾斜型',
    desc: '主枝向左前方倾斜约 45–60°，副枝较直立，客枝向右前方，整体呈流动斜线。',
    stems: [{ tilt: 52, rot: 295, len: 1.4 }, { tilt: 15, rot: 340, len: 1.0 }, { tilt: 62, rot: 60, len: 0.65 }],
  },
  triangle: {
    name: '西式 · 三角形', short: '三角形',
    desc: '主枝垂直定高，左右两枝水平伸展定宽，形成对称三角轮廓。',
    stems: [{ tilt: 0, rot: 0, len: 1.4 }, { tilt: 78, rot: 270, len: 0.85 }, { tilt: 78, rot: 90, len: 0.85 }],
    silhouette: [[0, 1.55], [-0.95, 0.12], [0.95, 0.12]],
  },
  lshape: {
    name: '西式 · L 形', short: 'L 形',
    desc: '主枝垂直，副枝向右水平伸出，客枝短而前倾，构成 L 形不对称轮廓。',
    stems: [{ tilt: 0, rot: 330, len: 1.4 }, { tilt: 80, rot: 90, len: 0.9 }, { tilt: 35, rot: 15, len: 0.45 }],
    silhouette: [[-0.22, 1.5], [0.08, 1.5], [0.08, 0.3], [1.0, 0.3], [1.0, 0.0], [-0.22, 0.0]],
  },
  crescent: {
    name: '西式 · 新月形', short: '新月形',
    desc: '主枝向左上弧起，副枝向右下垂落，客枝居中稍前，形成一弯新月。',
    stems: [{ tilt: 40, rot: 285, len: 1.25 }, { tilt: 82, rot: 85, len: 0.8 }, { tilt: 25, rot: 10, len: 0.4 }],
    silhouette: 'crescent',
  },
  // v3.3：一枝独插（单枝练习；建议器皿梅瓶，也可用于观音瓶 / 其他小口瓶）。只是练习模板，不限制插几枝。
  ikkarin: {
    name: '一枝独插', short: '一枝',
    desc: '只插一枝：枝条从瓶口斜出约 25°，略偏左前，露出长度约为瓶高的 1.4 倍，看一枝的姿态与留白。',
    vessel: 'meiping',
    stems: [{ tilt: 25, rot: 320, len: 0.9, mat: 'camellia', label: '山茶' }],
  },
  // v3.0-D：四个照片模板（ikebana-codex 从照片量取；tilt 可 >85° = 垂枝，见 physics.js CASCADE_*）
  ...PHOTO_TEMPLATES,
  // 2026-10-20：三个作品模板（参考 @yoongcu；花材替身见 yoongcu-templates.js 的 placeholder）
  ...YOONGCU_TEMPLATES,
};

export function dirOf(tilt, rot) {
  const t = tilt * Math.PI / 180, r = rot * Math.PI / 180;
  return [Math.sin(t) * Math.sin(r), Math.cos(t), Math.sin(t) * Math.cos(r)];
}
const angleBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180 / Math.PI;

/** 单枝评分分量：角度与长度偏差使用同一套权重（匹配与评分一致） */
export const W_ANG = 0.6, W_LEN = 0.4, ANG_TOL = 40, LEN_TOL = 0.5;
export function stemScore(stem, target) {
  const ang = angleBetween(stem.dir, target.dir), lenDev = target.L > 0 ? (stem.len - target.L) / target.L : 0;
  const frac = W_ANG * Math.max(0, 1 - ang / ANG_TOL) + W_LEN * Math.max(0, 1 - Math.abs(lenDev) / LEN_TOL);
  return { ang, lenDev, frac, score: Math.round(100 * frac) };
}
/** 匹配成本 = 1 − 单枝得分（与评分同权重）；另加极小的未截断偏差项用于打破并列 */
export function matchCost(stem, target) {
  const r = stemScore(stem, target);
  return 1 - r.frac + 1e-3 * (W_ANG * r.ang / ANG_TOL + W_LEN * Math.abs(r.lenDev) / LEN_TOL);
}
const EMPTY_COST = 2; // 某角色空缺的成本（大于任何一枝的成本，保证有枝就填）

/**
 * 角色匹配：手动指定 role 的枝条优先；其余空缺角色在「自动」枝条中枚举全部排列（3 个角色 → 最多 n·(n−1)·(n−2) 种），取总成本最小。
 * 返回 [stem|null, ...]（长度 = 模板枝数；v3.3 起模板可以只有 1 枝，如「一枝独插」）
 */
export function assignRoles(targets, stems) {
  const R = targets.length, out = new Array(R).fill(null), used = new Set();
  for (let i = 0; i < R; i++) { const f = stems.find(s => s.role === i && !used.has(s.id)); if (f) { out[i] = f; used.add(f.id); } }
  const free = out.map((_, i) => i).filter(i => !out[i]);
  const auto = stems.filter(s => !used.has(s.id) && (s.role == null || s.role < 0));
  if (!free.length || !auto.length) return out;
  const C = auto.map(s => free.map(i => matchCost(s, targets[i])));
  let best = Infinity, pick = null;
  const cur = [], taken = new Array(auto.length).fill(false);
  const rec = (k, acc) => {
    if (acc >= best) return;
    if (k === free.length) { best = acc; pick = cur.slice(); return; }
    for (let j = 0; j < auto.length; j++) if (!taken[j]) { taken[j] = true; cur[k] = j; rec(k + 1, acc + C[j][k]); taken[j] = false; }
    cur[k] = -1; rec(k + 1, acc + EMPTY_COST);
  };
  rec(0, 0);
  free.forEach((i, k) => { if (pick && pick[k] >= 0) out[i] = auto[pick[k]]; });
  return out;
}

/**
 * 评分：stems = [{id, name, dir:[x,y,z], len, role}]，role 为 0/1/2 时强制匹配，否则在全部排列中取总成本最小的匹配
 */
export function scoreArrangement(tpl, S, stems) {
  const targets = tpl.stems.map(t => ({ ...t, dir: dirOf(t.tilt, t.rot), L: t.len * S }));
  const assigned = assignRoles(targets, stems), result = [];
  for (let i = 0; i < targets.length; i++) {
    const best = assigned[i], t = targets[i];
    if (!best) { result.push({ role: i, target: t, stem: null, score: 0 }); continue; }
    const { ang, lenDev, score } = stemScore(best, t);
    result.push({ role: i, target: t, stem: best, ang, lenDev, score });
  }
  const total = Math.round(result.reduce((a, r) => a + r.score, 0) / result.length);
  // 比例：主:副:客
  const lens = result.map(r => r.stem ? r.stem.len : 0);
  const ratio = lens[0] ? lens.map(l => +(l / lens[0]).toFixed(2)) : null;
  const tratio = targets.map(t => +(t.L / targets[0].L).toFixed(2));
  const grade = total >= 90 ? '优' : total >= 75 ? '良' : total >= 60 ? '可' : '待练习';
  return { result, total, ratio, tratio, grade, mainToS: lens[0] ? +(lens[0] / S).toFixed(2) : null };
}

// 龟背叶（龟背竹 Monstera deliciosa 的切叶，花市按单片带长叶柄出售）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（Wikimedia Commons 实拍，参考图只留本地，不进仓库）：
// - 叶身宽心形，基部是一个深的心形缺口（叶柄插在缺口顶点），两片基部圆裂片垂到叶柄两侧；先端短渐尖。
// - 成熟叶从叶缘向主脉方向羽状深裂，裂片带状、先端圆钝；裂口之间、靠近主脉处有 1–2 排椭圆形穿孔（沿侧脉方向拉长）。
// - 主脉粗而突出（背面隆起明显），侧脉从主脉斜出、近叶缘略向先端弯；正面侧脉微凹。
// - 厚革质：正面深绿半光泽（蜡质），背面浅一档、哑光。
// - 叶柄长而光滑，上面（朝叶正面）有一条纵沟，基部带叶鞘翼；叶身与叶柄接处有略粗的关节（叶枕）。
// - 叶身不平：整片向前倾、沿主脉有一道柔和的弧，两半叶略呈浅 V、叶缘下垂，裂片各自轻微起伏。
// 三种尺寸按叶龄：大叶裂得深、两排孔；中叶裂片少、一排孔；小叶（幼叶）只有一两道浅裂，几乎无孔。
//
// 做法：叶身在平面 (x 横向, y 沿主脉) 上用有符号距离场描述（心形轮廓 ∖ 裂口 ∖ 椭圆孔），
// 在规则网格上按零等值线裁三角形（裁出来的边与相邻三角形共用顶点，网格是焊接的），
// 再把平面坐标映射到弯曲的三维叶面；背面按厚度沿法线偏移（主脉、侧脉更厚 → 背面隆起），边缘补侧壁。
import * as THREE from 'three';
import { V3, rng } from '../geom.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const D2R = Math.PI / 180;

/** 三个叶龄档。Lb 叶身长（主脉长，cm），W 叶宽，n 每侧主侧脉数，splitPairs 开裂的脉间，innerFrac 裂口内端在“主脉→叶缘”上的位置，holeRows 孔排位置 */
const SIZES = {
  monstera_l: { Lb: 40, W: 40, n: 9, split: 'all', innerFrac: [0.28, 0.55], holeRows: [0.07, 0.27], holeP: 0.92, slitIn: 0.008, slitOut: 0.03, petR: 0.72, mature: true },
  monstera_m: { Lb: 29, W: 28, n: 7, split: 'all', innerFrac: [0.5, 0.62], holeRows: [0.18], holeP: 0.65, slitIn: 0.01, slitOut: 0.028, petR: 0.58 },
  monstera_s: { Lb: 18, W: 16.5, n: 6, split: [1, 3], innerFrac: [0.68, 0.8], holeRows: [], holeP: 0, slitIn: 0.011, slitOut: 0.024, petR: 0.42 },
};

// 半边轮廓（x ≥ 0），x 以半宽为 1，y 以叶身长为 1；从先端顺时针到心形缺口顶点
const HALF_OUTLINE = [
  [0, 1.02], [0.04, 0.99], [0.15, 0.95], [0.36, 0.89], [0.6, 0.78], [0.82, 0.63], [0.97, 0.43], [1.0, 0.24], [0.95, 0.06],
  [0.82, -0.08], [0.6, -0.17], [0.38, -0.19], [0.2, -0.14], [0.09, -0.06], [0.03, -0.015], [0, 0],
];

// 成熟大叶：基部更宽、基部裂片更饱满，先端短渐尖（对照 ref5）
const HALF_OUTLINE_MATURE = [
  [0, 1.07], [0.025, 1.025], [0.07, 0.985], [0.2, 0.935], [0.44, 0.85], [0.7, 0.72], [0.9, 0.55], [1.0, 0.36], [1.03, 0.17], [0.99, 0.0],
  [0.86, -0.13], [0.64, -0.21], [0.4, -0.22], [0.2, -0.16], [0.08, -0.07], [0.025, -0.015], [0, 0],
];

function outlinePolygon(Lb, W, random, mature) {
  if (!mature) {
    const half = HALF_OUTLINE.map(([x, y]) => V3(x * W * 0.5, y * Lb, 0));
    const curve = new THREE.CatmullRomCurve3(half, false, 'centripetal');
    const pts = curve.getSpacedPoints(110).map((p) => [p.x, p.y]);
    const left = pts.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
    return pts.concat(left); // 闭合多边形：右半 + 左半
  }
  // 成熟叶两半不对称：一侧略宽、叶缘有低频起伏
  const asym = (0.035 + 0.03 * random()) * (random() < 0.5 ? -1 : 1);
  const halfOf = (sx, ph) => {
    const pts = HALF_OUTLINE_MATURE.map(([x, y]) => V3(x * W * 0.5 * sx * (1 + 0.035 * Math.sin(y * 7.5 + ph) * sstep(0.02, 0.2, x)), y * Lb, 0));
    return new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(130).map((p) => [p.x, p.y]);
  };
  const right = halfOf(1 + asym, random() * 6.28);
  const left = halfOf(1 - asym, random() * 6.28).slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  return right.concat(left);
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy || 1e-12;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return [Math.sqrt(ex * ex + ey * ey), t];
}

function polySdf(poly, px, py) {
  let d = Infinity, inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    d = Math.min(d, segDist(px, py, ax, ay, bx, by)[0]);
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
}

/** 折线（带累计长度）上最近点：返回 [距离, 沿线长度] */
function polyNearest(line, px, py) {
  let best = Infinity, bt = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const [d, t] = segDist(px, py, a[0], a[1], b[0], b[1]);
    if (d < best) { best = d; bt = a[2] + (b[2] - a[2]) * t; }
  }
  return [best, bt];
}

/** 从主脉 (0, y0) 出发、初始与主脉夹角 ang、向先端慢慢弯的侧脉折线；side = ±1 */
function veinLine(y0, ang, side, len, bend, steps = 10) {
  const out = [[0, y0, 0]];
  let x = 0, y = y0, s = 0;
  const ds = len / steps;
  for (let i = 0; i < steps; i++) {
    const a = ang - bend * ((i + 0.5) / steps);
    x += side * Math.sin(a) * ds;
    y += Math.cos(a) * ds;
    s += ds;
    out.push([x, y, s]);
  }
  return out;
}

function pointAt(line, s) {
  for (let i = 1; i < line.length; i++) {
    if (line[i][2] >= s || i === line.length - 1) {
      const a = line[i - 1], b = line[i];
      const f = clamp((s - a[2]) / (b[2] - a[2] || 1), 0, 1);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, b[0] - a[0], b[1] - a[1]];
    }
  }
  return line[0];
}

/** 叶身二维布局：轮廓、侧脉、裂口、孔，以及合成的有符号距离函数 */
function leafLayout(cfg, random) {
  const { Lb, W, n } = cfg;
  const mature = !!cfg.mature;
  const poly = outlinePolygon(Lb, W, random, mature);
  const heart = (x, y) => polySdf(poly, x, y);
  const reachOf = (line) => {
    let s = 0;
    const step = Lb * 0.01;
    while (s < line[line.length - 1][2]) {
      const p = pointAt(line, s);
      if (heart(p[0], p[1]) > 0) return s;
      s += step;
    }
    return s;
  };
  const veins = [];
  // 基部侧脉向外偏后，越往先端越斜向上；成熟叶张得更开（从叶柄接点放射状）
  const angOf = mature ? (t) => (122 - 88 * Math.pow(t, 0.85)) * D2R : (t) => (108 - 68 * Math.pow(t, 0.8)) * D2R;
  const bendOf = mature ? (t) => (26 + 12 * t) * D2R : (t) => (30 + 12 * t) * D2R;
  const y0Of = (t) => Lb * (0.015 + 0.8 * Math.pow(t, 1.08));
  for (const side of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const line = veinLine(y0Of(t), angOf(t) + (random() - 0.5) * (mature ? 7 : 3) * D2R, side, Lb * 1.2, bendOf(t));
      veins.push({ side, i, line, reach: reachOf(line) });
    }
  }
  const slits = [];
  const holes = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < n - 1; i++) {
      const tm = (i + 0.5) / (n - 1);
      const jit = mature ? (random() - 0.5) * 8 * D2R : 0;
      const line = veinLine(y0Of(tm), angOf(tm) + jit, side, Lb * 1.3, bendOf(tm), 12);
      const R = reachOf(line);
      let slitIn = R;
      const want = (cfg.split === 'all' && tm < 0.8) || (cfg.split !== 'all' && cfg.split.includes(i));
      if (want && R > Lb * 0.12) {
        let f = cfg.innerFrac[0] + (cfg.innerFrac[1] - cfg.innerFrac[0]) * random();
        if (mature && random() < 0.22) f = 0.12 + 0.1 * random(); // 有几道几乎裂到主脉
        // 先端附近两道裂口浅一些；最基部那道也浅一点
        const tipK = 1 - 0.6 * sstep(0.55, 0.86, tm) - 0.15 * (i === 0 ? 1 : 0);
        const sIn = R * (1 - (1 - f) * tipK);
        if (mature) {
          // 裂口楔形张开、宽窄不一 → 裂片带状、向先端收窄
          slits.push({ line, sIn, R, rIn: cfg.slitIn * Lb, rOut: Lb * (0.042 + 0.04 * random()), pw: 0.9, round: 0 });
        } else {
          slits.push({ line, sIn, R, rIn: cfg.slitIn * Lb, rOut: cfg.slitOut * Lb * (0.8 + 0.4 * random()) });
        }
        slitIn = sIn;
      }
      if (mature) {
        // 孔：落在两侧脉之间（裂口线延长到主脉的那段），大小不一、沿脉拉长；裂得近主脉的只剩一个或没有
        const room = Math.min(slitIn, R * 0.6) - Lb * 0.02;
        let s0 = Lb * 0.025 + R * 0.03 * random();
        for (let q = 0; q < 2 && tm <= 0.92; q++) {
          if (random() > cfg.holeP) { s0 += Lb * 0.06; continue; }
          const k = (0.55 + 0.95 * random()) * (1 - 0.3 * tm);
          const a = Lb * 0.022 * k * (1.4 + random());
          if (s0 + 2 * a > room) break;
          const p = pointAt(line, s0 + a);
          const dl = Math.hypot(p[2], p[3]) || 1;
          holes.push({ cx: p[0], cy: p[1], ux: p[2] / dl, uy: p[3] / dl, a, b: Lb * 0.0125 * k * (0.75 + 0.5 * random()) });
          s0 += 2 * a + Lb * (0.025 + 0.03 * random());
        }
        continue;
      }
      for (const fr of cfg.holeRows) {
        if (random() > cfg.holeP) continue;
        if (tm > 0.9) continue;
        const s = R * (fr + (random() - 0.5) * 0.05) + Lb * 0.025;
        const p = pointAt(line, s);
        const dl = Math.hypot(p[2], p[3]) || 1;
        const k = (0.75 + 0.5 * random()) * (1 - 0.35 * tm);
        holes.push({ cx: p[0], cy: p[1], ux: p[2] / dl, uy: p[3] / dl, a: Lb * 0.036 * k, b: Lb * 0.016 * (0.8 + 0.4 * random()) });
      }
    }
  }
  const sdf = (x, y) => {
    let d = heart(x, y);
    for (const sl of slits) {
      const [dist, s] = polyNearest(sl.line, x, y);
      if (s < sl.sIn) {
        // 内端圆头
        const p = pointAt(sl.line, sl.sIn);
        d = Math.max(d, -(Math.hypot(x - p[0], y - p[1]) - sl.rIn));
        continue;
      }
      const f = clamp((s - sl.sIn) / Math.max(1e-3, sl.R - sl.sIn), 0, 1.3);
      const r = sl.rIn + (sl.rOut - sl.rIn) * Math.pow(f, sl.pw ?? 1.4) + sl.rOut * (sl.round ?? 0.6) * sstep(0.8, 1.15, f); // 近叶缘张开
      d = Math.max(d, -(dist - r));
    }
    for (const h of holes) {
      const dx = x - h.cx, dy = y - h.cy;
      const al = dx * h.ux + dy * h.uy, pe = -dx * h.uy + dy * h.ux;
      const e = Math.sqrt((al / h.a) ** 2 + (pe / h.b) ** 2);
      d = Math.max(d, -(e - 1) * h.b);
    }
    return d;
  };
  // 侧脉强度（0–1），给凹陷 / 厚度 / 颜色用
  const veinW = Math.max(0.18, Lb * 0.0065);
  const veinAt = (x, y) => {
    let m = 0;
    const side = x >= 0 ? 1 : -1;
    for (const v of veins) {
      if (v.side !== side) continue;
      const [d, s] = polyNearest(v.line, x, y);
      if (s > v.reach) continue;
      const fade = 1 - 0.6 * (s / Math.max(1, v.reach));
      m = Math.max(m, Math.exp(-((d / veinW) ** 2)) * fade);
    }
    return m;
  };
  return { poly, sdf, veinAt, veins, slits, holes, mature };
}

/** 按距离场在网格上裁出叶身三角形（焊接） */
function clipGrid(sdf, x0, x1, y0, y1, cell) {
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const cols = nx + 1;
  const gx = [], gy = [], gd = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * cell, y = y0 + j * cell;
    gx.push(x); gy.push(y); gd.push(sdf(x, y));
  }
  const vx = [], vy = [], map = new Map(), tris = [];
  const vid = (g) => {
    const key = 'g' + g;
    let k = map.get(key);
    if (k === undefined) { k = vx.length; vx.push(gx[g]); vy.push(gy[g]); map.set(key, k); }
    return k;
  };
  const eid = (a, b) => {
    const key = a < b ? `e${a}_${b}` : `e${b}_${a}`;
    let k = map.get(key);
    if (k === undefined) {
      let t = gd[a] / (gd[a] - gd[b]);
      let px = gx[a] + (gx[b] - gx[a]) * t, py = gy[a] + (gy[b] - gy[a]) * t;
      // 一步割线修正，让裁边更贴零等值线
      const dm = sdf(px, py);
      if (Math.abs(dm) > 1e-4) {
        const [qa, qd] = dm * gd[a] > 0 ? [t, dm] : [0, gd[a]];
        const [qb, qe] = dm * gd[a] > 0 ? [1, gd[b]] : [t, dm];
        const t2 = qa + (qb - qa) * (qd / (qd - qe));
        if (Number.isFinite(t2)) { t = clamp(t2, 0, 1); px = gx[a] + (gx[b] - gx[a]) * t; py = gy[a] + (gy[b] - gy[a]) * t; }
      }
      k = vx.length; vx.push(px); vy.push(py); map.set(key, k);
    }
    return k;
  };
  const tri = (a, b, c) => {
    const g = [a, b, c];
    const ins = g.map((q) => gd[q] < 0);
    const cnt = ins.filter(Boolean).length;
    if (cnt === 0) return;
    if (cnt === 3) { tris.push(vid(a), vid(b), vid(c)); return; }
    const poly = [];
    for (let k = 0; k < 3; k++) {
      const p = g[k], q = g[(k + 1) % 3];
      if (ins[k]) poly.push(vid(p));
      if (ins[k] !== ins[(k + 1) % 3]) poly.push(eid(p, q));
    }
    for (let k = 1; k + 1 < poly.length; k++) tris.push(poly[0], poly[k], poly[k + 1]);
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    // 交替对角线，减少方向性
    if ((i + j) & 1) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); }
  }
  // 去掉面积极小的退化三角形
  const out = [];
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
    const ar = (vx[b] - vx[a]) * (vy[c] - vy[a]) - (vx[c] - vx[a]) * (vy[b] - vy[a]);
    if (Math.abs(ar) > cell * cell * 1e-4) out.push(a, b, c);
  }
  return { vx, vy, tris: out };
}

/** 主脉弧线：叶身从叶柄顶端出发，沿 y-z 平面慢慢向前（+z）弯下去 */
function midribArch(Lb, a0, amp, span = 1.02) {
  const n = 64;
  const ys = [0], zs = [0], as = [a0];
  const ds = (Lb * span) / n;
  for (let i = 1; i <= n; i++) {
    const t0 = (i - 1) / n, t1 = i / n;
    const ang = a0 + amp * (Math.pow(t0, 1.6) + Math.pow(t1, 1.6)) * 0.5;
    ys.push(ys[i - 1] + Math.cos(ang) * ds);
    zs.push(zs[i - 1] + Math.sin(ang) * ds);
    as.push(a0 + amp * Math.pow(t1, 1.6));
  }
  const at = (arr, s) => {
    const x = clamp(s / ds, 0, n - 1e-6);
    const i = Math.floor(x), f = x - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  };
  return (s) => {
    if (s >= 0) return [at(ys, s), at(zs, s), at(as, s)];
    // 基部裂片（y < 0）沿起始方向反向延伸，并略向后翘
    return [Math.cos(a0) * s, Math.sin(a0) * s - 0.04 * s * s / Lb, a0];
  };
}

function buildBlade(cfg, layout, random, tier, ps) {
  const { Lb, W } = cfg;
  const cellsAcross = (tier === 'high' ? 76 : tier === 'medium' ? 58 : 42) * (0.55 + 0.45 * Math.min(1, W / 37));
  const cell = (W * 1.04) / Math.max(30, Math.round(cellsAcross * Math.min(1.1, ps + 0.1)));
  const g = layout.mature ? clipGrid(layout.sdf, -W * 0.58, W * 0.58, -Lb * 0.25, Lb * 1.1, cell) : clipGrid(layout.sdf, -W * 0.53, W * 0.53, -Lb * 0.21, Lb * 1.01, cell);
  const N = g.vx.length;
  const arch = midribArch(Lb, (10 + random() * 8) * D2R, (30 + random() * 10) * D2R, layout.mature ? 1.12 : 1.02); // 大叶尖伸到 1.07Lb，弧线要够长否则叶尖被压平
  const half = W * 0.5;
  const wavePh = random() * Math.PI * 2;
  const lobeK = cfg.n * 1.0;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), uv = new Float32Array(N * 2);
  const veinM = new Float32Array(N), midM = new Float32Array(N);
  const midW = Math.max(0.35, Lb * 0.014);
  for (let k = 0; k < N; k++) {
    const x = g.vx[k], y = g.vy[k];
    const u = Math.abs(x) / half;
    const v = clamp(y / Lb, 0, 1);
    const vein = layout.veinAt(x, y);
    const mid = Math.exp(-((x / midW) ** 2)) * (y > -0.5 ? 1 : 0) * (1 - 0.65 * v);
    veinM[k] = vein; midM[k] = mid;
    // 横向：靠主脉两半叶微微上折成浅 V，向外叶缘下垂；裂片各自轻微起伏
    const radial = Math.hypot(x, y - Lb * 0.35) / (Lb * 0.65);
    let h = Lb * (0.06 * u - 0.12 * u * u) * (0.6 + 0.4 * sstep(-0.1, 0.4, v));
    h += Lb * 0.028 * Math.sin(Math.atan2(y - Lb * 0.3, x) * lobeK + wavePh) * sstep(0.35, 1, radial);
    // 正面：侧脉微凹，主脉略隆起
    h -= (layout.mature ? 0.2 : 0.09) * vein * (1 - mid);
    h += 0.12 * mid;
    const [ay, az, aa] = arch(y);
    // 主脉切线 (0, cos a, sin a)，正面法线 (0, -sin a, cos a)
    pos[k * 3] = x;
    pos[k * 3 + 1] = ay - Math.sin(aa) * h;
    pos[k * 3 + 2] = az + Math.cos(aa) * h;
    uv[k * 2] = x / W + 0.5; uv[k * 2 + 1] = v;
  }
  const idx = g.tris;
  const front = new THREE.BufferGeometry();
  front.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  front.setIndex(idx);
  front.computeVertexNormals();
  const nrm = front.attributes.normal.array;
  // 厚度：叶片约 0.06 cm，主脉近基部约 0.8 cm（背面隆起），侧脉 0.18 cm
  const midTh = cfg.petR * 1.05;
  const bpos = new Float32Array(N * 3), bnrm = new Float32Array(N * 3), bcol = new Float32Array(N * 3);
  const midC = Math.max(0.3, Lb * 0.012);
  for (let k = 0; k < N; k++) {
    const x = g.vx[k], y = g.vy[k];
    const v = clamp(y / Lb, 0, 1);
    const ribBack = Math.exp(-((x / midC) ** 2)) * (y > -0.3 ? 1 : 0);
    const th = 0.06 + midTh * ribBack * Math.pow(1 - v, 1.2) + 0.16 * veinM[k] * (1 - 0.5 * v) * Math.min(1, Lb / 30);
    for (let c = 0; c < 3; c++) { bpos[k * 3 + c] = pos[k * 3 + c] - nrm[k * 3 + c] * th; bnrm[k * 3 + c] = -nrm[k * 3 + c]; }
    // 颜色（乘在材质色上）：正面深绿，主脉 / 侧脉偏浅黄绿；背面整体浅一档
    const vein = veinM[k], mid = midM[k];
    const mott = 0.03 * Math.sin(x * 1.7 + y * 0.9) * Math.sin(y * 1.3 - x * 0.6);
    const vk = layout.mature ? 1.7 : 1;
    const f = [1 + mott + 0.42 * vk * vein + 0.7 * mid, 1 + mott + 0.32 * vk * vein + 0.55 * mid, 1 + mott + 0.08 * vk * vein + 0.2 * mid];
    col.set(f, k * 3);
    if (layout.mature) bcol.set([1.1 + 0.25 * mid + 0.14 * vein, 1.12 + 0.22 * mid + 0.12 * vein, 1.0 + 0.1 * mid], k * 3); // 背面浅一档但不发白
    else bcol.set([1.3 + 0.25 * mid + 0.12 * vein, 1.3 + 0.22 * mid + 0.1 * vein, 1.18 + 0.1 * mid], k * 3);
  }
  front.setAttribute('color', new THREE.BufferAttribute(col, 3));
  front.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const back = new THREE.BufferGeometry();
  back.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  back.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
  back.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2));
  const bidx = new Array(idx.length);
  for (let t = 0; t < idx.length; t += 3) { bidx[t] = idx[t]; bidx[t + 1] = idx[t + 2]; bidx[t + 2] = idx[t + 1]; }
  back.setIndex(bidx);
  back.computeVertexNormals();
  // 侧壁：只用一次的边是边界（叶缘、裂口、孔）
  const ecount = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e], b = idx[t + ((e + 1) % 3)];
    const key = a < b ? a * N + b : b * N + a;
    const r = ecount.get(key);
    if (r) r.n++; else ecount.set(key, { n: 1, a, b });
  }
  const sp = [], sc = [], si = [];
  for (const { n, a, b } of ecount.values()) {
    if (n !== 1) continue;
    const o = sp.length / 3;
    for (const q of [a, b]) { sp.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]); sc.push(col[q * 3] * 1.1, col[q * 3 + 1] * 1.1, col[q * 3 + 2]); }
    for (const q of [a, b]) { sp.push(bpos[q * 3], bpos[q * 3 + 1], bpos[q * 3 + 2]); sc.push(bcol[q * 3], bcol[q * 3 + 1], bcol[q * 3 + 2]); }
    // 正面三角形里 a→b 是逆时针边，侧面朝外：a, a', b' / a, b', b
    si.push(o, o + 2, o + 3, o, o + 3, o + 1);
  }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp), 3));
  side.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sc), 3));
  side.setIndex(si);
  side.computeVertexNormals();
  return { front, back, side, stats: { boundaryEdges: si.length / 6 } };
}

/** 叶柄：平面曲线（y-z 平面）上的管，上面（朝叶正面 +z）有纵沟，基部带叶鞘翼，顶端叶枕略粗 */
function buildPetiole(curve, R, tier, ps) {
  const nT = Math.max(16, Math.round((tier === 'high' ? 56 : tier === 'medium' ? 40 : 26) * ps));
  const nR = tier === 'high' ? 18 : tier === 'medium' ? 14 : 10;
  const pos = [], col = [], idx = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3();
  const X = V3(1, 0, 0);
  for (let i = 0; i <= nT; i++) {
    const t = i / nT;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    const Nf = new THREE.Vector3().crossVectors(X, T).normalize(); // 朝 +z（叶正面一侧）
    const r = R * (1 - 0.22 * t) * (1 + 0.16 * sstep(0.9, 0.985, t) * (1 - sstep(0.985, 1, t) * 0.4));
    const groove = 0.22 * (1 - 0.6 * t) * (1 - sstep(0.9, 0.97, t));
    const sheath = 0.5 * (1 - sstep(0.08, 0.38, t));
    for (let j = 0; j <= nR; j++) {
      const a = (j / nR) * Math.PI * 2; // a = 0 朝 +z（沟）
      const ca = Math.cos(a), sa = Math.sin(a);
      // 沟：在 a≈0 附近向内凹；叶鞘：沟两侧外翻成翼
      const g = Math.exp(-((Math.atan2(sa, ca) / 0.42) ** 2));
      const wing = Math.exp(-(((Math.abs(Math.atan2(sa, ca)) - 0.62) / 0.28) ** 2));
      const rr = r * (1 - groove * g + sheath * wing);
      P.toArray(pos, pos.length);
      const k = pos.length - 3;
      pos[k] += sa * rr; pos[k + 1] += Nf.y * ca * rr; pos[k + 2] += Nf.z * ca * rr;
      const shade = 0.95 + 0.1 * t - 0.08 * g * groove * 3;
      col.push(shade, shade, shade * 0.98);
    }
  }
  for (let i = 0; i < nT; i++) for (let j = 0; j < nR; j++) {
    const a = i * (nR + 1) + j, b = a + nR + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  // 底端切口盖（浅色）
  const c0 = pos.length / 3;
  curve.getPointAt(0, P);
  pos.push(P.x, P.y, P.z); col.push(1.25, 1.3, 1.05);
  for (let j = 0; j < nR; j++) idx.push(c0, j + 1, j);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildMonstera(type, length, random, color, detail) {
  const cfg = SIZES[type] || SIZES.monstera_l;
  const tier = detail?.tier || 'high';
  const ps = detail?.petalScale ?? 1;
  const layout = leafLayout(cfg, random);
  const blade = buildBlade(cfg, layout, random, tier, ps);
  const group = new THREE.Group();

  const frontMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color), vertexColors: true, roughness: 0.36, metalness: 0,
    clearcoat: 0.45, clearcoatRoughness: 0.28, specularIntensity: 0.75, specularColor: new THREE.Color(0xe8f3dc),
    sheen: 0.1, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xcfe0c0),
  });
  frontMat.name = 'monstera-leaf-front';
  const backMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), vertexColors: true, roughness: 0.78, metalness: 0 });
  backMat.name = 'monstera-leaf-back';
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x34582a, vertexColors: true, roughness: 0.42, metalness: 0 });
  stemMat.name = 'monstera-petiole';

  // 叶柄长度：总高度 ≈ length。先量叶身在叶柄顶端以上的高度
  blade.front.computeBoundingBox();
  const bb = blade.front.boundingBox;
  const bladeUp = bb.max.y;
  const petLen = Math.max(10, length - bladeUp);
  const lean = (random() - 0.5) * 0.06 * petLen;
  // 叶柄：大体直立，上段略向后（-z）让开叶身，再在叶枕处接上前倾的叶身
  const pet = new THREE.CatmullRomCurve3([
    V3(0, -0.5, 0), V3(lean * 0.2, petLen * 0.3, 0.004 * petLen), V3(lean * 0.6, petLen * 0.68, -0.012 * petLen),
    V3(lean * 0.9, petLen * 0.93, -0.03 * petLen), V3(lean, petLen, -0.03 * petLen),
  ], false, 'centripetal');
  const petGeo = buildPetiole(pet, cfg.petR, tier, ps);
  const top = pet.getPointAt(1);
  // 叶身：中心退到叶柄后侧一点（叶柄插在背面的缺口顶点），整体可略偏转
  // 大叶正对叶柄倾倒方向（rot），不再按种子随机偏转；中 / 小叶保留轻微偏转
  const yaw = cfg.mature ? 0 : (random() - 0.5) * 0.3;
  const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(top.x, top.y - 0.2, top.z + cfg.petR * 0.6);
  for (const geo of [blade.front, blade.back, blade.side]) { geo.applyMatrix4(M); geo.computeBoundingSphere(); }
  petGeo.computeBoundingSphere();
  const add = (geo, mat, role) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    m.userData.foliageRole = role; m.name = role;
    group.add(m);
    return m;
  };
  add(petGeo, stemMat, 'petiole');
  add(blade.front, frontMat, 'blade');
  add(blade.back, backMat, 'blade-back');
  add(blade.side, backMat, 'blade-edge');
  const center = V3(0, cfg.Lb * 0.4, 0).applyMatrix4(M);
  return {
    group,
    head: center,
    headR: cfg.W * 0.5,
    stemR: cfg.petR,
    stemMat,
    accent: [frontMat, backMat],
    stats: { splits: layout.slits.length, holes: layout.holes.length, veins: layout.veins.length, bladeLen: cfg.Lb, bladeWidth: cfg.W, petioleLen: petLen, ...blade.stats },
  };
}

const NOTE = '真 3D 龟背叶（龟背竹 Monstera deliciosa）切叶：宽心形叶身，基部深心形缺口接长叶柄；成熟叶从叶缘向主脉羽状深裂，靠主脉有 1–2 排椭圆穿孔；主脉粗、背面隆起，侧脉正面微凹；厚革质，正面深绿半光泽，背面浅一档哑光；叶柄光滑，上面有纵沟，基部带叶鞘。叶身前倾、沿主脉柔和弯曲。按叶龄分大 / 中 / 小三档。品种、价格、瓶插天数 待确认。';
const COLORS = ['#1f4a26', '#2a5a2c', '#3d6e36'];
const COLOR_NAMES = ['深绿', '墨绿', '嫩绿'];
export const MONSTERA = {
  monstera_l: { name: '龟背叶（大）', tag: '精细建模', en: 'Monstera leaf · large · true 3D', cat: 'foliage', defLen: 80, colors: COLORS, colorNames: COLOR_NAMES, note: NOTE + '大叶：叶身约 43 × 41 cm、叶尖渐尖、基部宽且左右略不对称，每侧 6 道从叶柄处放射展开的深裂（个别几乎裂到中脉），裂间有大小不一的长椭圆孔。默认正面朝向茎的倾斜方向。' },
  monstera_m: { name: '龟背叶（中）', tag: '精细建模', en: 'Monstera leaf · medium · true 3D', cat: 'foliage', defLen: 62, colors: COLORS, colorNames: COLOR_NAMES, note: NOTE + '中叶：叶身约 29 × 28 cm，每侧 5 道裂、裂得浅一些、一排孔。' },
  monstera_s: { name: '龟背叶（小）', tag: '精细建模', en: 'Monstera leaf · small · true 3D', cat: 'foliage', defLen: 45, colors: COLORS, colorNames: COLOR_NAMES, note: NOTE + '小叶（幼叶）：叶身约 18 × 16.5 cm，每侧两道浅裂，无孔。' },
};

export function buildMonsteraPlant(type, length, seed, color, detail) {
  const def = MONSTERA[type] || MONSTERA.monstera_l;
  const r = buildMonstera(MONSTERA[type] ? type : 'monstera_l', +length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = r.group;
  if (detail?.castShadowSmall === false) g.traverse((o) => { if (o.isMesh && o.name === 'blade-edge') o.castShadow = false; });
  g.userData = {
    head: r.head, headR: r.headR, stemR: r.stemR, stemMat: r.stemMat, accent: r.accent,
    type, stats: r.stats, detailTier: detail?.tier || 'high', flattened: true, heads: [],
  };
  return g;
}

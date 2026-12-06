// v3.3 瓷瓶：观音瓶 / 梅瓶（LatheGeometry，光滑母线 + 真实壁厚 + 圈足）与三种釉色：青花 / 影青 / 霁蓝
// 全部程序化生成（单位：厘米）。母线用向心 Catmull-Rom 样条按弧长等距采样；内壁 = 外壁沿法线内偏壁厚；
// 口沿是半圆滚边（外壁 → 内壁连续），所以瓶口能看到内壁与壁厚。
// 釉的「积釉 / 釉薄」用顶点色表现：凹处（颈腰、足上）釉厚色深，凸棱与口沿釉薄色浅（霁蓝口沿的「灯草边」即此）。
// 青花纹样画在 canvas 上，按外壁弧长展开（v = 弧长 / 总弧长，u = 方位角），每条纹饰带按该带半径决定重复次数，
// 所以纹样在器身上不被拉扁。纹理按 器型 + 釉 缓存（不随器皿切换释放；最多 2 张）。
// 尺寸 / 质量：器型尺寸是模型尺寸（按传统器型比例设计，非某件实物的实测），商品尺寸、价格均「待确认」；
// 质量按壁体积 × 瓷胎密度 2.4 g/cm³ 估算，只用于重心 / 稳定性计算。
import * as THREE from 'three';

const V2 = (x, y) => new THREE.Vector2(x, y);
const lowSpec = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600);
const SEG = lowSpec ? 96 : 144; // 圆周分段
const NPROF = lowSpec ? 150 : 220; // 外壁母线点数

export const GLAZES = {
  qinghua: { name: '青花', sub: '白地钴蓝' },
  yingqing: { name: '影青', sub: '青白釉' },
  jilan: { name: '霁蓝', sub: '祭蓝单色' },
  // 2026-10-20 作品模板（yoongcu T2）：绿地青花 —— 只给罐（guan）用，不进梅瓶 / 观音瓶的釉色列表
  lvdi: { name: '绿地青花', sub: '绿地钴蓝' },
};
export const GLAZE_KEYS = ['qinghua', 'yingqing', 'jilan']; // 梅瓶 / 观音瓶的三种釉（显式列出，lvdi 不在内）
const PAINTED = new Set(['qinghua', 'lvdi']); // 用青花纹样贴图的釉
export const DEFAULT_GLAZE = 'qinghua';

/* ---------------- 母线 ---------------- */
function spline(ctrl, n) {
  const c = new THREE.CatmullRomCurve3(ctrl.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  return c.getSpacedPoints(n).map(p => V2(p.x, p.y));
}
/** 每点切线 / 外法线（母线向上走时 (dy, −dx) 指向外侧，与 LatheGeometry 的法线约定一致） */
function frames(pts) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const t = V2(b.x - a.x, b.y - a.y).normalize();
    return { t, n: V2(t.y, -t.x) };
  });
}
/** 有符号曲率（dφ/ds）：外凸 > 0，内凹（颈腰）< 0；做一次窗口平滑 */
function curvature(pts, fr) {
  const k = pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return 0;
    const a = Math.atan2(fr[i - 1].t.y, fr[i - 1].t.x), b = Math.atan2(fr[i + 1].t.y, fr[i + 1].t.x);
    let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    return d / Math.max(1e-6, pts[i - 1].distanceTo(pts[i + 1]));
  });
  const out = k.slice(), W = 4;
  for (let i = 0; i < k.length; i++) { let s = 0, c = 0; for (let j = -W; j <= W; j++) { const q = k[i + j]; if (q != null) { s += q; c++; } } out[i] = s / c; }
  return out;
}

/**
 * 由规格生成整只瓶的几何数据。
 * spec: { ctrl:[[r,y]...]（外壁，从圈足顶到口沿）, wall, lipT, foot:{rOut,rIn,h,recess}, floorY }
 */
function makeProfile(spec) {
  const outer = spline(spec.ctrl, NPROF);
  const fr = frames(outer);
  const kap = curvature(outer, fr);
  // 弧长
  const s = [0]; for (let i = 1; i < outer.length; i++) s.push(s[i - 1] + outer[i].distanceTo(outer[i - 1]));
  // 口沿半圆滚边
  const E = outer[outer.length - 1], { t: T, n: N } = fr[fr.length - 1], lt = spec.lipT;
  const C = V2(E.x - N.x * lt / 2, E.y - N.y * lt / 2);
  const lip = []; const LN = 14;
  for (let k = 1; k <= LN; k++) { const th = Math.PI * k / LN, c = Math.cos(th), sn = Math.sin(th); lip.push(V2(C.x + lt / 2 * (c * N.x + sn * T.x), C.y + lt / 2 * (c * N.y + sn * T.y))); }
  const half = LN / 2;
  const lipOut = lip.slice(0, half), lipIn = lip.slice(half - 1); // 在半圆顶点处共用一个点
  // 内壁：沿外法线内偏（口沿处 = lipT，器身 = wall，平滑过渡）
  const Hs = s[s.length - 1];
  const inner = [];
  for (let i = outer.length - 1; i >= 0; i--) {
    const w = spec.wall + (lt - spec.wall) * Math.max(0, 1 - (Hs - s[i]) / 2.5);
    const q = V2(outer[i].x - fr[i].n.x * w, outer[i].y - fr[i].n.y * w);
    if (q.y < spec.floorY + 0.9) break;
    inner.push(q);
  }
  // 内底：圆角 + 微凹的平底
  const L = inner[inner.length - 1], fy = spec.floorY, rr = Math.min(0.8, L.x * 0.4);
  for (let k = 1; k <= 8; k++) {
    const u = k / 8, a = V2(L.x, L.y), b = V2(L.x, fy), c = V2(L.x - rr, fy);
    inner.push(V2((1 - u) ** 2 * a.x + 2 * u * (1 - u) * b.x + u * u * c.x, (1 - u) ** 2 * a.y + 2 * u * (1 - u) * b.y + u * u * c.y));
  }
  const fx0 = L.x - rr;
  for (let k = 1; k <= 6; k++) inner.push(V2(fx0 * (1 - k / 6), fy - 0.06 * Math.sin(Math.PI / 2 * k / 6)));
  // 圈足（无釉露胎）：内底面中心 → 足内墙 → 足底 → 足外墙（接器身外壁起点）
  const f = spec.foot, O0 = outer[0];
  const foot = [V2(0, f.recess), V2(f.rIn - 0.25, f.recess), V2(f.rIn - 0.06, f.recess - 0.06), V2(f.rIn, f.recess - 0.2), V2(f.rIn + 0.05, 0.12), V2(f.rIn + 0.16, 0.01), V2(f.rIn + 0.3, 0),
    V2(f.rOut - 0.3, 0), V2(f.rOut - 0.12, 0.03), V2(f.rOut - 0.03, 0.14), V2(f.rOut, 0.32), V2((f.rOut + O0.x) / 2, (0.32 + O0.y) / 2), V2(O0.x, O0.y)];
  // 内壁半径函数（物理 / 水面）：内壁（含半个口沿）按 y 升序
  const tab = [...lipIn.slice().reverse(), ...inner].filter(p => p.x > 0.05).map(p => [p.y, p.x]).sort((a, b) => a[0] - b[0]);
  const TY = Float64Array.from(tab, t => t[0]), TR = Float64Array.from(tab, t => t[1]), NT = tab.length;
  const innerR = y => { // 二分查表（求解器热路径）
    if (!(y > TY[0])) return TR[0];
    if (y >= TY[NT - 1]) return TR[NT - 1];
    let lo = 0, hi = NT - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TY[m] < y) lo = m; else hi = m; }
    const d = TY[hi] - TY[lo];
    return d < 1e-9 ? TR[hi] : TR[lo] + (TR[hi] - TR[lo]) * (y - TY[lo]) / d;
  };
  const top = Math.max(...lip.map(p => p.y));
  // 最大腹径处以上的最窄内径 = 瓶口 / 瓶颈的「咽喉」，决定能塞进多少枝
  let iMax = 0; outer.forEach((p, i) => { if (p.x > outer[iMax].x) iMax = i; });
  const yBelly = outer[iMax].y;
  let throatR = Infinity, throatY = top; for (let y = yBelly; y <= top - 0.05; y += 0.1) { const r = innerR(y); if (r < throatR) { throatR = r; throatY = y; } }
  // 壁体积（外壁每段 2πr·壁厚·ds）+ 底，估算质量
  let vol = 0; for (let i = 1; i < outer.length; i++) vol += 2 * Math.PI * outer[i].x * spec.wall * outer[i].distanceTo(outer[i - 1]);
  vol += Math.PI * f.rOut ** 2 * Math.max(0.3, spec.floorY - f.recess) + Math.PI * (f.rOut ** 2 - f.rIn ** 2) * f.recess;
  return { outer, fr, kap, s, Hs, lipOut, lipIn, inner, foot, innerR, top, throatR, throatY, maxR: outer[iMax].x, yBelly, mass: Math.round(vol * 2.4), sOf: y => { for (let i = 1; i < outer.length; i++) if (outer[i].y >= y) { const k = (y - outer[i - 1].y) / Math.max(1e-6, outer[i].y - outer[i - 1].y); return s[i - 1] + (s[i] - s[i - 1]) * k; } return Hs; },
    rAtS: q => { for (let i = 1; i < s.length; i++) if (s[i] >= q) return outer[i].x; return E.x; } };
}

/* ---------------- 釉：顶点色（积釉 / 釉薄） ---------------- */
const GLAZE_TONES = {
  // thin：釉薄（凸棱、口沿）；base：常态；thick：积釉（凹处、足上）
  qinghua: { thin: '#fbfbf7', base: '#f4f6f2', thick: '#d9e6e6', inner: '#f3f5f1' },
  yingqing: { thin: '#e0f1ec', base: '#b6dcd3', thick: '#78b8ad', inner: '#c9e6df' },
  jilan: { thin: '#3c56a0', base: '#1d2f74', thick: '#0f1a4c', rim: '#e9ecef', inner: '#f2f4f2' },
  // 绿地由贴图给出，顶点色只做轻微积釉明暗（接近白，避免和贴图相乘后发黑）
  lvdi: { thin: '#fbfcf8', base: '#f2f5ee', thick: '#d3dfcf', inner: '#dfe9d8' },
};
const _c = new THREE.Color(), _a = new THREE.Color(), _b = new THREE.Color();
function toneAt(tone, f) { // f: −1 釉薄 … 0 常态 … 1 积釉
  _a.set(tone.base); if (f >= 0) _b.set(tone.thick); else { _b.set(tone.thin); f = -f; }
  return _c.copy(_a).lerp(_b, Math.min(1, f));
}
/** 外壁每个母线点的釉色（线性空间，供顶点色） */
function outerColors(P, glaze) {
  const tone = GLAZE_TONES[glaze], n = P.outer.length, cols = [];
  for (let i = 0; i < n; i++) {
    const k = P.kap[i], s = P.s[i];
    let f = -k * 2.4 - Math.max(0, k) * 1.2; // 凹 → 积釉；凸 → 釉薄
    f += 0.55 * Math.exp(-(((s - 0.35) / 0.45) ** 2)); // 足上积釉一圈
    f -= 0.8 * Math.max(0, 1 - (P.Hs - s) / 0.6); // 近口沿釉薄
    f = Math.max(-1, Math.min(1, f));
    const c = toneAt(tone, f).clone();
    if (glaze === 'jilan') { // 足上一线白釉边（釉止于此）
      const e = Math.max(0, 1 - s / 0.18); c.lerp(_a.set(tone.rim), e * 0.7);
    }
    cols.push(c);
  }
  return cols;
}
function lipColors(pts, glaze, outerSide) {
  const tone = GLAZE_TONES[glaze];
  return pts.map((p, i) => {
    const u = outerSide ? (i + 1) / pts.length : 1 - i / pts.length; // 0 = 外壁端，1 = 顶点
    if (glaze === 'jilan') return _a.set(outerSide ? tone.thin : tone.inner).lerp(_b.set(tone.rim), outerSide ? Math.min(1, u * 1.6) : 1).clone();
    return toneAt(tone, -0.6 - 0.4 * u).clone();
  });
}
function applyColors(geo, nPts, cols) {
  const count = geo.attributes.position.count, arr = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) { const c = cols[v % nPts]; arr[v * 3] = c.r; arr[v * 3 + 1] = c.g; arr[v * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

/* ---------------- 纹理：可平铺噪声 ---------------- */
function hash2(x, y, seed) { let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function tileNoise(x, y, px, py, seed) { // 周期 px×py 的值噪声
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const g = (a, b) => hash2(((a % px) + px) % px, ((b % py) + py) % py, seed);
  return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
}
function canvasTex(c, srgb, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  if (repeat) { t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
const cache = {};
/** 釉面「橘皮」微起伏法线（极轻；影青 / 霁蓝 / 青花共用） */
function peelNormal() {
  if (cache.peel) return cache.peel;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = tileNoise(x / 8, y / 8, S / 8, S / 8, 3) * 0.7 + tileNoise(x / 3, y / 3, Math.round(S / 3), Math.round(S / 3), 9) * 0.3;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    const nx = -dx * 2, ny = -dy * 2, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * S + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (cache.peel = canvasTex(c, false, [10, 6]));
}
/** 单色釉的浓淡斑驳（霁蓝「橘皮」里的深浅、影青的釉层厚薄不匀） */
function mottleMap() {
  if (cache.mottle) return cache.mottle;
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = tileNoise(x / 32, y / 32, W / 32, H / 32, 1) * 0.55 + tileNoise(x / 9, y / 9, Math.round(W / 9), Math.round(H / 9), 2) * 0.3 + tileNoise(x / 3, y / 3, Math.round(W / 3), Math.round(H / 3), 5) * 0.15;
    const v = 240 + n * 15, i = (y * W + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (cache.mottle = canvasTex(c, true, [4, 3]));
}

/* ---------------- 青花纹样（canvas，按外壁弧长展开） ---------------- */
// 不透明色：叠画时不会因 alpha 叠加出深浅块（钴料浓淡由后处理的噪声来做）
const INK = '#13226a', WASH = '#5674c2', WASH_D = '#2c4a9e', WASH_L = '#a9bce4';
function stroke(g, w, col = INK) { g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
function fillStroke(g, fill, w, col = INK) { g.fillStyle = fill; g.fill(); stroke(g, w, col); }
function leaf(g, x, y, ang, len, wid) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.3, -wid, len * 0.75, -wid * 0.8, len, 0); g.bezierCurveTo(len * 0.7, wid * 0.7, len * 0.3, wid * 0.9, 0, 0);
  fillStroke(g, WASH, 0.05);
  g.beginPath(); g.moveTo(len * 0.08, 0); g.quadraticCurveTo(len * 0.5, -wid * 0.15, len * 0.85, 0); stroke(g, 0.025);
  g.restore();
}
function curl(g, x, y, r, dir = 1, turns = 1.4) {
  g.beginPath();
  for (let k = 0; k <= 40; k++) { const u = k / 40, a = dir * u * turns * 2 * Math.PI, rr = r * (1 - 0.8 * u); const px = x + Math.cos(a) * rr - r, py = y + Math.sin(a) * rr; k ? g.lineTo(px, py) : g.moveTo(px, py); }
  stroke(g, 0.045);
}
/** 正面莲花（花心 + 层层花瓣），中心 (x,y)，半径 R，cm */
function lotus(g, x, y, R) {
  g.save(); g.translate(x, y);
  const petal = (ang, len, wid, fill) => {
    g.save(); g.translate(0, R * 0.32); g.rotate(ang);
    g.beginPath(); g.moveTo(-wid * 0.35, 0); g.bezierCurveTo(-wid, -len * 0.45, -wid * 0.45, -len * 0.85, 0, -len); g.bezierCurveTo(wid * 0.45, -len * 0.85, wid, -len * 0.45, wid * 0.35, 0); g.closePath();
    fillStroke(g, fill, 0.05);
    g.beginPath(); g.moveTo(0, -len * 0.12); g.lineTo(0, -len * 0.72); stroke(g, 0.022, 'rgba(20,36,108,0.7)');
    g.restore();
  };
  // 后层 → 前层
  petal(-1.25, R * 0.85, R * 0.4, WASH_L); petal(1.25, R * 0.85, R * 0.4, WASH_L);
  petal(-0.78, R * 1.05, R * 0.46, WASH); petal(0.78, R * 1.05, R * 0.46, WASH);
  petal(-0.36, R * 1.2, R * 0.48, WASH_D); petal(0.36, R * 1.2, R * 0.48, WASH_D);
  petal(0, R * 1.32, R * 0.5, WASH);
  // 莲蓬
  g.beginPath(); g.ellipse(0, -R * 0.12, R * 0.3, R * 0.16, 0, 0, Math.PI * 2); fillStroke(g, 'rgba(250,251,248,1)', 0.05);
  for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc(k * R * 0.1, -R * 0.12, R * 0.03, 0, Math.PI * 2); g.fillStyle = INK; g.fill(); }
  // 前面两片外翻瓣 + 托
  petal(-2.1, R * 0.7, R * 0.4, WASH); petal(2.1, R * 0.7, R * 0.4, WASH);
  g.beginPath(); g.moveTo(-R * 0.35, R * 0.38); g.quadraticCurveTo(0, R * 0.62, R * 0.35, R * 0.38); stroke(g, 0.05);
  g.restore();
}
/** 缠枝莲：一个周期（宽 w 高 h），波峰下、波谷上各一朵；花外绕卷须，卷须与主干上缀尖叶 */
function lotusScroll(g, w, h) {
  const A = h * 0.31, mid = h * 0.5, Y = x => mid - A * Math.sin(2 * Math.PI * x / w);
  const slope = x => -A * 2 * Math.PI / w * Math.cos(2 * Math.PI * x / w);
  g.beginPath(); for (let k = 0; k <= 80; k++) { const x = -0.02 * w + k / 80 * 1.04 * w; k ? g.lineTo(x, Y(x)) : g.moveTo(x, Y(x)); } stroke(g, 0.13);
  const R = Math.min(h * 0.27, w * 0.19);
  // 主干上的叶（成对，沿主干切线两侧张开）
  for (let k = 0; k < 8; k++) {
    const lx = (k + 0.5) / 8 * w, ly = Y(lx), t = Math.atan2(slope(lx), 1), side = k % 2 ? 1 : -1;
    if (Math.abs(((lx / w) % 0.5) - 0.25) < 0.07) continue; // 峰 / 谷处让给花
    leaf(g, lx, ly, t + side * 0.85 + (side < 0 ? 0 : 0), h * 0.15, h * 0.05);
  }
  for (const [fx, sgn] of [[w / 4, 1], [3 * w / 4, -1]]) {
    const cy = mid + sgn * h * 0.08, r2 = R * 1.38;
    // 卷须：从主干分出，绕花一周大半，末端打卷
    const x0 = fx + 0.21 * w, a0 = sgn > 0 ? 0.15 : -0.15, a1 = sgn > 0 ? 3.0 : -3.0;
    g.beginPath(); g.moveTo(x0, Y(x0));
    g.quadraticCurveTo(fx + r2 * 1.15, cy + sgn * r2 * 0.05, fx + Math.cos(a0) * r2, cy + Math.sin(a0) * r2);
    g.arc(fx, cy, r2, a0, a1, sgn < 0);
    stroke(g, 0.075);
    curl(g, fx + Math.cos(a1) * r2 + R * 0.28, cy + Math.sin(a1) * r2, R * 0.28, sgn, 1.25);
    // 卷须上的叶
    for (const a of [0.55, 1.15, 1.95, 2.55]) {
      const aa = sgn * a, px = fx + Math.cos(aa) * r2, py = cy + Math.sin(aa) * r2;
      leaf(g, px, py, aa + sgn * 0.5, R * 0.62, R * 0.2);
    }
    // 小苞
    const bx = fx + Math.cos(sgn * 2.2) * r2 * 1.02, by = cy + Math.sin(sgn * 2.2) * r2 * 1.02;
    g.beginPath(); g.ellipse(bx, by - R * 0.12, R * 0.13, R * 0.2, 0, 0, Math.PI * 2); fillStroke(g, WASH_D, 0.04);
    lotus(g, fx, cy - R * 0.08, R);
  }
}
/** 卷草（小纹饰带）：一个周期 */
function leafScroll(g, w, h) {
  const A = h * 0.25, mid = h * 0.5, Y = x => mid - A * Math.sin(2 * Math.PI * x / w);
  g.beginPath(); for (let k = 0; k <= 40; k++) { const x = -0.02 * w + k / 40 * 1.04 * w; k ? g.lineTo(x, Y(x)) : g.moveTo(x, Y(x)); } stroke(g, 0.06);
  for (const [fx, s] of [[w / 4, 1], [3 * w / 4, -1]]) {
    curl(g, fx + h * 0.2, mid + s * h * 0.08, h * 0.2, s, 1.3);
    leaf(g, fx - w * 0.08, Y(fx - w * 0.08), s > 0 ? Math.PI * 0.82 : -Math.PI * 0.82, h * 0.3, h * 0.09);
    leaf(g, fx + w * 0.12, Y(fx + w * 0.12), s > 0 ? -0.5 : 0.5, h * 0.26, h * 0.08);
  }
}
/** 莲瓣（仰莲，器下部） */
function lotusPanel(g, w, h) {
  const path = (sc) => {
    const cx = w / 2, bw = w * 0.42 * sc, top = h * (1 - 0.94 * sc);
    g.beginPath(); g.moveTo(cx - bw, h); g.lineTo(cx - bw, h - (h - top) * 0.42);
    g.bezierCurveTo(cx - bw, top + (h - top) * 0.12, cx - bw * 0.3, top + (h - top) * 0.1, cx, top);
    g.bezierCurveTo(cx + bw * 0.3, top + (h - top) * 0.1, cx + bw, top + (h - top) * 0.12, cx + bw, h - (h - top) * 0.42);
    g.lineTo(cx + bw, h);
  };
  path(1); g.fillStyle = WASH_L; g.fill(); stroke(g, 0.07);
  path(0.78); g.fillStyle = 'rgba(250,251,248,0.92)'; g.fill(); stroke(g, 0.045);
  // 瓣心：火珠 + 卷云
  const cx = w / 2, cy = h * 0.55, r = Math.min(w, h) * 0.11;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); fillStroke(g, WASH, 0.04);
  curl(g, cx - r * 0.2, cy + r * 2.0, r * 0.9, 1, 1.1); curl(g, cx + r * 1.9, cy + r * 2.0, r * 0.9, -1, 1.1);
}
/** 如意云头（肩部垂下） */
function ruyi(g, w, h) {
  const shape = (sc, ox, oy) => {
    const X = x => ox + (x - ox) * sc, Yy = y => oy + (y - oy) * sc;
    g.beginPath(); g.moveTo(X(w * 0.14), Yy(0));
    g.bezierCurveTo(X(w * 0.0), Yy(h * 0.3), X(w * 0.04), Yy(h * 0.62), X(w * 0.24), Yy(h * 0.58));
    g.bezierCurveTo(X(w * 0.22), Yy(h * 0.78), X(w * 0.4), Yy(h * 0.8), X(w * 0.5), Yy(h * 0.97));
    g.bezierCurveTo(X(w * 0.6), Yy(h * 0.8), X(w * 0.78), Yy(h * 0.78), X(w * 0.76), Yy(h * 0.58));
    g.bezierCurveTo(X(w * 0.96), Yy(h * 0.62), X(w * 1.0), Yy(h * 0.3), X(w * 0.86), Yy(0));
  };
  shape(1, w / 2, 0); g.fillStyle = WASH; g.fill(); stroke(g, 0.07);
  shape(0.7, w / 2, h * 0.05); g.fillStyle = 'rgba(250,251,248,0.95)'; g.fill(); stroke(g, 0.04);
  // 云头内折枝小花
  const cx = w / 2, cy = h * 0.38, r = Math.min(w, h) * 0.08;
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; g.beginPath(); g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.75, r * 0.5, a, 0, Math.PI * 2); fillStroke(g, WASH, 0.03); }
  g.beginPath(); g.arc(cx, cy, r * 0.45, 0, Math.PI * 2); g.fillStyle = INK; g.fill();
  leaf(g, cx - r * 0.6, cy + r * 1.3, Math.PI * 0.7, r * 2, r * 0.6); leaf(g, cx + r * 0.6, cy + r * 1.3, Math.PI * 0.3, r * 2, r * 0.6);
  // 云头之间的垂珠
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, h * 0.35); stroke(g, 0.04);
  g.beginPath(); g.arc(0, h * 0.42, Math.min(w, h) * 0.05, 0, Math.PI * 2); fillStroke(g, WASH_D, 0.03);
}
/** 蕉叶（颈部，叶尖朝上） */
function banana(g, w, h) {
  const P = () => { g.beginPath(); g.moveTo(w * 0.08, h); g.bezierCurveTo(w * 0.06, h * 0.55, w * 0.36, h * 0.22, w * 0.5, h * 0.02); g.bezierCurveTo(w * 0.64, h * 0.22, w * 0.94, h * 0.55, w * 0.92, h); g.closePath(); };
  P(); g.fillStyle = 'rgba(250,251,248,0.4)'; g.fill();
  g.save(); P(); g.clip(); g.fillStyle = WASH; g.fillRect(0, 0, w / 2, h); g.fillStyle = WASH_L; g.fillRect(w / 2, 0, w / 2, h); g.restore();
  P(); stroke(g, 0.06);
  g.beginPath(); g.moveTo(w * 0.48, h); g.lineTo(w * 0.48, h * 0.08); g.moveTo(w * 0.52, h); g.lineTo(w * 0.52, h * 0.08); stroke(g, 0.035);
  for (let k = 1; k < 9; k++) { const y = h * (0.18 + k * 0.09); const half = (w * 0.42) * Math.min(1, (y / h - 0.02) * 1.5); g.beginPath(); g.moveTo(w * 0.5 - 0.02, y); g.lineTo(w * 0.5 - half * 0.85, y - h * 0.07); g.moveTo(w * 0.5 + 0.02, y); g.lineTo(w * 0.5 + half * 0.85, y - h * 0.07); stroke(g, 0.022, 'rgba(20,36,108,0.75)'); }
}
/** 回纹 */
function fret(g, w, h) {
  const m = h * 0.18, H = h - 2 * m, U = Math.min(w * 0.9, H);
  const ox = (w - U) / 2, oy = m;
  const pts = [[0, 1], [0, 0], [1, 0], [1, 0.78], [0.22, 0.78], [0.22, 0.22], [0.78, 0.22], [0.78, 0.56], [0.44, 0.56], [0.44, 0.42]];
  g.beginPath(); pts.forEach(([x, y], i) => { const px = ox + x * U, py = oy + y * U; i ? g.lineTo(px, py) : g.moveTo(px, py); }); stroke(g, Math.max(0.05, U * 0.07));
  g.beginPath(); g.moveTo(ox + U, oy + U); g.lineTo(ox + w, oy + U); stroke(g, Math.max(0.05, U * 0.07));
}
const MOTIFS = { lotusScroll: [lotusScroll, 16], leafScroll: [leafScroll, 4.2], panel: [lotusPanel, 3.6], ruyi: [ruyi, 7.5], banana: [banana, 2.6], fret: [fret, 1.3] };
/**
 * bands：[{ kind, y0, y1, cellW? }]；lines：[y, ...]（双线）。y 为器高（cm），内部换算成外壁弧长。
 */
function paintQinghua(P, bands, lines, base = [243, 245, 241]) {
  const W = lowSpec ? 1024 : 2048, Hc = lowSpec ? 512 : 1024;
  const c = document.createElement('canvas'); c.width = W; c.height = Hc;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(255,255,255)'; g.fillRect(0, 0, W, Hc);
  const sy = Hc / P.Hs, row = s => Hc * (1 - s / P.Hs);
  for (const b of bands) {
    const s0 = P.sOf(b.y0), s1 = P.sOf(b.y1), h = s1 - s0;
    const rB = P.rAtS((s0 + s1) / 2), circ = 2 * Math.PI * rB;
    const [fn, cw] = MOTIFS[b.kind];
    const n = Math.max(3, Math.round(circ / (b.cellW || cw))), w = circ / n, sx = W / circ;
    g.save(); g.beginPath(); g.rect(0, row(s1), W, h * sy); g.clip();
    for (let k = -1; k <= n; k++) { g.save(); g.translate(k * w * sx, row(s1)); g.scale(sx, sy); fn(g, w, h); g.restore(); }
    g.restore();
  }
  for (const y of lines) {
    const s = P.sOf(y), r = row(s), px = 0.07 * sy;
    g.fillStyle = INK; g.fillRect(0, r - px * 2.6, W, px); g.fillRect(0, r + px * 1.2, W, px * 0.7);
  }
  // 晕散：轻微模糊后，按钴料浓淡做「铁锈斑 / 堆积」—— 低频噪声加深，少量深色斑点
  const c2 = document.createElement('canvas'); c2.width = W; c2.height = Hc;
  const g2 = c2.getContext('2d'); g2.filter = `blur(${lowSpec ? 0.5 : 0.9}px)`; g2.drawImage(c, 0, 0); g2.filter = 'none';
  const img = g2.getImageData(0, 0, W, Hc), d = img.data;
  const cob = [30, 58, 150], deep = [12, 24, 78];
  for (let y = 0; y < Hc; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, cov = Math.min(1, (255 - d[i]) / 215);
    if (cov < 0.02) { d[i] = base[0]; d[i + 1] = base[1]; d[i + 2] = base[2]; continue; }
    const nz = tileNoise(x / 22, y / 22, Math.round(W / 22), Math.round(Hc / 22), 11) * 0.6 + tileNoise(x / 6, y / 6, Math.round(W / 6), Math.round(Hc / 6), 12) * 0.4;
    let k = cov * (0.78 + 0.42 * nz);
    if (cov > 0.5 && hash2(x, y, 7) < 0.0025) k = 1.35;
    const a = Math.min(1, k), e = Math.max(0, Math.min(1, k - 0.85) / 0.5);
    for (let j = 0; j < 3; j++) { const blue = cob[j] + (deep[j] - cob[j]) * e; d[i + j] = base[j] + (blue - base[j]) * a; }
  }
  g2.putImageData(img, 0, 0);
  return canvasTex(c2, true);
}

/* ---------------- 组装 ---------------- */
function material(glaze, tex, inner) {
  const common = { vertexColors: true, ior: 1.5, clearcoat: 1, clearcoatNormalMap: peelNormal(), clearcoatNormalScale: V2(0.05, 0.05) };
  if (PAINTED.has(glaze)) return new THREE.MeshPhysicalMaterial({ ...common, map: inner ? null : tex, roughness: 0.22, clearcoatRoughness: 0.06 });
  if (glaze === 'yingqing') return new THREE.MeshPhysicalMaterial({ ...common, map: mottleMap(), roughness: 0.1, clearcoatRoughness: 0.03, specularIntensity: 1, envMapIntensity: 1.15 });
  return new THREE.MeshPhysicalMaterial({ ...common, map: inner ? null : mottleMap(), roughness: 0.16, clearcoatRoughness: 0.05 });
}
function buildVase(spec, glaze) {
  if (!GLAZES[glaze]) glaze = DEFAULT_GLAZE;
  const P = spec.P || (spec.P = makeProfile(spec)); // 母线只算一次
  const g = new THREE.Group();
  // 外壁（含半个口沿）：uv.v = 外壁弧长 / 总弧长
  const outPts = [...P.outer, ...P.lipOut];
  // 接缝转到背面，避免正对镜头时落在瓶身中线上。
  const og = new THREE.LatheGeometry(outPts, SEG, Math.PI);
  const uv = og.attributes.uv, np = outPts.length;
  for (let v = 0; v < uv.count; v++) { const j = v % np; uv.setY(v, j < P.outer.length ? P.s[j] / P.Hs : 1); }
  applyColors(og, np, [...outerColors(P, glaze), ...lipColors(P.lipOut, glaze, true)]);
  let tex = null;
  if (PAINTED.has(glaze)) {
    const key = `${glaze}-${spec.key}`, base = glaze === 'lvdi' ? [78, 128, 84] : undefined;
    tex = cache[key] || (cache[key] = paintQinghua(P, spec.bands, spec.lines, base));
  }
  const body = new THREE.Mesh(og, material(glaze, tex, false)); body.name = `${spec.key}-outer`;
  // 内壁（另半个口沿 + 内壁 + 内底）
  const inPts = [...P.lipIn, ...P.inner];
  const ig = new THREE.LatheGeometry(inPts, SEG, Math.PI);
  const tone = GLAZE_TONES[glaze];
  applyColors(ig, inPts.length, [...lipColors(P.lipIn, glaze, false), ...P.inner.map(() => _c.set(tone.inner).clone())]);
  const inner = new THREE.Mesh(ig, material(glaze, null, true)); inner.name = `${spec.key}-inner`;
  // 圈足（露胎：青花 / 霁蓝 白胎微泛火石红；影青 胎色偏米黄）
  const fg = new THREE.LatheGeometry(P.foot, SEG, Math.PI);
  const foot = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: glaze === 'yingqing' ? 0xdcc4a2 : 0xe9dccb, roughness: 0.85 }));
  g.add(body, inner, foot);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // 水面（小口瓶里基本看不到，保持与其他器皿一致的接口）
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshPhysicalMaterial({ color: 0x34403a, roughness: 0.05, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2; g.add(water);
  const f = physicsFields(spec);
  const setWater = q => { const y = f.bottomY + 0.1 + q * (f.waterMax - f.bottomY - 0.1); water.position.y = y; const r = P.innerR(y) - 0.05; water.scale.set(r, r, 1); water.visible = q > 0.01; return y; };
  return { group: g, ...f, setWater, glaze, porcelain: true };
}
/** 物理 / 求解用的器皿字段（不建网格；单元测试也用它） */
function physicsFields(spec) {
  const P = spec.P || (spec.P = makeProfile(spec));
  const H = P.top, bottomY = spec.floorY, mouthR = P.innerR(H - 0.15);
  return {
    height: +H.toFixed(2), visualH: Math.round(H), openR: +(mouthR - 0.3).toFixed(2), innerR: P.innerR, bottomY, insertLen: +(H - bottomY).toFixed(1),
    kenzan: null, size: Math.round(H + 2 * P.maxR), name: spec.name, mass: P.mass, baseR: spec.foot.rOut, waterMax: spec.waterMax,
    throatR: +P.throatR.toFixed(2), throatY: +P.throatY.toFixed(2), mouthR: +mouthR.toFixed(2), maxR: +P.maxR.toFixed(2), bellyY: +P.yBelly.toFixed(2),
  };
}

/* ---------------- 器型 ---------------- */
// 梅瓶：小口、短颈、丰肩，肩以下渐收至近足处微撇，圈足
const MEIPING = {
  key: 'meiping', name: '梅瓶', wall: 0.45, lipT: 0.55, floorY: 1.25, waterMax: 21,
  foot: { rOut: 5.7, rIn: 4.75, recess: 0.45 },
  ctrl: [[5.75, 0.8], [5.72, 1.6], [5.85, 3.0], [6.25, 5.5], [6.9, 8.5], [7.7, 11.5], [8.5, 14.5], [9.15, 17.5], [9.55, 20.0], [9.65, 21.6], [9.45, 23.0], [8.85, 24.4], [7.75, 25.7], [6.2, 26.8], [4.6, 27.6], [3.45, 28.08], [2.85, 28.38], [2.54, 28.75], [2.41, 29.15], [2.36, 29.5], [2.4, 29.85], [2.52, 30.2], [2.68, 30.5], [2.82, 30.78], [2.88, 31.0]],
  bands: [{ kind: 'panel', y0: 1.7, y1: 6.9 }, { kind: 'lotusScroll', y0: 7.7, y1: 20.9 }, { kind: 'ruyi', y0: 21.75, y1: 27.0 }, { kind: 'fret', y0: 29.1, y1: 30.15 }],
  lines: [1.45, 7.25, 21.25, 21.6, 27.35, 30.4],
};
// 观音瓶：撇口、细长颈、丰肩圆腹，腹下渐收至圈足
const GUANYIN = {
  key: 'guanyin', name: '观音瓶', wall: 0.42, lipT: 0.5, floorY: 1.35, waterMax: 20,
  foot: { rOut: 5.4, rIn: 4.5, recess: 0.5 },
  ctrl: [[5.45, 0.9], [5.4, 1.8], [5.55, 3.5], [5.95, 6.0], [6.5, 9.0], [7.15, 12.0], [7.75, 15.0], [8.1, 17.3], [8.2, 18.6], [8.05, 19.9], [7.5, 21.2], [6.5, 22.4], [5.25, 23.4], [4.1, 24.3], [3.45, 25.3], [3.15, 26.6], [3.05, 28.0], [3.1, 29.5], [3.35, 31.0], [3.85, 32.5], [4.5, 33.7], [5.2, 34.7], [5.75, 35.4], [6.05, 35.85]],
  bands: [{ kind: 'panel', y0: 1.8, y1: 7.4 }, { kind: 'lotusScroll', y0: 8.3, y1: 20.1 }, { kind: 'leafScroll', y0: 20.9, y1: 23.3 }, { kind: 'banana', y0: 24.4, y1: 31.9 }, { kind: 'fret', y0: 32.7, y1: 34.0 }],
  lines: [1.5, 7.8, 20.45, 23.75, 32.35, 34.45, 35.3],
};
// 罐（2026-10-20 作品模板 yoongcu T1 / T2）：直口短颈、丰肩圆腹、腹下收至圈足；口径较大，能插多枝
// 模型尺寸（高约 24 cm、口内径约 4.9 cm）按常见青花罐比例设计，非实物实测
const GUAN = {
  key: 'guan', name: '罐', wall: 0.5, lipT: 0.6, floorY: 1.3, waterMax: 18,
  foot: { rOut: 6.6, rIn: 5.6, recess: 0.5 },
  ctrl: [[6.65, 0.8], [6.8, 2.0], [7.6, 4.5], [8.9, 7.5], [10.1, 10.5], [10.9, 13.5], [11.2, 15.5], [11.0, 17.3],
    [10.2, 19.0], [8.6, 20.6], [6.8, 21.7], [5.75, 22.3], [5.45, 22.8], [5.4, 23.4], [5.5, 23.9], [5.6, 24.2]],
  bands: [{ kind: 'panel', y0: 1.9, y1: 6.8 }, { kind: 'lotusScroll', y0: 7.6, y1: 17.4 }, { kind: 'ruyi', y0: 18.0, y1: 21.4 },
    { kind: 'fret', y0: 22.6, y1: 23.7 }],
  lines: [1.5, 7.2, 17.7, 21.7, 23.9],
};
const SPECS = { meiping: () => MEIPING, guanyin: () => GUANYIN, guan: () => GUAN };
export const buildGuan = glaze => buildVase(GUAN, glaze === 'lvdi' || glaze === 'qinghua' ? glaze : 'qinghua');
export const buildMeiping = glaze => buildVase(MEIPING, glaze);
export const buildGuanyin = glaze => buildVase(GUANYIN, glaze);
/** 测试 / 截图用：母线数据（不建网格） */
export const vaseProfile = key => { const s = (SPECS[key] || SPECS.meiping)(); return s.P || (s.P = makeProfile(s)); };
export const vaseVessel = key => physicsFields((SPECS[key] || SPECS.meiping)());

/* ---------------- 注册到器皿表 ----------------
 * vessels.js 保持原样（ikebana-codex/insert-point/app-ref 里有它的逐字节副本，物理模块测试会核对），
 * 所以新器皿在这里追加进 VESSELS；凡是用到 glazeOf / 本模块的地方（solver、panel、works）都会先完成注册。 */
import { VESSELS } from './vessels.js';
import { buildFrostedCone } from './vessel-frosted.js';
Object.assign(VESSELS, {
  // 商品尺寸 / 价格无来源 →「待确认」（模型高：梅瓶约 31 cm、观音瓶约 36 cm，按传统器型比例设计）
  meiping: { name: '梅瓶', sub: '尺寸待确认', build: buildMeiping, glazes: GLAZE_KEYS, price: '待确认', dims: '待确认' },
  guanyin: { name: '观音瓶', sub: '尺寸待确认', build: buildGuanyin, glazes: GLAZE_KEYS, price: '待确认', dims: '待确认' },
  // 2026-10-20 作品模板用：罐（青花 / 绿地青花）、磨砂玻璃锥形瓶
  guan: { name: '罐', sub: '尺寸待确认', build: buildGuan, glazes: ['qinghua', 'lvdi'], price: '待确认', dims: '待确认' },
  frosted_cone: { name: '磨砂玻璃锥形瓶', sub: '28 cm', build: buildFrostedCone },
});
/** 器皿的釉色 key（无釉色选项的器皿返回 null；非法值回退到默认釉） */
export function glazeOf(vkey, glaze) { const g = VESSELS[vkey]?.glazes; return g ? (g.includes(glaze) ? glaze : DEFAULT_GLAZE) : null; }
export { VESSELS };

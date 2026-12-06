// v3.0-A 花材物理手感：自重下垂 / 弯度变形、两点支撑、花枝互推与托住、整体重心
// 全部为轻量几何计算：只在编辑时运行，不做逐帧刚体模拟。
import * as THREE from 'three';

const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export const BEND_MIN = -45, BEND_MAX = 90;
export const DROOP_MAX = 40; // 最重的花头（w=1）在接近水平时的下垂角（°）

/**
 * 每种花材的物理参数
 * w：花头重量系数（自重下垂，越大越垂）；rho：茎线密度 g/cm；head：花头（含叶）质量 g
 */
export const PHYS = {
  rose: { w: 0.42, rho: 0.35, head: 14 },
  camellia: { w: 0.72, rho: 0.5, head: 24 },
  orchid: { w: 0.85, rho: 0.25, head: 28 },
  hydrangea: { w: 1.0, rho: 0.6, head: 75 },
  chrysanthemum: { w: 0.32, rho: 0.3, head: 10 },
  gypsophila: { w: 0.14, rho: 0.15, head: 6 },
  azalea: { w: 0.16, rho: 0.6, head: 16 },
  eucalyptus: { w: 0.3, rho: 0.45, head: 18 },
  aspidistra: { w: 0.22, rho: 0.3, head: 14 },
  orchidleaf: { w: 0.08, rho: 0.25, head: 8 },
  reed: { w: 0.3, rho: 0.25, head: 6 },
  rattan: { w: 0.1, rho: 0.8, head: 0 },
  bamboo: { w: 0.14, rho: 0.9, head: 10 },
  branch: { w: 0.03, rho: 1.2, head: 8 },
  plumtwig: { w: 0.08, rho: 1.1, head: 14, est: true }, // 估计值，非实测。木质长枝，小花沿枝，比干枝略重
  lotus: { w: 0.55, rho: 0.45, head: 14 },
  driedreed: { w: 0.22, rho: 0.15, head: 5 },
  bunnytail: { w: 0.1, rho: 0.1, head: 3 },
  // v3.1 新花材：模拟手感参数（与上面同口径的估计值，不是实测数据）
  lily: { w: 0.62, rho: 0.45, head: 32 },
  mrose: { w: 0.42, rho: 0.35, head: 14 },
  carnation: { w: 0.34, rho: 0.3, head: 11 },
  ruiyundian_white: { w: 0.5, rho: 0.35, head: 20 },
  ruiyundian_pink: { w: 0.5, rho: 0.35, head: 20 },
  spider_chrysanthemum: { w: 0.38, rho: 0.32, head: 14, est: true }, // 估计值，非实测（单头管瓣菊，轻于瑞云殿实心球）
  amaranthus_green: { w: 0.7, rho: 0.45, head: 60, est: true }, // 估计值，非实测（垂穗苋，穗重）
  gentian: { w: 0.35, rho: 0.4, head: 18, est: true }, // 估计值，非实测（龙胆，多朵筒花）
  lotus_bud: { w: 0.45, rho: 0.5, head: 22, est: true }, // 估计值，非实测（花苞约 8 cm、花梗粗约 0.85 cm）
  scabiosa_pod: { w: 0.12, rho: 0.12, head: 5, est: true }, // 估计值：果球约 2.5 cm × 2~4 个
  weeping_sprig: { w: 0.3, rho: 0.08, head: 6, est: true }, // 估计值：细叶垂枝
  white_spray: { w: 0.15, rho: 0.15, head: 7, est: true }, // 估计值：白色多头小花
  monstera_l: { w: 0.5, rho: 0.9, head: 60, est: true }, // 估计值，非实测（叶身约 40 × 39 cm 厚革质，叶柄粗约 1.4 cm）
  monstera_m: { w: 0.4, rho: 0.65, head: 32, est: true }, // 估计值，非实测
  monstera_s: { w: 0.28, rho: 0.4, head: 12, est: true }, // 估计值，非实测
  daisy: { w: 0.14, rho: 0.2, head: 5 },
  sprayrose: { w: 0.36, rho: 0.32, head: 14 },
  bird: { w: 0.22, rho: 0.7, head: 30 },
  calla: { w: 0.4, rho: 0.55, head: 18 },
  // P0-4 新增 3D 花材：估计值，非实测（按花头数 / 茎粗与现有 lily、rose 同口径推算）
  rose_cut: { w: 0.42, rho: 0.35, head: 14, est: true }, // 单头，与斗南玫瑰同口径
  manissa: { w: 0.55, rho: 0.6, head: 60, est: true }, // 估计值，非实测（按花头数 / 茎粗与现有 lily、rose 同口径推算）
  tabledance: { w: 0.55, rho: 0.6, head: 60, est: true }, // 估计值，非实测（按花头数 / 茎粗与现有 lily、rose 同口径推算）
  siberia: { w: 0.55, rho: 0.6, head: 64, est: true }, // 估计值，非实测（按花头数 / 茎粗与现有 lily、rose 同口径推算）
  siberia_double: { w: 0.6, rho: 0.6, head: 70, est: true }, // 估计值，非实测（按花头数 / 茎粗与现有 lily、rose 同口径推算）
  needlesprig: { w: 0.18, rho: 0.22, head: 8, est: true }, // 估计值，非实测。细茎衬材，质量沿枝分布，比尤加利轻
};
/** 没有物理参数、求解器仍用通用默认值（rho 0.4 / head 10）的花材：扫描花。不编造参数，HUD 对它们同样标「估计」。 */
export const PHYS_PENDING = new Set(['twlily', 'cindicum', 'plum', 'pine', 'snowwillow', 'wheat', 'lotuspod_scan', 'pompon', 'statice_scan', 'foxtail', 'peony', 'treepeony', 'dahlia']);
/** HUD「估计」：参数是估计值（est）或缺失 */
export const physEstimated = type => !PHYS[type] || !!PHYS[type].est;

/** 自重下垂角（°）：花头越重越垂；越接近水平，重力的横向分量越大 */
export function droopDeg(type, tilt) {
  const w = PHYS[type]?.w ?? 0.3;
  return w * DROOP_MAX * (0.3 + 0.7 * Math.sin(clamp(tilt, 0, 90) * D2R));
}

/** θ(y)：弯度（均匀曲率，圆弧）+ 自重下垂（集中在上部 / 花颈）。y ≤ 0（入口以下）不弯。弧度。 */
export function thetaAt(y, L, thB, thD) {
  if (!(y > 0)) return 0;
  const u = Math.min(1, y / Math.max(L, 1e-6));
  return thB * u + thD * u * u * u;
}

/**
 * 茎的中轴（植株局部坐标：入口为原点，茎沿 +Y，弯曲平面为 YZ，向 +Z 弯 = 顺着倾斜方向往下垂）
 * 预先积分 N 段，查表线性插值。
 */
export class Spine {
  constructor(L, thB, thD, ymax, N = 160) {
    this.L = Math.max(L, 1); this.N = N;
    this.h = Math.max(ymax, this.L, 1) / N;
    const th = this.th = new Float64Array(N + 1), cy = this.cy = new Float64Array(N + 1), cz = this.cz = new Float64Array(N + 1);
    const co = this.co = new Float64Array(N + 1), si = this.si = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) { th[i] = thetaAt(i * this.h, this.L, thB, thD); co[i] = Math.cos(th[i]); si[i] = Math.sin(th[i]); }
    for (let i = 1; i <= N; i++) {
      // 中点角积分（精确到二阶）
      const tm = thetaAt((i - 0.5) * this.h, this.L, thB, thD);
      cy[i] = cy[i - 1] + this.h * Math.cos(tm);
      cz[i] = cz[i - 1] + this.h * Math.sin(tm);
    }
    this.out = { c: 1, s: 0, cy: 0, cz: 0, t: 0 };
  }
  sample(y) {
    const o = this.out;
    if (y <= 0) { o.c = 1; o.s = 0; o.cy = y; o.cz = 0; o.t = 0; return o; }
    const f = y / this.h, N = this.N;
    if (f >= N) {
      const d = y - N * this.h;
      o.t = this.th[N]; o.c = this.co[N]; o.s = this.si[N];
      o.cy = this.cy[N] + d * o.c; o.cz = this.cz[N] + d * o.s; return o;
    }
    const i = f | 0, k = f - i;
    o.t = this.th[i] + (this.th[i + 1] - this.th[i]) * k;
    o.c = Math.cos(o.t); o.s = Math.sin(o.t);
    o.cy = this.cy[i] + (this.cy[i + 1] - this.cy[i]) * k;
    o.cz = this.cz[i] + (this.cz[i + 1] - this.cz[i]) * k;
    return o;
  }
  /** 局部点 → 弯曲后的局部点 */
  point(v, target = new THREE.Vector3()) {
    const o = this.sample(v.y);
    return target.set(v.x, o.cy - v.z * o.s, o.cz + v.z * o.c);
  }
}

const IDENT = new THREE.Matrix4();
/** 记录植株的原始顶点 / 实例矩阵（只做一次）。实例化网格的对象矩阵烘焙进实例矩阵。 */
export function prepareDeform(g) {
  const meshes = [], inst = [];
  let ymax = 0;
  const m4 = new THREE.Matrix4();
  g.traverse(m => {
    if (!m.isMesh || !m.geometry?.attributes?.position) return;
    m.updateMatrix();
    if (m.isInstancedMesh) {
      if (!m.matrix.equals(IDENT)) {
        for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); m4.premultiply(m.matrix); m.setMatrixAt(i, m4); }
        m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.updateMatrix();
      }
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const a = m.instanceMatrix.array;
      for (let i = 0; i < m.count; i++) ymax = Math.max(ymax, a[i * 16 + 13] + m.geometry.boundingBox.max.y);
      inst.push({ m, a0: a.slice(0, m.count * 16) });
    } else {
      if (!m.matrix.equals(IDENT)) { m.geometry.applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.updateMatrix(); }
      const p = m.geometry.attributes.position.array;
      for (let i = 1; i < p.length; i += 3) if (p[i] > ymax) ymax = p[i];
      meshes.push({ m, p0: p.slice(), n0: m.geometry.attributes.normal ? m.geometry.attributes.normal.array.slice() : null });
    }
  });
  return { meshes, inst, ymax };
}

/**
 * 按中轴变形整枝，同时求：在倾斜 tilt（rad）下的最高点（花尖离入口高度，含花头）与局部包围盒
 */
export function applyDeform(def, spine, tilt) {
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  let tip = -Infinity;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const { m, p0, n0 } of def.meshes) {
    const pa = m.geometry.attributes.position.array, na = n0 ? m.geometry.attributes.normal.array : null;
    for (let k = 0; k < p0.length; k += 3) {
      const x = p0[k], y = p0[k + 1], z = p0[k + 2];
      const o = spine.sample(y);
      const ny = o.cy - z * o.s, nz = o.cz + z * o.c;
      pa[k] = x; pa[k + 1] = ny; pa[k + 2] = nz;
      if (na) { const b = n0[k + 1], d = n0[k + 2]; na[k] = n0[k]; na[k + 1] = b * o.c - d * o.s; na[k + 2] = b * o.s + d * o.c; }
      const wy = ny * ct - nz * st; if (wy > tip) tip = wy;
      if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x;
      if (ny < mn[1]) mn[1] = ny; if (ny > mx[1]) mx[1] = ny;
      if (nz < mn[2]) mn[2] = nz; if (nz > mx[2]) mx[2] = nz;
    }
    m.geometry.attributes.position.needsUpdate = true;
    if (na) m.geometry.attributes.normal.needsUpdate = true;
    m.geometry.computeBoundingSphere(); m.geometry.boundingBox = null;
  }
  const v = new THREE.Vector3(), M = new THREE.Matrix4();
  for (const { m, a0 } of def.inst) {
    const a = m.instanceMatrix.array, bb = m.geometry.boundingBox;
    for (let i = 0; i < m.count; i++) {
      const b = i * 16;
      const o = spine.sample(a0[b + 13]);
      for (let j = 0; j < 3; j++) {
        const y = a0[b + j * 4 + 1], z = a0[b + j * 4 + 2];
        a[b + j * 4] = a0[b + j * 4]; a[b + j * 4 + 1] = y * o.c - z * o.s; a[b + j * 4 + 2] = y * o.s + z * o.c;
      }
      const tz = a0[b + 14];
      a[b + 12] = a0[b + 12]; a[b + 13] = o.cy - tz * o.s; a[b + 14] = o.cz + tz * o.c;
      M.fromArray(a, b);
      for (let c = 0; c < 8; c++) {
        v.set(c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z).applyMatrix4(M);
        const wy = v.y * ct - v.z * st; if (wy > tip) tip = wy;
        if (v.x < mn[0]) mn[0] = v.x; if (v.x > mx[0]) mx[0] = v.x;
        if (v.y < mn[1]) mn[1] = v.y; if (v.y > mx[1]) mx[1] = v.y;
        if (v.z < mn[2]) mn[2] = v.z; if (v.z > mx[2]) mx[2] = v.z;
      }
    }
    m.instanceMatrix.needsUpdate = true;
    m.boundingSphere = null; m.boundingBox = null; m.computeBoundingSphere();
  }
  if (!isFinite(tip)) tip = 0;
  return { tip, box: new THREE.Box3(new THREE.Vector3(...mn), new THREE.Vector3(...mx)) };
}

/** 只变形位置（拾取代理等） */
export function deformPositions(geo, p0, spine) {
  const pa = geo.attributes.position.array;
  for (let k = 0; k < p0.length; k += 3) {
    const o = spine.sample(p0[k + 1]), z = p0[k + 2];
    pa[k] = p0[k]; pa[k + 1] = o.cy - z * o.s; pa[k + 2] = o.cz + z * o.c;
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeBoundingSphere(); geo.boundingBox = null;
}

/** 瓶内（入水段）碰撞检查的采样点数：v3.0-C′ 随插入深度自适应（约每 1.5 cm 一个点，10–48） */
export function insertSamples(lin) { return Math.min(48, Math.max(10, Math.ceil((+lin || 0) / 1.5))); }

/** 茎中轴采样点（局部，用于碰撞、重心、弯度手柄），u = 0..1（升序），积分步间线性插值 */
export function spinePts(L, thB, thD, us) {
  const steps = 64, h = L / steps, pts = [];
  let y = 0, z = 0, ui = 0;
  for (let i = 0; i <= steps && ui < us.length; i++) {
    let ny = y, nz = z;
    if (i > 0) { const tm = thetaAt((i - 0.5) * h, L, thB, thD); ny = y + h * Math.cos(tm); nz = z + h * Math.sin(tm); }
    const u0 = (i - 1) / steps, u1 = i / steps;
    while (ui < us.length && us[ui] <= u1 + 1e-12) {
      const k = i === 0 ? 0 : clamp((us[ui] - u0) / (u1 - u0), 0, 1);
      pts.push([0, y + (ny - y) * k, z + (nz - z) * k]); ui++;
    }
    y = ny; z = nz;
  }
  while (pts.length < us.length) pts.push([0, y, z]);
  return pts;
}

/** 局部（植株坐标）→ 世界：先绕 X 倾斜 tilt，再绕 Y 朝向 rot（与 root.rotation YXZ 一致） */
export function toWorld(p, P, tilt, rot, out = [0, 0, 0]) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(rot), sr = Math.sin(rot);
  const x = p[0], y = p[1] * ct - p[2] * st, z = p[1] * st + p[2] * ct;
  out[0] = P[0] + x * cr + z * sr; out[1] = P[1] + y; out[2] = P[2] - x * sr + z * cr;
  return out;
}

/** 两线段最近距离（不分配对象）：返回 {d, s, t, p:[], q:[]} */
const _r = { d: 0, s: 0, t: 0, p: [0, 0, 0], q: [0, 0, 0] };
export function segSeg(p1, q1, p2, q2) {
  const d1x = q1[0] - p1[0], d1y = q1[1] - p1[1], d1z = q1[2] - p1[2];
  const d2x = q2[0] - p2[0], d2y = q2[1] - p2[1], d2z = q2[2] - p2[2];
  const rx = p1[0] - p2[0], ry = p1[1] - p2[1], rz = p1[2] - p2[2];
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
  const c = d1x * rx + d1y * ry + d1z * rz, b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-c / a, 0, 1) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - c) / a, 0, 1) : 0; }
  _r.p[0] = p1[0] + d1x * s; _r.p[1] = p1[1] + d1y * s; _r.p[2] = p1[2] + d1z * s;
  _r.q[0] = p2[0] + d2x * t; _r.q[1] = p2[1] + d2y * t; _r.q[2] = p2[2] + d2z * t;
  _r.d = Math.hypot(_r.p[0] - _r.q[0], _r.p[1] - _r.q[1], _r.p[2] - _r.q[2]);
  _r.s = s; _r.t = t;
  return _r;
}

/** 器皿 + 水 + 花枝的整体重心（水平投影）相对支撑面的余量 */
export function stabilityOf(items, support) {
  // items: [{m, x, y, z}]；support: {r, m, y, label}
  let M = support.m, sx = 0, sy = support.m * support.y, sz = 0;
  for (const it of items) { M += it.m; sx += it.m * it.x; sy += it.m * it.y; sz += it.m * it.z; }
  // v3.0-C′：零 / 非法质量或支撑半径时返回 valid:false（不再产生 NaN / Infinity）
  if (!(M > 0) || !isFinite(M) || !(support.r > 0)) return { com: [0, support.y || 0, 0], off: 0, margin: 0, mass: Math.max(0, M || 0), r: support.r, tips: false, valid: false };
  const cx = sx / M, cy = sy / M, cz = sz / M;
  const off = Math.hypot(cx, cz);
  const margin = 1 - off / support.r;
  return { com: [cx, cy, cz], off, margin, mass: M, r: support.r, tips: off > support.r, valid: true };
}

/* ---------------- v3.0-D：垂枝（倾斜超过 85°） ----------------
 * 茎出瓶口的倾斜仍限 85°（瓶口/瓶壁约束、互推、两点支撑都按原规则）；
 * 「倾斜」超过 85° 只对柔软的垂枝花材开放：多出来的部分变成额外弯度，让弦（入口→枝梢）达到目标角度。 */
export const TILT_MAX = 85, CASCADE_TILT_MAX = 150;
export const CASCADE_TYPES = new Set(['eucalyptus', 'orchid', 'orchidleaf', 'rattan']);
export const canCascade = type => CASCADE_TYPES.has(type);
export const maxTiltFor = type => (canCascade(type) ? CASCADE_TILT_MAX : TILT_MAX);
/** 弦相对出口方向的偏角（°，顺着倾斜方向向下为正）：入口 → 枝梢 */
export function chordOffset(L, thB, thD) {
  const p = spinePts(Math.max(L, 1), thB, thD, [1])[0];
  return Math.atan2(p[2], p[1]) / D2R;
}
/**
 * 垂枝额外弯度（°，≥ 0）：出口倾斜 base°、自身弯度 bendDeg、下垂 thD（弧度）时，让弦倾斜达到 target°。
 * 单调二分；上限 180°（再弯就打卷）。目标不超过 base + 现有偏角时返回 0。
 */
export function cascadeBend(L, base, target, bendDeg, thD) {
  const f = x => base + chordOffset(L, (bendDeg + x) * D2R, thD);
  if (!(target > f(0))) return 0;
  let lo = 0, hi = 180;
  if (f(hi) <= target) return hi;
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (f(m) < target) lo = m; else hi = m; }
  return Math.round((lo + hi) / 2 * 10) / 10;
}

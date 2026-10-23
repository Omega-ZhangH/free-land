// 插入点与插入深度：自由瓶、剑山、竹筒开窗、藤圈。
// 纯函数，不依赖 three。方向约定与 templates.js 的 dirOf、solver.js 的 toWorld（YXZ）一致。
//
// 茎的世界方向（入口 → 花尖），tilt / rot 为角度：
//   (sin(tilt) sin(rot), cos(tilt), sin(tilt) cos(rot))
// tilt = 0 竖直向上，rot = 0 朝 +Z，rot = 90 朝 +X。
// 茎基 = 入口 − 方向 × depth。露出长度 visible = length − depth。
//
// 旧作品里 length 是露出瓶口的长度，x/z 是求解前的意图入口。
// 迁移见 deriveLegacyInsertion / migrateStem：先按 computePose + constrain 重建茎基，
// 再把 length 改成「旧露出长度 + depth」，这样 visible 与旧画面一致。

const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** 与 physics.js 的 PHYS 相同，供单枝重心估计。宿主仍用 physics.js 做整瓶稳定性。 */
const PHYS = {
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
  plumtwig: { w: 0.08, rho: 1.1, head: 14 },
  lotus: { w: 0.55, rho: 0.45, head: 14 },
  driedreed: { w: 0.22, rho: 0.15, head: 5 },
  bunnytail: { w: 0.1, rho: 0.1, head: 3 },
};

export const MECHANICS = ['free', 'kenzan', 'window', 'ring'];
/** 自由瓶 / 开窗 / 藤圈：浅于器内深度的这个比例就站不稳。剑山则与针长比较。 */
export const SHALLOW_FRACTION = 0.25;
export const KENZAN_MAX_TILT = 85;
export const FREE_MAX_TILT = 85;

const ALIAS = {
  free: 'free', vase: 'free', '自由': 'free',
  kenzan: 'kenzan', pin: 'kenzan', '剑山': 'kenzan',
  window: 'window', 'bamboo-window': 'window', '开窗': 'window', '竹筒开窗': 'window',
  ring: 'ring', rattan: 'ring', 'rattan-ring': 'ring', '藤圈': 'ring',
};

function num(v, fallback) {
  const n = +v;
  return Number.isFinite(n) ? n : fallback;
}

export function dirOf(tiltDeg, rotDeg) {
  const t = num(tiltDeg, 0) * D2R;
  const r = num(rotDeg, 0) * D2R;
  return [Math.sin(t) * Math.sin(r), Math.cos(t), Math.sin(t) * Math.cos(r)];
}

export function normRot(deg) {
  return ((Math.round(num(deg, 0)) % 360) + 360) % 360;
}

function stemRadiusOf(stem) {
  const r = stem?.stemR ?? stem?.radius ?? stem?.sr;
  return Number.isFinite(+r) && +r > 0 ? +r : 0.3;
}

function headScaleOf(stem) {
  const h = stem?.headScale ?? stem?.head?.scale;
  return Number.isFinite(+h) && +h > 0 ? +h : 1;
}

function stemLengthOf(stem) {
  return Math.max(1, num(stem?.length, 20));
}

function innerFn(vessel) {
  if (typeof vessel.innerR === 'function') return vessel.innerR;
  const R = num(vessel.openR, 4);
  return () => R;
}

function interiorDepth(vessel) {
  return Math.max(0.8, num(vessel.height, 10) - num(vessel.bottomY, 0));
}

/** 瓶口平面上茎心还能落进去的半径：不超出 openR，也不超出该高度的内壁。 */
export function mouthLimit(vessel, stemR = 0.3) {
  const open = num(vessel.openR, 4);
  const atMouth = innerFn(vessel)(num(vessel.height, 0));
  const cavity = atMouth - stemR - 0.05;
  return Math.max(0.15, Math.min(open, cavity));
}

export function clampToMouth(x, z, vessel, stemR = 0.3) {
  const m = mouthLimit(vessel, stemR);
  const d = Math.hypot(num(x, 0), num(z, 0));
  if (d <= m || d < 1e-9) return { x: num(x, 0), z: num(z, 0) };
  return { x: x * m / d, z: z * m / d };
}

/**
 * 六角网格吸附。pitch 的行距用 pitch * 0.866，与 solver.js 剑山同一写法
 * （不要换成更精确的 √3/2，否则旧针位对不上）。
 */
export function snapHex(x, z, pitch, limitR = Infinity) {
  const p = pitch > 0 ? pitch : 0.5;
  const pz = p * 0.866;
  const place = (px, pz0) => {
    const zi = Math.round(pz0 / pz);
    const xi = Math.round((px - (zi % 2 ? p / 2 : 0)) / p);
    return {
      x: +(xi * p + (zi % 2 ? p / 2 : 0)).toFixed(3),
      z: +(zi * pz).toFixed(3),
      xi,
      zi,
    };
  };
  let s = place(num(x, 0), num(z, 0));
  if (Number.isFinite(limitR) && Math.hypot(s.x, s.z) > limitR) {
    const d = Math.hypot(num(x, 0), num(z, 0)) || 1;
    const k = limitR / d;
    s = place(num(x, 0) * k, num(z, 0) * k);
    const d2 = Math.hypot(s.x, s.z);
    if (d2 > limitR + 1e-6) {
      s = { ...s, x: +(s.x * limitR / d2).toFixed(3), z: +(s.z * limitR / d2).toFixed(3) };
    }
  }
  return s;
}

export function snapKenzan(x, z, vessel) {
  const pitch = vessel?.kenzan?.pitch || 0.5;
  const limit = num(vessel?.openR, vessel?.kenzan?.r || 4);
  return snapHex(x, z, pitch, limit);
}

function ringSpec(vessel, mech) {
  const src = vessel?.ring || vessel?.rings || {};
  return {
    pitch: num(mech.pitch ?? src.pitch, 1.8),
    innerR: num(mech.innerR ?? src.innerR, 0.58),
    thickness: num(mech.thickness ?? src.thickness, 0.85),
  };
}

export function snapRing(x, z, vessel, mechanic = {}) {
  const mech = normalizeMechanic(mechanic, vessel);
  const spec = ringSpec(vessel, mech);
  const sr = 0.3;
  const limit = Math.max(0.2, mouthLimit(vessel, sr) - spec.innerR);
  return snapHex(x, z, spec.pitch, limit);
}

function wrapPi(d) {
  let a = d;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clampAngle(angle, center, half) {
  const d = wrapPi(angle - center);
  if (Math.abs(d) <= half) return center + d;
  return center + Math.sign(d || 1) * half;
}

function windowSpec(vessel, mech) {
  const H = num(vessel.height, 20);
  const y0 = num(mech.y0 ?? vessel.window?.y0, H * 0.38);
  const y1 = num(mech.y1 ?? vessel.window?.y1, H * 0.74);
  const ySample = (y0 + y1) / 2;
  const radius = num(mech.radius ?? vessel.window?.radius, innerFn(vessel)(ySample));
  return {
    azimuth: num(mech.azimuth ?? vessel.window?.azimuth, 0),
    halfArc: num(mech.halfArc ?? vessel.window?.halfArc, 0.65),
    y0, y1, radius,
  };
}

/** 把瓶口平面上的点投到窗洞弧上。返回入口（茎心，已让进内壁）。 */
export function snapWindow(insertPoint, vessel, mechanic = {}, stemR = 0.3) {
  const mech = normalizeMechanic(mechanic, vessel);
  const spec = windowSpec(vessel, mech);
  const rawAz = Math.atan2(num(insertPoint?.x, 0), num(insertPoint?.z, 1));
  const az = clampAngle(rawAz, spec.azimuth, spec.halfArc);
  const jamb = Math.abs(wrapPi(rawAz - az)) > 1e-3;
  let y;
  if (Number.isFinite(+insertPoint?.y)) y = +insertPoint.y;
  else y = spec.y0 + stemR + 0.15;
  const yLo = spec.y0 + stemR * 0.4;
  const yHi = spec.y1 - stemR * 0.4;
  const yClamped = clamp(y, Math.min(yLo, yHi), Math.max(yLo, yHi));
  const sill = yClamped <= spec.y0 + stemR + 0.28;
  const lintel = yClamped >= spec.y1 - stemR - 0.28;
  const wallR = innerFn(vessel)(yClamped);
  const centerR = Math.max(0.3, Math.min(spec.radius, wallR) - stemR - 0.12);
  return {
    azimuth: az,
    rot: ((az / D2R) % 360 + 360) % 360,
    jamb, sill, lintel,
    entry: { x: Math.sin(az) * centerR, y: yClamped, z: Math.cos(az) * centerR },
    spec,
  };
}

export function normalizeMechanic(mechanic, vessel = {}) {
  let type = null;
  let extra = {};
  if (mechanic && typeof mechanic === 'object') {
    type = mechanic.type || mechanic.kind || mechanic.name;
    extra = mechanic;
  } else if (typeof mechanic === 'string' && mechanic) {
    type = mechanic;
  }
  if (!type) {
    if (vessel.kenzan) type = 'kenzan';
    else if (vessel.window) type = 'window';
    else if (vessel.ring || vessel.rings) type = 'ring';
    else type = 'free';
  }
  const key = ALIAS[type] || ALIAS[String(type).toLowerCase()] || 'free';
  return { ...extra, type: key };
}

function sampleCount(lin) {
  return Math.min(48, Math.max(10, Math.ceil((+lin || 0) / 1.5)));
}

/** 入水段是否留在内壁里。entry 为茎心入口，dir 指向花尖（单位向量）。 */
export function segmentFits(entry, dir, depth, vessel, stemR = 0.3) {
  if (!(depth > 0)) return true;
  const n = sampleCount(depth);
  const inner = innerFn(vessel);
  const bottom = num(vessel.bottomY, 0);
  for (let k = 1; k <= n; k++) {
    const t = depth * k / n;
    const x = entry.x - dir[0] * t;
    const y = entry.y - dir[1] * t;
    const z = entry.z - dir[2] * t;
    if (y < bottom - 0.02) return false;
    const allow = inner(y) - stemR - 0.05;
    if (Math.hypot(x, z) > allow) return false;
  }
  return true;
}

function maxDepthThatFits(entry, dir, depth, vessel, stemR) {
  if (segmentFits(entry, dir, depth, vessel, stemR)) return depth;
  let lo = 0;
  let hi = Math.max(0, depth);
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (segmentFits(entry, dir, mid, vessel, stemR)) lo = mid;
    else hi = mid;
  }
  return lo;
}

function geomMaxTilt(entry, rot, depth, vessel, stemR, hard = FREE_MAX_TILT) {
  if (!(depth > 0.05)) return hard;
  if (!segmentFits(entry, dirOf(0, rot), depth, vessel, stemR)) return 0;
  let lo = 0;
  let hi = hard;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (segmentFits(entry, dirOf(mid, rot), depth, vessel, stemR)) lo = mid;
    else hi = mid;
  }
  return lo;
}

function outwardAlign(x, z, rotDeg) {
  const r = Math.hypot(x, z);
  if (r < 1e-6) return 0;
  const rot = num(rotDeg, 0) * D2R;
  return (x * Math.sin(rot) + z * Math.cos(rot)) / r;
}

function minInteriorGap(entry, dir, depth, vessel, stemR) {
  if (!(depth > 0.4)) return Infinity;
  const n = 16;
  const inner = innerFn(vessel);
  let gap = Infinity;
  for (let k = 1; k <= n; k++) {
    const t = depth * k / n;
    if (t < Math.min(1.2, depth * 0.18)) continue;
    const y = entry.y - dir[1] * t;
    if (y < num(vessel.bottomY, 0)) return -1;
    const radial = Math.hypot(entry.x - dir[0] * t, entry.z - dir[2] * t);
    const allow = inner(y) - stemR - 0.05;
    gap = Math.min(gap, allow - radial);
  }
  return gap;
}

function firstWallTilt(entry, rot, depth, vessel, stemR, geom) {
  const step = 1;
  const upper = Math.min(FREE_MAX_TILT, Math.ceil(geom));
  for (let t = 0; t <= upper; t += step) {
    if (minInteriorGap(entry, dirOf(t, rot), depth, vessel, stemR) < 0.3) return t;
  }
  return null;
}

/**
 * 自由瓶允许的最大倾斜。
 * 靠瓶口并向外倾时，茎可以靠在沿口 / 对壁上，直到几何上抵住。
 * 宽口正中没有第二支点，只能微倾；窄瓶正中很快抵到瓶壁，倾斜可以到抵壁为止。
 */
export function freeMaxTilt(entry, rot, depth, vessel, stemR) {
  if (!(depth > 0.4)) return 0;
  const geom = geomMaxTilt(entry, rot, depth, vessel, stemR, FREE_MAX_TILT);
  if (geom <= 0.8) return geom;
  const limit = mouthLimit(vessel, stemR);
  const r = Math.hypot(entry.x, entry.z);
  const edge = limit > 0 ? Math.min(1, r / limit) : 0;
  const align = outwardAlign(entry.x, entry.z, rot);
  const interior = interiorDepth(vessel);
  const aspect = limit / interior;
  const depthRatio = clamp(depth / interior, 0, 1);
  const centerCap = clamp(12 * Math.sqrt(Math.max(depthRatio, 0.05)) / (0.45 + aspect), 1.5, 14);
  const catchAt = firstWallTilt(entry, rot, depth, vessel, stemR, geom);
  const caught = catchAt != null && catchAt <= 18;
  const brace = clamp((edge - 0.5) / 0.45, 0, 1) * clamp(align, 0, 1);
  if (caught && edge < 0.75) return geom;
  const mixed = centerCap + (geom - centerCap) * brace;
  return clamp(Math.min(geom, mixed), 0, FREE_MAX_TILT);
}

function ringMaxTilt(entry, rot, depth, vessel, stemR, spec) {
  const clearance = Math.max(0.05, spec.innerR - stemR);
  const play = Math.atan(clearance / Math.max(0.2, spec.thickness)) / D2R;
  const geom = geomMaxTilt(entry, rot, depth, vessel, stemR, FREE_MAX_TILT);
  return clamp(Math.min(play, geom), 0, 55);
}

function frameOf(entry, tilt, rot, depth, visible) {
  const d = dirOf(tilt, rot);
  const direction = { x: d[0], y: d[1], z: d[2] };
  const base = {
    x: entry.x - d[0] * depth,
    y: entry.y - d[1] * depth,
    z: entry.z - d[2] * depth,
  };
  const tip = {
    x: entry.x + d[0] * visible,
    y: entry.y + d[1] * visible,
    z: entry.z + d[2] * visible,
  };
  return { direction, base, tip };
}

function wallContact(entry, direction, depth, vessel, stemR) {
  const dir = [direction.x, direction.y, direction.z];
  const inner = innerFn(vessel);
  const n = sampleCount(depth);
  let best = null;
  for (let k = 1; k <= n; k++) {
    const t = depth * k / n;
    if (t < 0.8) continue;
    const x = entry.x - dir[0] * t;
    const y = entry.y - dir[1] * t;
    const z = entry.z - dir[2] * t;
    const radial = Math.hypot(x, z);
    const allow = inner(y) - stemR - 0.05;
    const gap = allow - radial;
    if (gap < 0.45 && (!best || gap < best.gap)) {
      const normal = radial > 1e-6
        ? { x: x / radial, y: 0, z: z / radial }
        : { x: 0, y: 0, z: 1 };
      best = { gap, point: { x, y, z }, normal };
    }
  }
  return best;
}

function shallowLimitOf(vessel, mechanic) {
  if (mechanic.type === 'kenzan') return Math.max(0.4, num(vessel.insertLen, 1.2));
  // v3.3 小口瓶：茎穿过瓶颈最窄处再往下 1.5 cm 就被瓶口 + 瓶颈夹住，不必插到器内深度的 1/4
  if (isNarrow(vessel)) return Math.min(interiorDepth(vessel) * SHALLOW_FRACTION, num(vessel.height, 0) - vessel.throatY + 1.5);
  return interiorDepth(vessel) * SHALLOW_FRACTION;
}

function centerOfMass(stem, base, tip, vessel, mechanic) {
  const ph = PHYS[stem.type] || { rho: 0.4, head: 10, w: 0.3 };
  const length = stemLengthOf(stem);
  const headScale = headScaleOf(stem);
  const stemM = ph.rho * length;
  const headM = ph.head * headScale;
  const mid = { x: (base.x + tip.x) / 2, y: (base.y + tip.y) / 2, z: (base.z + tip.z) / 2 };
  const anchor = mechanic.type === 'kenzan'
    ? { m: num(vessel.kenzan?.mass, 380) }
    : { m: num(vessel.mass, 0) };
  const M = anchor.m + stemM + headM;
  const x = M > 0 ? (stemM * mid.x + headM * tip.x) / M : 0;
  const z = M > 0 ? (stemM * mid.z + headM * tip.z) / M : 0;
  const y = M > 0 ? (stemM * mid.y + headM * tip.y) / M : tip.y;
  const supportR = mechanic.type === 'kenzan'
    ? num(vessel.kenzan?.r, vessel.baseR ?? vessel.openR ?? 4)
    : num(vessel.baseR, vessel.openR ?? 4);
  return {
    x, y, z,
    r: Math.hypot(x, z),
    mass: M,
    supportR,
    headR: Math.hypot(tip.x, tip.z),
    headScale,
  };
}

function judgeStability(ctx) {
  const { depth, shallowLimit, tilt, maxTilt, mechanic, contacts, com } = ctx;
  const headScale = com.headScale;
  const shallow = depth + 1e-9 < shallowLimit;
  let score = 100;
  if (shallow) {
    const t = shallowLimit > 0 ? clamp(depth / shallowLimit, 0, 1) : 0;
    score = 8 + 36 * t;
  } else {
    const extra = clamp((depth / shallowLimit - 1) / 1.2, 0, 1);
    score = 74 + 26 * extra;
  }
  const tiltFrac = maxTilt < 0.8 ? (tilt > 1 ? 1 : 0) : clamp(tilt / maxTilt, 0, 1);
  score *= 1 - 0.08 * tiltFrac;
  if (headScale > 1) {
    const lever = clamp(com.headR / Math.max(com.supportR, 0.5), 0, 3);
    const pen = clamp((headScale - 1) * 0.22 * lever, 0, 0.7);
    score *= 1 - pen;
  }
  const comOut = com.r > com.supportR + 1e-6;
  if (comOut) {
    const over = (com.r - com.supportR) / Math.max(com.supportR, 0.5);
    const cap = 30 - clamp(over, 0, 2) * 8 - clamp(headScale - 1, 0, 3) * 4;
    score = Math.min(score, Math.max(4, cap));
  }
  score = clamp(Math.round(score), 0, 100);

  let reason;
  if (shallow) reason = '插得太浅，容易倒';
  else if (comOut) reason = '重心偏出瓶口';
  else if (mechanic === 'kenzan') reason = '剑山固定';
  else if (contacts.some(c => c.kind === 'wall')) reason = '靠瓶壁支撑';
  else if (contacts.some(c => c.kind === 'rim')) reason = '靠瓶口支撑';
  else if (mechanic === 'window' || contacts.some(c => c.kind === 'window')) reason = '靠窗沿支撑';
  else if (mechanic === 'ring' || contacts.some(c => c.kind === 'ring')) reason = '藤圈限位';
  else if (contacts.some(c => c.kind === 'bottom')) reason = '立在瓶底';
  else reason = '插得够深';

  return { score, reason, shallow, comOut };
}

function supportOf(mechanic, contacts) {
  if (mechanic === 'kenzan') return 'pin';
  const has = (k) => contacts.some(c => c.kind === k);
  if (has('wall') && has('rim')) return 'rim-wall';
  if (has('wall')) return 'wall';
  if (has('rim')) return 'rim';
  if (mechanic === 'window' || has('window')) return 'window';
  if (mechanic === 'ring' || has('ring')) return 'ring';
  if (has('bottom')) return 'bottom';
  return 'none';
}

function finish(partial) {
  const {
    stem, vessel, mechanic, entry, tilt, maxTilt, requestedTilt, rot,
    depth, contacts, pivot, insertPoint, legacy,
  } = partial;
  const length = stemLengthOf(stem);
  const visible = Math.max(0, length - depth);
  const { direction, base, tip } = frameOf(entry, tilt, rot, depth, visible);
  const mouth = mouthCrossing(entry, direction, vessel);
  const com = centerOfMass(stem, base, tip, vessel, mechanic);
  const shallowLimit = shallowLimitOf(vessel, mechanic);
  const stability = judgeStability({
    depth, shallowLimit, tilt, maxTilt, mechanic: mechanic.type, contacts, com,
  });
  const support = supportOf(mechanic.type, contacts);
  return {
    id: stem.id ?? null,
    mechanic: mechanic.type,
    insertPoint: { x: insertPoint.x, z: insertPoint.z },
    depth,
    visible,
    length,
    base,
    pivot,
    mouth,
    entry: { x: entry.x, y: entry.y, z: entry.z },
    tip,
    direction,
    tilt,
    maxTilt,
    requestedTilt,
    rot,
    contacts,
    support,
    stability: { score: stability.score, reason: stability.reason },
    shallow: stability.shallow,
    comOut: stability.comOut,
    com: { x: com.x, y: com.y, z: com.z, r: com.r, mass: com.mass },
    supportRadius: com.supportR,
    legacy: !!legacy,
  };
}

function mouthCrossing(entry, direction, vessel) {
  if (Math.abs(direction.y) < 1e-4) return null;
  const t = (num(vessel.height, entry.y) - entry.y) / direction.y;
  if (t < -0.05) return null;
  const x = entry.x + direction.x * t;
  const z = entry.z + direction.z * t;
  const y = num(vessel.height, entry.y);
  if (Math.hypot(x, z) > num(vessel.openR, 4) + 0.4) return null;
  return { x, y, z };
}

/* ---------------- v3.3 小口瓶（观音瓶 / 梅瓶：vessel.throatR / throatY） ----------------
 * 自由瓶的求解先要求「竖直能插进去」，再按深度给倾斜上限 —— 对撇口细颈的观音瓶，靠口沿的点竖直往下
 * 马上就碰到收窄的颈，结果被判「插得太浅」。小口瓶改为：
 * 1) 入口可以是瓶口圆内任一点（clampToMouth）；
 * 2) 每个倾斜 t 下，茎沿方向往下插到碰壁 / 碰底为止：d(t) = maxDepthThatFits；
 * 3) d(t) 至少要穿过瓶颈最窄处再往下 1.5 cm（hold）才算被瓶口 + 瓶颈夹住；
 * 4) 想要的倾斜可行就用它，否则取最近的可行倾斜（撇口沿上的点可能必须外倾才穿得过颈 → 倾斜被抬高）。
 * 茎靠在口沿（rim）+ 末端抵住瓶壁（wall）或立在瓶底（bottom）。 */
const isNarrow = vessel => Number.isFinite(+vessel?.throatR) && Number.isFinite(+vessel?.throatY);
function resolveNarrow(stem, vessel, mech, pointIn, depthIn) {
  const sr = stemRadiusOf(stem);
  const requestedTilt = clamp(num(stem.tilt, 0), 0, FREE_MAX_TILT);
  const rot = normRot(stem.rot);
  const point = clampToMouth(pointIn.x, pointIn.z, vessel, sr);
  const entry = { x: point.x, y: num(vessel.height, 0), z: point.z };
  const want = clamp(depthIn, 0, stemLengthOf(stem));
  const hold = Math.min(want, entry.y - vessel.throatY + 1.5);
  const depthAt = t => maxDepthThatFits(entry, dirOf(t, rot), want, vessel, sr);
  const ok = t => segmentFits(entry, dirOf(t, rot), hold, vessel, sr);
  let maxTilt = 0, minTilt = null;
  for (let t = 0; t <= FREE_MAX_TILT; t += 1) if (ok(t)) { if (minTilt == null) minTilt = t; maxTilt = t; }
  let tilt;
  if (minTilt == null) tilt = 0; // 哪个角度都穿不过瓶颈：按竖直、能插多深算多深（会判浅插）
  else if (ok(requestedTilt)) tilt = requestedTilt;
  else {
    // 最近的可行整数角，再在它和想要的角之间二分到 0.1°
    let best = null;
    for (let t = 0; t <= FREE_MAX_TILT; t += 1) if (ok(t) && (best == null || Math.abs(t - requestedTilt) < Math.abs(best - requestedTilt))) best = t;
    let lo = best, hi = requestedTilt;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    tilt = lo;
  }
  if (minTilt != null) maxTilt = Math.max(maxTilt, tilt);
  const depth = depthAt(tilt);
  const direction = dirOf(tilt, rot);
  const contacts = [];
  const limit = mouthLimit(vessel, sr);
  const align = outwardAlign(entry.x, entry.z, rot);
  if (tilt > 2 && (Math.hypot(entry.x, entry.z) >= limit - 0.6 ? align > 0.2 : true)) {
    // 倾斜的茎总是压在瓶口沿上（靠近哪侧口沿取决于入口位置；入口在中心附近时压在倾斜一侧的口沿）
    const radial = Math.hypot(entry.x, entry.z);
    const nx = radial > 0.05 ? entry.x / radial : direction[0], nz = radial > 0.05 ? entry.z / radial : direction[2], nl = Math.hypot(nx, nz) || 1;
    contacts.push({ kind: 'rim', point: { x: entry.x, y: entry.y, z: entry.z }, normal: { x: nx / nl, y: 0, z: nz / nl } });
  }
  const wall = wallContact(entry, { x: direction[0], y: direction[1], z: direction[2] }, depth, vessel, sr);
  if (wall) contacts.push({ kind: 'wall', point: wall.point, normal: wall.normal });
  const baseY = entry.y - direction[1] * depth;
  if (Math.abs(baseY - num(vessel.bottomY, 0)) < 0.45 && depth > 0.5) {
    contacts.push({ kind: 'bottom', point: { x: entry.x - direction[0] * depth, y: num(vessel.bottomY, 0), z: entry.z - direction[2] * depth }, normal: { x: 0, y: 1, z: 0 } });
  }
  const pivot = contacts.find(c => c.kind === 'rim')?.point || contacts.find(c => c.kind === 'wall')?.point || entry;
  return finish({ stem, vessel, mechanic: mech, entry, tilt, maxTilt, requestedTilt, rot, depth, contacts, pivot, insertPoint: point, legacy: stem.legacy });
}

function resolveFree(stem, vessel, mech, pointIn, depthIn) {
  if (isNarrow(vessel)) return resolveNarrow(stem, vessel, mech, pointIn, depthIn);
  const sr = stemRadiusOf(stem);
  const requestedTilt = clamp(num(stem.tilt, 0), 0, FREE_MAX_TILT);
  const rot = normRot(stem.rot);
  const point = clampToMouth(pointIn.x, pointIn.z, vessel, sr);
  const entry = { x: point.x, y: num(vessel.height, 0), z: point.z };
  let depth = clamp(depthIn, 0, stemLengthOf(stem));
  const upright = dirOf(0, rot);
  if (!segmentFits(entry, upright, depth, vessel, sr)) {
    depth = maxDepthThatFits(entry, upright, depth, vessel, sr);
  }
  let maxTilt = freeMaxTilt(entry, rot, depth, vessel, sr);
  let tilt = Math.min(requestedTilt, maxTilt);
  const legacyOk = !!stem.legacy && segmentFits(entry, dirOf(requestedTilt, rot), depth, vessel, sr);
  if (legacyOk) {
    tilt = requestedTilt;
    maxTilt = Math.max(maxTilt, requestedTilt);
  }
  if (!segmentFits(entry, dirOf(tilt, rot), depth, vessel, sr)) {
    depth = maxDepthThatFits(entry, dirOf(tilt, rot), depth, vessel, sr);
    if (!stem.legacy) {
      maxTilt = freeMaxTilt(entry, rot, depth, vessel, sr);
      tilt = Math.min(tilt, maxTilt);
    }
  }
  const direction = dirOf(tilt, rot);
  const contacts = [];
  const limit = mouthLimit(vessel, sr);
  const align = outwardAlign(entry.x, entry.z, rot);
  if (Math.hypot(entry.x, entry.z) >= limit - 0.35 && align > 0.35 && tilt > 2) {
    const radial = Math.hypot(entry.x, entry.z) || 1;
    contacts.push({
      kind: 'rim',
      point: { x: entry.x, y: entry.y, z: entry.z },
      normal: { x: entry.x / radial, y: 0, z: entry.z / radial },
    });
  }
  const wall = wallContact(entry, { x: direction[0], y: direction[1], z: direction[2] }, depth, vessel, sr);
  if (wall) contacts.push({ kind: 'wall', point: wall.point, normal: wall.normal });
  const baseY = entry.y - direction[1] * depth;
  if (Math.abs(baseY - num(vessel.bottomY, 0)) < 0.45 && depth > 0.5) {
    contacts.push({
      kind: 'bottom',
      point: { x: entry.x - direction[0] * depth, y: num(vessel.bottomY, 0), z: entry.z - direction[2] * depth },
      normal: { x: 0, y: 1, z: 0 },
    });
  }
  const pivot = contacts.find(c => c.kind === 'rim')?.point
    || contacts.find(c => c.kind === 'wall')?.point
    || entry;
  return finish({
    stem, vessel, mechanic: mech, entry, tilt, maxTilt, requestedTilt, rot, depth,
    contacts, pivot, insertPoint: point, legacy: stem.legacy,
  });
}

function resolveKenzan(stem, vessel, mech, pointIn, depthIn) {
  const pinLen = Math.max(0.4, num(vessel.insertLen, 1.2));
  const requestedTilt = clamp(num(stem.tilt, 0), 0, KENZAN_MAX_TILT);
  const rot = normRot(stem.rot);
  const pin = snapKenzan(pointIn.x, pointIn.z, vessel);
  let depth = clamp(depthIn, 0, stemLengthOf(stem));
  if (depth >= pinLen) depth = pinLen;
  const maxTilt = KENZAN_MAX_TILT;
  const tilt = Math.min(requestedTilt, maxTilt);
  const d = dirOf(tilt, rot);
  let entry;
  let base;
  if (stem.legacy) {
    // 旧求解把瓶口交点吸附在针上，茎基沿 -dir 落在针下。
    entry = { x: pin.x, y: num(vessel.height, 0), z: pin.z };
    base = { x: entry.x - d[0] * depth, y: entry.y - d[1] * depth, z: entry.z - d[2] * depth };
  } else {
    // 新模型：茎基钉在针上，倾斜后瓶口交点离开针位。
    base = { x: pin.x, y: num(vessel.height, 0) - d[1] * depth, z: pin.z };
    entry = { x: base.x + d[0] * depth, y: num(vessel.height, 0), z: base.z + d[2] * depth };
  }
  const contacts = [{
    kind: 'pin',
    point: { x: pin.x, y: base.y, z: pin.z },
    normal: { x: 0, y: 1, z: 0 },
    cell: { x: pin.x, z: pin.z },
  }];
  return finish({
    stem, vessel, mechanic: mech, entry, tilt, maxTilt, requestedTilt, rot, depth,
    contacts, pivot: { x: pin.x, y: base.y, z: pin.z },
    insertPoint: { x: pin.x, z: pin.z }, legacy: stem.legacy,
  });
}

function resolveWindow(stem, vessel, mech, pointIn, depthIn) {
  const sr = stemRadiusOf(stem);
  const snap = snapWindow(pointIn, vessel, mech, sr);
  const rot = snap.rot;
  const requestedTilt = clamp(num(stem.tilt, 55), 0, FREE_MAX_TILT);
  const entry = snap.entry;
  let depth = clamp(depthIn, 0, stemLengthOf(stem));
  const geom = geomMaxTilt(entry, rot, Math.max(depth, 0.5), vessel, sr, 80);
  // 窗洞要求茎向外穿出。几何不允许时退回瓶内能容纳的角度。
  const minOut = geom >= 26 ? 26 : 0;
  const maxTilt = clamp(Math.min(78, geom), 0, 80);
  let tilt = clamp(requestedTilt, minOut, Math.max(minOut, maxTilt));
  if (!segmentFits(entry, dirOf(tilt, rot), depth, vessel, sr)) {
    depth = maxDepthThatFits(entry, dirOf(tilt, rot), depth, vessel, sr);
  }
  const d = dirOf(tilt, rot);
  const contacts = [{
    kind: 'window',
    point: { x: entry.x, y: entry.y, z: entry.z },
    normal: { x: Math.sin(snap.azimuth), y: 0, z: Math.cos(snap.azimuth) },
    edge: snap.jamb ? 'jamb' : snap.lintel ? 'lintel' : snap.sill ? 'sill' : 'opening',
  }];
  const wall = wallContact(entry, { x: d[0], y: d[1], z: d[2] }, depth, vessel, sr);
  if (wall) contacts.push({ kind: 'wall', point: wall.point, normal: wall.normal });
  return finish({
    stem, vessel, mechanic: mech, entry, tilt, maxTilt, requestedTilt, rot, depth,
    contacts, pivot: { ...entry }, insertPoint: { x: entry.x, z: entry.z }, legacy: stem.legacy,
  });
}

function resolveRing(stem, vessel, mech, pointIn, depthIn) {
  const sr = stemRadiusOf(stem);
  const spec = ringSpec(vessel, mech);
  const cell = snapRing(pointIn.x, pointIn.z, vessel, mech);
  const requestedTilt = clamp(num(stem.tilt, 0), 0, FREE_MAX_TILT);
  const rot = normRot(stem.rot);
  const entry = { x: cell.x, y: num(vessel.height, 0), z: cell.z };
  let depth = clamp(depthIn, 0, stemLengthOf(stem));
  if (!segmentFits(entry, dirOf(0, rot), depth, vessel, sr)) {
    depth = maxDepthThatFits(entry, dirOf(0, rot), depth, vessel, sr);
  }
  let maxTilt = ringMaxTilt(entry, rot, depth, vessel, sr, spec);
  let tilt = Math.min(requestedTilt, maxTilt);
  if (!segmentFits(entry, dirOf(tilt, rot), depth, vessel, sr)) {
    depth = maxDepthThatFits(entry, dirOf(tilt, rot), depth, vessel, sr);
    maxTilt = ringMaxTilt(entry, rot, depth, vessel, sr, spec);
    tilt = Math.min(tilt, maxTilt);
  }
  const d = dirOf(tilt, rot);
  const lean = tilt > 2 ? spec.innerR : 0;
  const contacts = [{
    kind: 'ring',
    point: {
      x: cell.x + Math.sin(rot * D2R) * lean,
      y: entry.y,
      z: cell.z + Math.cos(rot * D2R) * lean,
    },
    normal: { x: Math.sin(rot * D2R), y: 0, z: Math.cos(rot * D2R) },
    cell: { x: cell.x, z: cell.z, innerR: spec.innerR },
  }];
  const wall = wallContact(entry, { x: d[0], y: d[1], z: d[2] }, depth, vessel, sr);
  if (wall) contacts.push({ kind: 'wall', point: wall.point, normal: wall.normal });
  const baseY = entry.y - d[1] * depth;
  if (Math.abs(baseY - num(vessel.bottomY, 0)) < 0.45 && depth > 0.5) {
    contacts.push({
      kind: 'bottom',
      point: { x: entry.x - d[0] * depth, y: num(vessel.bottomY, 0), z: entry.z - d[2] * depth },
      normal: { x: 0, y: 1, z: 0 },
    });
  }
  return finish({
    stem, vessel, mechanic: mech, entry, tilt, maxTilt, requestedTilt, rot, depth,
    contacts, pivot: { ...entry }, insertPoint: { x: cell.x, z: cell.z }, legacy: stem.legacy,
  });
}

function defaultDepth(vessel, mechanic, stem) {
  if (mechanic.type === 'kenzan') return Math.max(0.4, num(vessel.insertLen, 1.2));
  const interior = interiorDepth(vessel);
  const guess = mechanic.type === 'window' ? interior * 0.45 : interior * 0.55;
  return clamp(guess, 0, stemLengthOf(stem));
}

/**
 * 求一枝的入口、茎基、支点、接触、允许倾斜和稳定性。
 * insertPoint / depth 可放在参数里，也可写在 stem 上；参数优先。
 */
export function resolveStem({ stem, vessel, mechanic, insertPoint, depth } = {}) {
  if (!stem || typeof stem !== 'object') throw new TypeError('resolveStem: 需要 stem');
  if (!vessel || typeof vessel !== 'object') throw new TypeError('resolveStem: 需要 vessel');
  const mech = normalizeMechanic(stem.mechanic || mechanic, vessel);
  const point = insertPoint || stem.insertPoint || { x: num(stem.x, 0), z: num(stem.z, 0), y: stem.y };
  const depthArg = depth ?? stem.depth;
  const depthIn = Number.isFinite(+depthArg) ? +depthArg : defaultDepth(vessel, mech, stem);
  if (mech.type === 'kenzan') return resolveKenzan(stem, vessel, mech, point, depthIn);
  if (mech.type === 'window') return resolveWindow(stem, vessel, mech, point, depthIn);
  if (mech.type === 'ring') return resolveRing(stem, vessel, mech, point, depthIn);
  return resolveFree(stem, vessel, mech, point, depthIn);
}

function segSeg(p1, q1, p2, q2) {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  const c = d1x * rx + d1y * ry + d1z * rz;
  const b = d1x * d2x + d1y * d2y + d1z * d2z;
  const den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-c / a, 0, 1) : 0; }
  else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - c) / a, 0, 1) : 0; }
  const px = p1.x + d1x * s, py = p1.y + d1y * s, pz = p1.z + d1z * s;
  const qx = p2.x + d2x * t, qy = p2.y + d2y * t, qz = p2.z + d2z * t;
  return {
    distance: Math.hypot(px - qx, py - qy, pz - qz),
    s, t,
    point: { x: (px + qx) / 2, y: (py + qy) / 2, z: (pz + qz) / 2 },
  };
}

/**
 * 一枝改完后重求整盆。交叉是茎轴在空间里贴到一起；
 * 瓶口碰撞是两个入口落在同一点（间距小于两茎半径）。
 */
export function recomputeArrangement(stems, vessel, mechanic) {
  const list = Array.isArray(stems) ? stems : [];
  const solved = list.map((stem, i) => {
    const r = resolveStem({
      stem: { ...stem, id: stem.id ?? `stem-${i}` },
      vessel,
      mechanic: stem.mechanic || mechanic,
      insertPoint: stem.insertPoint,
      depth: stem.depth,
    });
    return r;
  });
  const crossings = [];
  const collisions = [];
  for (let i = 0; i < solved.length; i++) {
    for (let j = i + 1; j < solved.length; j++) {
      const A = solved[i];
      const B = solved[j];
      const ra = stemRadiusOf(list[i]);
      const rb = stemRadiusOf(list[j]);
      const gap = Math.hypot(A.pivot.x - B.pivot.x, A.pivot.z - B.pivot.z);
      const yGap = Math.abs(A.pivot.y - B.pivot.y);
      if (gap < ra + rb + 0.2 && yGap < 1.5) {
        collisions.push({
          a: A.id, b: B.id,
          point: {
            x: (A.pivot.x + B.pivot.x) / 2,
            y: (A.pivot.y + B.pivot.y) / 2,
            z: (A.pivot.z + B.pivot.z) / 2,
          },
          gap,
        });
      }
      const hit = segSeg(A.base, A.tip, B.base, B.tip);
      const lenA = Math.hypot(A.tip.x - A.base.x, A.tip.y - A.base.y, A.tip.z - A.base.z) || 1;
      const lenB = Math.hypot(B.tip.x - B.base.x, B.tip.y - B.base.y, B.tip.z - B.base.z) || 1;
      // 只在茎基处相贴、茎身已经分开时不算交叉（瓶口撞在一起由 collisions 负责）。
      const justTouchingEnds = hit.s * lenA < 0.35 && hit.t * lenB < 0.35;
      if (hit.distance < ra + rb + 0.08 && !justTouchingEnds) {
        crossings.push({ a: A.id, b: B.id, point: hit.point, distance: hit.distance });
      }
    }
  }
  return { stems: solved, crossings, collisions };
}

/** 与 solver.js constrain 相同的入水搜索（单枝，不含互推）。 */
function legacyFits(px, pz, dir, lin, vessel, sr) {
  const H = num(vessel.height, 0);
  return segmentFits({ x: px, y: H, z: pz }, dir, lin, vessel, sr);
}

function legacySlide(s, vessel, sr) {
  const R = num(vessel.openR, 4);
  let x = s.x;
  let z = s.z;
  const d0 = Math.hypot(x, z);
  if (d0 > R) {
    x = +(x * R / d0).toFixed(2);
    z = +(z * R / d0).toFixed(2);
  }
  const a = s.rot * D2R;
  const hx = Math.sin(a);
  const hz = Math.cos(a);
  const Rs = Math.max(0.3, R - Math.max(0, sr - 0.35));
  const hxz = Math.hypot(x, z);
  const sx = hxz > Rs ? x * Rs / hxz : x;
  const sz = hxz > Rs ? z * Rs / hxz : z;
  const b = sx * hx + sz * hz;
  const c = sx * sx + sz * sz - Rs * Rs;
  const tm = Math.max(0, -b + Math.sqrt(Math.max(0, b * b - c)));
  return {
    x: +(sx + hx * tm).toFixed(3),
    z: +(sz + hz * tm).toFixed(3),
    tilt: s.tilt,
    rot: s.rot,
  };
}

function legacyConstrain(s0, vessel, sr) {
  const R = num(vessel.openR, 4);
  const s = {
    x: s0.x, z: s0.z,
    tilt: clamp(Math.round(num(s0.tilt, 0)), 0, 85),
    rot: normRot(s0.rot),
  };
  const d0 = Math.hypot(s.x, s.z);
  if (d0 > R) { s.x *= R / d0; s.z *= R / d0; }
  if (vessel.kenzan) {
    const pin = snapKenzan(s.x, s.z, vessel);
    return { x: pin.x, z: pin.z, tilt: s.tilt, rot: s.rot, lin: num(vessel.insertLen, 1.2), adj: false, snapped: true, shifted: false, resting: false };
  }
  const minLin = Math.min(3.5, num(vessel.insertLen, 8));
  const tilt0 = s.tilt;
  const cap = vessel.pinned ? num(vessel.insertLen, minLin) : Infinity;
  for (let tilt = tilt0; tilt >= 0; tilt--) {
    const d = dirOf(tilt, s.rot);
    const maxLin = Math.max(minLin, Math.min(cap, (num(vessel.height, 0) - num(vessel.bottomY, 0) - 0.3) / Math.max(d[1], 0.05)));
    const h = Math.hypot(d[0], d[2]) || 1;
    for (let shift = 0; shift <= 1.001; shift += 0.25) {
      const px = s.x + (d[0] / h * R - s.x) * shift;
      const pz = s.z + (d[2] / h * R - s.z) * shift;
      if (shift && Math.hypot(px, pz) > R + 1e-6) continue;
      for (let lin = maxLin; lin >= minLin - 1e-6; lin -= 0.5) {
        if (legacyFits(px, pz, d, lin, vessel, sr)) {
          return {
            x: +px.toFixed(2), z: +pz.toFixed(2), tilt, rot: s.rot, lin,
            adj: tilt < tilt0, snapped: false, shifted: shift > 0, resting: lin < maxLin - 0.01,
          };
        }
      }
    }
  }
  return { x: s.x, z: s.z, tilt: 0, rot: s.rot, lin: minLin, adj: true, snapped: false, shifted: false, resting: false };
}

function poseFromMouth(mouthX, mouthZ, tilt, rot, lin, vessel) {
  const dir = dirOf(tilt, rot);
  const mouth = { x: mouthX, y: num(vessel.height, 0), z: mouthZ };
  const base = {
    x: mouth.x - dir[0] * lin,
    y: mouth.y - dir[1] * lin,
    z: mouth.z - dir[2] * lin,
  };
  return { mouth, base };
}

/**
 * 旧存档没有 insertPoint / depth。
 * 茎基按当时的 computePose（自由瓶先滑到瓶口）和 constrain 重建，
 * insertPoint 取瓶口交点，depth 取当时的 lin。
 * 若存档里已经有 stem.base = {x,y,z}，则直接由茎基反推，不再跑旧搜索。
 */
export function deriveLegacyInsertion(stem, vessel, stemR) {
  if (!stem || !vessel) throw new TypeError('deriveLegacyInsertion: 需要 stem 与 vessel');
  const sr = stemR ?? stemRadiusOf(stem);
  const tilt0 = clamp(Math.round(num(stem.tilt, 0)), 0, 85);
  const rot0 = normRot(stem.rot);
  if (stem.base && Number.isFinite(+stem.base.x) && Number.isFinite(+stem.base.y) && Number.isFinite(+stem.base.z)) {
    const dir = dirOf(tilt0, rot0);
    const depth = Math.max(0, (num(vessel.height, 0) - stem.base.y) / Math.max(dir[1], 0.05));
    const x = stem.base.x + dir[0] * depth;
    const z = stem.base.z + dir[2] * depth;
    return {
      insertPoint: { x, z },
      depth,
      tilt: tilt0,
      rot: rot0,
      mouth: { x, y: num(vessel.height, 0), z },
      base: { x: stem.base.x, y: stem.base.y, z: stem.base.z },
      fromBase: true,
    };
  }
  let work = { x: num(stem.x, 0), z: num(stem.z, 0), tilt: tilt0, rot: rot0 };
  if (vessel.kenzan) {
    const c = legacyConstrain(work, vessel, sr);
    const pose = poseFromMouth(c.x, c.z, c.tilt, c.rot, c.lin, vessel);
    return { insertPoint: { x: c.x, z: c.z }, depth: c.lin, tilt: c.tilt, rot: c.rot, ...pose, snapped: true };
  }
  if (!vessel.pinned) work = legacySlide(work, vessel, sr);
  const c = legacyConstrain(work, vessel, sr);
  const pose = poseFromMouth(c.x, c.z, c.tilt, c.rot, c.lin, vessel);
  return {
    insertPoint: { x: c.x, z: c.z },
    depth: c.lin,
    tilt: c.tilt,
    rot: c.rot,
    ...pose,
    shifted: c.shifted,
    adj: c.adj,
  };
}

/**
 * 读档时调用。已有 insertPoint 和 depth 的枝原样返回。
 * 否则：depth 取旧 lin，length 改为旧露出长度 + depth，并标 legacy，
 * 这样 resolveStem 不会把旧的倾斜再夹小，画面与迁移前一致。
 * 用户改了插入点或深度后应去掉 legacy，让新的支撑限制生效。
 */
export function migrateStem(stem, vessel, _mechanic) {
  if (!stem || typeof stem !== 'object') throw new TypeError('migrateStem: 需要 stem');
  if (!vessel || typeof vessel !== 'object') throw new TypeError('migrateStem: 需要 vessel');
  if (stem.insertPoint && Number.isFinite(+stem.depth)) {
    return { ...stem, migrated: false };
  }
  const derived = deriveLegacyInsertion(stem, vessel);
  const depth = derived.depth;
  const visible = num(stem.length, 20);
  return {
    ...stem,
    x: derived.insertPoint.x,
    z: derived.insertPoint.z,
    tilt: derived.tilt,
    rot: derived.rot,
    insertPoint: { x: derived.insertPoint.x, z: derived.insertPoint.z },
    depth,
    length: visible + depth,
    legacy: true,
    migrated: true,
    migration: {
      from: derived.fromBase ? 'base' : 'solver',
      visible,
      depth,
      base: derived.base,
      mouth: derived.mouth,
    },
  };
}

/** 露出长度。新模型里茎长是总长。 */
export function visibleLength(length, depth) {
  return Math.max(0, num(length, 0) - num(depth, 0));
}

/**
 * 收成 computePose 的返回形状，方便接到 applyTransform。
 * 不含自重下垂 thD：宿主在这之后仍用 droopDeg + Spine。
 * 开窗时 y 是窗洞高度，applyTransform 要用 pose.y ?? vessel.height。
 */
export function toSolverPose(resolved, stem = {}) {
  return {
    x: resolved.entry.x,
    y: resolved.entry.y,
    z: resolved.entry.z,
    tilt: resolved.tilt,
    rot: resolved.rot,
    lin: resolved.depth,
    info: {
      lin: resolved.depth,
      adj: num(stem.tilt, resolved.tilt) - resolved.tilt > 0.2,
      snapped: resolved.mechanic === 'kenzan' || resolved.mechanic === 'ring',
      shifted: false,
      resting: resolved.contacts.some(c => c.kind === 'bottom'),
    },
    rest: {
      kind: resolved.mechanic === 'kenzan' ? 'kenzan'
        : resolved.mechanic === 'ring' ? 'ring'
        : resolved.mechanic === 'window' ? 'window'
        : 'rim',
    },
    lean: null,
    pushDeg: 0,
    thB: num(stem.bend, 0),
    insertion: resolved,
  };
}

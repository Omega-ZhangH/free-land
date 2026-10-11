/**
 * t6 插点控件 → Cursor 插点物理模块（resolveStem / recomputeArrangement）的适配层。
 * 只做三件事：把控件的点、方向、深度翻译成 resolveStem 的参数；需要时整盆重算；把结果变成中文提示。
 * 物理接口统一从 physics-api.js 导入，换实现只改那个文件。
 */
import {
  resolveStem, recomputeArrangement, snapWindow, snapKenzan, snapRing, snapHex,
} from './physics-api.js';
import { polarOf, offsetLabel, mechanicFromVessel } from './insert-point.js';

const D2R = Math.PI / 180;

/** 提示阈值。分数来自物理模块（0–100），这里只决定界面上用哪种颜色。 */
export const THRESHOLDS = Object.freeze({
  scoreDanger: 45, // 物理模块浅插时分数最高 44，所以低于 45 一律按危险显示
  scoreWarn: 70, // 够深时分数至少约 68（倾斜扣分后），花头重、离瓶心远会跌破 70
  tiltDeg: 1, // 物理把倾斜夹小或抬高超过 1° 才提示
  depthCm: 0.05, // 物理把入深截短超过 0.5 mm 才提示
  snapCm: 0.25, // 物理吸附后的插点和控件上的点相差超过 2.5 mm 才提示
  windowDeg: 2, // 开窗只比较方位角
  visibleCm: 1, // 露出不足 1 cm 视为几乎全插进去
});

const LEVEL_ORDER = { danger: 0, warn: 1, info: 2, ok: 3 };

const CONTACT_NAMES = {
  rim: '瓶口',
  wall: '瓶壁',
  pin: '剑山针',
  window: '窗沿',
  ring: '藤圈',
  bottom: '瓶底',
};

/** 控件机制配置 → 物理模块的 mechanic 参数。剑山针距、藤圈网格以 vessel 为准，不从控件配置覆盖。 */
export function physicsMechanic(cfg = {}) {
  const type = ['kenzan', 'window', 'ring'].includes(cfg.mode) ? cfg.mode : 'free';
  if (type !== 'window') return { type };
  return {
    type,
    azimuth: (cfg.angleDeg ?? 0) * D2R,
    halfArc: ((cfg.widthDeg ?? 70) / 2) * D2R,
  };
}

/**
 * 茎朝哪边倾（物理模块的 rot，0 = 前 +Z，90 = 右 +X，与控件极角同一约定）。
 * stemDirection 是数值（度）时直接用它，例如宿主里用户设的 stem.rot；
 * 不传（或不是有限数）时沿插点所在方位向外倾，插点在正中时朝前。
 */
export function leanRot(x, z, stemDirection) {
  if (Number.isFinite(stemDirection)) return ((stemDirection % 360) + 360) % 360;
  const p = polarOf(x, z);
  return p.r < 0.05 ? 0 : p.angleDeg;
}

/** 把控件 change 事件的 detail 与当前花枝合成 resolveStem 的参数。stemDirection 见 leanRot。 */
export function toResolveArgs(detail, { vessel, cfg, stem = {}, stemDirection }) {
  const insertPoint = { x: detail.x, z: detail.z };
  const rest = { ...stem };
  delete rest.legacy; // 用户动过插点或深度，旧存档的「保留原倾斜」不再适用
  delete rest.mechanic; // 机制以当前控件为准，避免 stem 上残留的旧值优先
  return {
    stem: {
      ...rest,
      rot: leanRot(detail.x, detail.z, stemDirection),
      insertPoint,
      depth: detail.depth,
    },
    vessel,
    mechanic: physicsMechanic(cfg ?? { mode: detail.mode }),
    insertPoint,
    depth: detail.depth,
  };
}

/** 物理结果的总体等级：浅插或重心出界为 danger，其余按分数。 */
export function stabilityLevel(resolved) {
  if (resolved.shallow || resolved.comOut) return 'danger';
  const score = resolved.stability.score;
  if (score < THRESHOLDS.scoreDanger) return 'danger';
  if (score < THRESHOLDS.scoreWarn) return 'warn';
  return 'ok';
}

/** 接触点的中文名，去重。 */
export function contactNames(resolved) {
  return [...new Set(resolved.contacts.map(c => CONTACT_NAMES[c.kind] ?? c.kind))];
}

function angleGap(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180);
}

function snapHint(resolved, request) {
  if (resolved.mechanic === 'window') {
    const want = polarOf(request.insertPoint.x, request.insertPoint.z).angleDeg;
    const got = polarOf(resolved.entry.x, resolved.entry.z).angleDeg;
    const gap = angleGap(want, got);
    if (gap <= THRESHOLDS.windowDeg) return null;
    return { level: 'info', code: 'snap', text: `窗洞方位被收到 ${got.toFixed(0)}°（偏 ${gap.toFixed(0)}°）` };
  }
  const p = resolved.insertPoint;
  const gap = Math.hypot(p.x - request.insertPoint.x, p.z - request.insertPoint.z);
  if (gap <= THRESHOLDS.snapCm) return null;
  return {
    level: 'info',
    code: 'snap',
    text: `物理接口把插点移到「${offsetLabel(p.x, p.z)}」（偏 ${gap.toFixed(1)} cm）`,
  };
}

function tiltHint(resolved) {
  const wanted = resolved.requestedTilt;
  if (wanted - resolved.tilt >= THRESHOLDS.tiltDeg) {
    const most = resolved.maxTilt.toFixed(0);
    return { level: 'warn', code: 'tilt', text: `这里最多只能倾 ${most}°（想要 ${wanted.toFixed(0)}°）` };
  }
  if (resolved.tilt - wanted >= THRESHOLDS.tiltDeg) {
    return { level: 'info', code: 'tilt', text: resolved.mechanic === 'window' ? `茎要从窗洞向外穿出，倾斜改为 ${resolved.tilt.toFixed(0)}°` : `茎要穿过瓶颈，倾斜改为 ${resolved.tilt.toFixed(0)}°` };
  }
  return null;
}

function depthHints(resolved, request) {
  const hints = [];
  const cut = request.depth - resolved.depth;
  if (cut > THRESHOLDS.depthCm) {
    const d = resolved.depth.toFixed(1);
    hints.push(resolved.mechanic === 'kenzan'
      ? { level: 'info', code: 'depth', text: `剑山针长 ${d} cm，多出的部分不算入深` }
      : { level: 'warn', code: 'depth', text: `这里最多插到 ${d} cm，再深会碰到瓶壁或瓶底` });
  }
  if (resolved.visible < THRESHOLDS.visibleCm) {
    const v = resolved.visible.toFixed(1);
    hints.push({ level: 'warn', code: 'visible', text: `几乎整枝都插进去了，露出只有 ${v} cm` });
  }
  return hints;
}

function layoutHints(resolved, layout, names) {
  if (!layout) return [];
  const other = pair => (pair.a === resolved.id ? pair.b : pair.a);
  const mine = list => list.filter(p => p.a === resolved.id || p.b === resolved.id);
  const nameOf = id => names.get(id) ?? id;
  return [
    ...mine(layout.collisions).map(p => ({
      level: 'danger', code: 'collision', text: `和「${nameOf(other(p))}」插在同一处`,
    })),
    ...mine(layout.crossings).map(p => ({
      level: 'warn', code: 'crossing', text: `和「${nameOf(other(p))}」的茎交叉`,
    })),
  ];
}

/**
 * 由物理结果生成提示，危险的排在前面。第一条总是物理模块自己的稳定性原因（原文不改）。
 * request 是 toResolveArgs 的返回值；layout 是 recomputeArrangement 的返回值（单枝时为 null）。
 */
export function stabilityHints(resolved, request, layout = null, names = new Map()) {
  const physics = { level: stabilityLevel(resolved), code: 'physics', text: resolved.stability.reason };
  const extra = [
    tiltHint(resolved),
    snapHint(resolved, request),
    ...depthHints(resolved, request),
    ...layoutHints(resolved, layout, names),
  ].filter(Boolean);
  extra.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  return [physics, ...extra];
}

/** 藤圈默认节距。insphys 的 README 写明「默认节距 1.8 cm」；vessels.js 的藤编篮没有 ring 字段，所以用默认值。 */
export const RING_PITCH_DEFAULT = 1.8;

/**
 * 物理吸附函数下的合法格点：扫一遍圆盘，把每个点交给 snap，只留下「在六角格上、且再吸附一次不动」的结果。
 * 物理在格点超出合法半径时会把点投到圆周上，这种点不在格上，被排除，所以返回的格点全部在合法半径内。
 */
export function legalLattice(snap, pitch, scanR) {
  const cells = new Map();
  const step = Math.min(0.2, pitch / 3);
  for (let x = -scanR; x <= scanR + 1e-9; x += step) {
    for (let z = -scanR; z <= scanR + 1e-9; z += step) {
      if (Math.hypot(x, z) > scanR) continue;
      const s = snap(x, z);
      const grid = snapHex(s.x, s.z, pitch);
      if (grid.x !== s.x || grid.z !== s.z) continue;
      const again = snap(s.x, s.z);
      if (again.x !== s.x || again.z !== s.z) continue;
      cells.set(`${s.x},${s.z}`, { x: s.x, z: s.z });
    }
  }
  return [...cells.values()];
}

/**
 * 先交给物理吸附；物理把超出半径的点投到圆周上（不在格上）时，改取最近的合法格点。
 * 合法格点再交给物理不会被挪动，所以控件上的点和 resolveStem 用的点始终一致。
 */
function onLattice(snap, pitch, cells) {
  return (x, z) => {
    const s = snap(x, z);
    const grid = snapHex(s.x, s.z, pitch);
    if (grid.x === s.x && grid.z === s.z) return s;
    let best = cells[0];
    for (const c of cells) if (Math.hypot(c.x - x, c.z - z) < Math.hypot(best.x - x, best.z - z)) best = c;
    return { ...best };
  };
}

/**
 * 控件机制配置：在 t6 的 mechanicFromVessel 基础上，把剑山和藤圈的吸附换成物理模块导出的函数，
 * 保证控件上选到的点就是物理接口会用的点。
 * - 剑山：snapKenzan，可选半径 = vessel.openR（浅水盘 3.6 cm），legalR 用来画虚线圈。
 * - 藤圈：snapRing（六角格，节距 1.8 cm），不再画同心环和扇区；只显示合法半径内的格点。
 * - 两者都只会落在显示出的合法格点上（见 onLattice）。
 * - 自由、开窗：保持 t6 原样。
 */
export function widgetCfg(vessel, key) {
  const base = mechanicFromVessel(vessel, key);
  if (base.mode === 'kenzan') {
    const physicsSnap = (x, z) => snapKenzan(x, z, vessel);
    const pitch = vessel.kenzan?.pitch ?? base.pitch;
    const spots = legalLattice(physicsSnap, pitch, base.r);
    return { ...base, legalR: vessel.openR, snap: onLattice(physicsSnap, pitch, spots), spots };
  }
  if (base.mode === 'ring') {
    const mech = physicsMechanic(base);
    const physicsSnap = (x, z) => snapRing(x, z, vessel, mech);
    const pitch = vessel.ring?.pitch ?? RING_PITCH_DEFAULT;
    const spots = legalLattice(physicsSnap, pitch, base.rimR);
    return { mode: 'ring', rimR: base.rimR, pitch, snap: onLattice(physicsSnap, pitch, spots), spots };
  }
  return base;
}

/**
 * 控件深度滑块的上限（传给 createInsertWidget 的 vesselDepth）。
 * 剑山用针长 insertLen（Coding 决定）：物理以针长为浅插界线，按器内深度封顶会永远判「插得太浅」。
 * 待确认：vessels.js 浅水盘的器内深度 height − bottomY = 3.02 − 1.9 = 1.12 cm，比针长 1.2 cm 还小，
 * 是器皿参数的问题还是本来如此，需要应用方确认。其余机制用器内深度 height − bottomY。
 */
export function widgetDepthLimit(vessel, cfg) {
  const interior = vessel.height - (vessel.bottomY ?? 0);
  if (cfg?.mode === 'kenzan' && Number.isFinite(vessel.insertLen)) return Math.max(interior, vessel.insertLen);
  return interior;
}

/** 开窗的高度范围与方位，供示例画侧视图。 */
export function windowOpening(vessel, cfg) {
  return snapWindow({ x: 0, z: 1 }, vessel, physicsMechanic(cfg)).spec;
}

/**
 * 一个控件对应一枝「当前花枝」。others 是盆里的其他花枝（已有 insertPoint 和 depth）。
 * 只有一枝时调用 resolveStem；有其他花枝时调用 recomputeArrangement 以得到交叉和瓶口碰撞。
 * 输入没有变化时返回上一次的结果，不重复求解。
 */
export function createPhysicsAdapter({ vessel, cfg, stem, others = [], stemDirection }) {
  const state = { vessel, cfg, stemDirection, stem: { id: 'active', ...stem }, others: [...others] };
  let lastKey = null;
  let last = null;

  function solve(detail) {
    const request = toResolveArgs(detail, state);
    const names = new Map([...state.others, request.stem].map(s => [s.id, s.name ?? s.id]));
    let resolved;
    let layout = null;
    if (state.others.length) {
      layout = recomputeArrangement([...state.others, request.stem], state.vessel, request.mechanic);
      resolved = layout.stems[layout.stems.length - 1];
    } else {
      resolved = resolveStem(request);
    }
    const hints = stabilityHints(resolved, request, layout, names);
    return { request, resolved, layout, hints, level: hints[0].level };
  }

  return {
    update(detail) {
      const key = JSON.stringify([detail.x, detail.z, detail.depth, detail.mode, state.stem, state.others,
        state.cfg, state.stemDirection ?? null]);
      if (key !== lastKey) {
        last = solve(detail);
        lastKey = key;
      }
      return last;
    },
    setStem(patch) {
      state.stem = { ...state.stem, ...patch };
    },
    setScene({ vessel: nextVessel, cfg: nextCfg }) {
      if (nextVessel) state.vessel = nextVessel;
      if (nextCfg) state.cfg = nextCfg;
      lastKey = null; // innerR 是函数，不进缓存键，换器皿时直接作废
    },
    /** 传数值固定倾向；传 undefined 恢复「沿插点方位向外」。 */
    setStemDirection(stemDirection) {
      state.stemDirection = stemDirection;
    },
    setOthers(list) {
      state.others = [...list];
    },
    get last() {
      return last;
    },
  };
}

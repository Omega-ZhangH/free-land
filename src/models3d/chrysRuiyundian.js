// 瑞云殿：单头大菊，蜘蛛菊 / 匙管瓣。白、粉两个 id，不覆盖小菊 / 乒乓菊 / 扫描菊。
// 1 unit = 1 cm。中上部短管从花心放射，层层叠叠填满半球，越往外越长，瓣尖收成小卷。
// 外圈约 50 片下垂，绕茎一圈，长短参差，左右扭转。花瓣按材质合并；段数跟 petalScale。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const HEAD_R = 9;
const DISC_R = 0.92;

function h01(n) {
  let x = Math.imul(n | 0, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}
const mix = (ab, t) => ab[0] + (ab[1] - ab[0]) * t;

// alpha 是外层瓣尖的极角（0 在头顶，π/2 在赤道）。sweep 接近 2π，截面是圆管。
// 球心在花盘。turns 是瓣尖卷圈圈数，1 左右是一个小圆。
const DOME_R = 8.65;
const LAYERS = [
  {
    name: 'crown', n: 32, kind: 'crown', phase: 0.07,
    tipR: [0.82, 1.15], shoulder: [0.28, 0.46], crest: [0.55, 1.05],
    rho0: [1.36, 1.55], y0: 0.24,
    tube: [0.12, 0.18], sweep: [5.4, 5.75],
    turns: [0.45, 0.8], curl0: 0.86, curlR: [0.18, 0.32],
    hookUp: [0.55, 0.85], hookIn: [0.8, 1], hookSide: [-0.12, 0.12],
    roll: 0.18,
    nu: 8, nv: 12, samples: 30, thick: 0.04,
  },
  {
    name: 'eye', n: 36, kind: 'arch', phase: 0.28,
    alpha: [0.32, 0.58],
    rho0: [1.3, 1.48], y0: 0.2,
    tube: [0.13, 0.2], sweep: [5.35, 5.7],
    turns: [0.5, 0.9], curl0: 0.7, curlR: [0.2, 0.36],
    hookUp: [0.25, 0.5], hookIn: [0.55, 0.9], hookSide: [-0.16, 0.16],
    roll: 0.24,
    nu: 8, nv: 12, samples: 32, thick: 0.04,
  },
  {
    name: 'dome', n: 44, kind: 'arch', phase: 0.51,
    alpha: [0.56, 0.9],
    rho0: [1.28, 1.5], y0: 0.18,
    tube: [0.14, 0.22], sweep: [5.3, 5.65],
    turns: [0.55, 1.0], curl0: 0.72, curlR: [0.22, 0.4],
    hookUp: [0.2, 0.48], hookIn: [0.35, 0.65], hookSide: [-0.18, 0.18],
    roll: 0.28,
    nu: 7, nv: 13, samples: 34, thick: 0.042,
  },
  {
    name: 'mantle', n: 40, kind: 'arch', phase: 0.16,
    alpha: [0.88, 1.2],
    rho0: [1.32, 1.55], y0: 0.16,
    tube: [0.13, 0.2], sweep: [5.25, 5.6],
    turns: [0.45, 0.9], curl0: 0.74, curlR: [0.2, 0.36],
    hookUp: [0.12, 0.38], hookIn: [0.25, 0.5], hookSide: [-0.2, 0.2],
    roll: 0.3,
    nu: 7, nv: 13, samples: 34, thick: 0.04,
  },
  {
    name: 'tail', n: 52, kind: 'tail', phase: 0.04,
    reach: [5.1, 7.9], rise: [1.2, 2.3],
    drop: [8, 22], longAt: 0.7,
    rho0: [1.55, 2.05], y0: 0.28,
    tube: [0.11, 0.18], sweep: [5.25, 5.65],
    turns: [0.6, 1.15], curl0: 0.76, curlR: [0.26, 0.5],
    hookUp: [0.08, 0.4], hookIn: [0.6, 1], hookSide: [-0.3, 0.3],
    sway: [0.4, 0.8], roll: 1.05,
    nu: 6, nv: 18, samples: 44, thick: 0.034,
  },
];

function specsOf(seed) {
  const specs = [];
  let i = 0;
  let droop = 0;
  for (const layer of LAYERS) {
    for (let k = 0; k < layer.n; k++, i++) {
      const a = h01(i * 17 + 3 + (seed % 997) * 13);
      const b = h01(i * 29 + 7 + (seed % 991) * 3);
      const c = h01(i * 41 + 11);
      const spin = a < 0.5 ? 1 : -1;
      const long = layer.kind === 'tail' && c > layer.longAt;
      if (layer.kind === 'tail') droop++;
      const side = mix(layer.hookSide, b);
      const rank = layer.n === 1 ? 0.5 : k / (layer.n - 1);
      const alpha = layer.alpha ? mix(layer.alpha, rank) + (a - 0.5) * 0.035 : 0;
      specs.push({
        layer: layer.name,
        kind: layer.kind,
        long,
        droop: layer.kind === 'tail',
        phi: ((k + (layer.phase || 0)) / layer.n) * Math.PI * 2 + (b - 0.5) * 0.05,
        alpha,
        tipR: layer.tipR ? mix(layer.tipR, c) : 0,
        shoulder: layer.shoulder ? mix(layer.shoulder, 0.35 + 0.3 * b) : 0,
        crest: layer.crest ? mix(layer.crest, a) : 0,
        reach: layer.reach ? mix(layer.reach, b) : 0,
        rise: layer.rise ? mix(layer.rise, a) : 0,
        drop: layer.drop ? mix(layer.drop, Math.pow(c, 0.85)) : 0,
        sway: spin * (layer.sway ? mix(layer.sway, a) : 0),
        rho0: mix(layer.rho0, c),
        y0: layer.y0,
        tone: 0.88 + 0.12 * b,
        tubeR: mix(layer.tube, a),
        sweep: mix(layer.sweep, c),
        turns: mix(layer.turns, 0.35 + 0.3 * b),
        curl0: layer.curl0,
        curlR: mix(layer.curlR, 0.4 + 0.2 * a),
        hookUp: mix(layer.hookUp, a),
        hookIn: mix(layer.hookIn, b),
        hookSide: spin * Math.abs(side) * 0.65,
        yaw: spin * (layer.kind === 'tail' ? 0.05 : 0.03) * (0.4 + a),
        roll: spin * (layer.roll || 0) * (0.65 + 0.35 * b),
        nu: layer.nu,
        nv: layer.nv,
        samples: layer.samples,
        thick: layer.thick,
      });
    }
  }
  specs.droop = droop;
  return specs;
}

function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }

function axisPoint(t, spec) {
  const u = clamp01(t);
  if (spec.kind === 'tail') {
    const out = Math.sin(Math.PI * 0.5 * Math.min(1, u / 0.58));
    const rise = Math.sin(Math.PI * Math.min(1, u / 0.26));
    const fall = Math.pow(Math.max(0, (u - 0.18) / 0.82), 1.18);
    const sway = Math.sin(Math.PI * u);
    return {
      rho: spec.rho0 + spec.reach * out,
      y: spec.y0 + spec.rise * rise - spec.drop * fall,
      theta: spec.phi + spec.yaw * u + spec.sway * sway,
    };
  }
  const domeY = (ang) => 0.72 + DOME_R * Math.cos(ang);
  const domeR = (ang) => DOME_R * Math.sin(ang);
  if (spec.kind === 'crown') {
    // 先爬到肩部，再沿球面向上、向花心收。瓣尖留在花盘正上方，只留一小块花心。
    const join = 0.36;
    const tipA = Math.asin(Math.min(0.92, spec.tipR / DOME_R));
    if (u < join) {
      const s = u / join;
      const e = Math.sin(Math.PI * 0.5 * s);
      return {
        rho: spec.rho0 + (domeR(spec.shoulder) - spec.rho0) * e,
        y: spec.y0 + (domeY(spec.shoulder) - spec.y0) * Math.pow(s, 0.78),
        theta: spec.phi + spec.yaw * u,
      };
    }
    const s = (u - join) / (1 - join);
    const e = Math.pow(s, 0.92);
    const a = spec.shoulder + (tipA - spec.shoulder) * e;
    return {
      rho: domeR(a),
      y: domeY(a) + spec.crest * e,
      theta: spec.phi + spec.yaw * u,
    };
  }
  // 根在花盘外，中段贴上球面，瓣尖落在对应的极角上
  const join = 0.2;
  const aJoin = Math.max(0.18, spec.alpha - 0.38);
  if (u < join) {
    const s = u / join;
    return {
      rho: spec.rho0 + (domeR(aJoin) - spec.rho0) * Math.sin(Math.PI * 0.5 * s),
      y: spec.y0 + (domeY(aJoin) - spec.y0) * Math.pow(s, 0.75),
      theta: spec.phi + spec.yaw * u,
    };
  }
  const s = (u - join) / (1 - join);
  const a = aJoin + (spec.alpha - aJoin) * Math.pow(s, 0.95);
  return {
    rho: domeR(a),
    y: domeY(a),
    theta: spec.phi + spec.yaw * u,
  };
}

function bakeCurve(spec) {
  const S = spec.samples;
  const px = new Float32Array(S + 1);
  const py = new Float32Array(S + 1);
  const pz = new Float32Array(S + 1);
  const base = [];
  for (let i = 0; i <= S; i++) {
    const a = axisPoint(i / S, spec);
    base.push([a.rho * Math.cos(a.theta), a.y, a.rho * Math.sin(a.theta)]);
  }
  const i0 = Math.max(2, Math.min(S - 3, Math.round(spec.curl0 * S)));
  for (let i = 0; i <= i0; i++) {
    px[i] = base[i][0]; py[i] = base[i][1]; pz[i] = base[i][2];
  }
  let tx = base[i0][0] - base[i0 - 2][0];
  let ty = base[i0][1] - base[i0 - 2][1];
  let tz = base[i0][2] - base[i0 - 2][2];
  let tl = Math.hypot(tx, ty, tz) || 1;
  tx /= tl; ty /= tl; tz /= tl;
  const ox = Math.cos(spec.phi);
  const oz = Math.sin(spec.phi);
  let bx = -ox * spec.hookIn - oz * spec.hookSide;
  let by = spec.hookUp;
  let bz = -oz * spec.hookIn + ox * spec.hookSide;
  const dot = bx * tx + by * ty + bz * tz;
  bx -= tx * dot; by -= ty * dot; bz -= tz * dot;
  const bl = Math.hypot(bx, by, bz) || 1;
  bx /= bl; by /= bl; bz /= bl;
  const R = spec.curlR;
  const turns = spec.turns;
  const p0 = base[i0];
  for (let i = i0 + 1; i <= S; i++) {
    const u = (i - i0) / (S - i0);
    const ang = turns * Math.PI * 2 * Math.pow(u, 0.9);
    px[i] = p0[0] + tx * R * Math.sin(ang) + bx * R * (1 - Math.cos(ang));
    py[i] = p0[1] + ty * R * Math.sin(ang) + by * R * (1 - Math.cos(ang));
    pz[i] = p0[2] + tz * R * Math.sin(ang) + bz * R * (1 - Math.cos(ang));
  }
  return { px, py, pz, S };
}

function sampleAt(cl, t, out) {
  const f = Math.min(cl.S - 1e-4, Math.max(0, t * cl.S));
  const i = f | 0;
  const u = f - i;
  out[0] = cl.px[i] * (1 - u) + cl.px[i + 1] * u;
  out[1] = cl.py[i] * (1 - u) + cl.py[i + 1] * u;
  out[2] = cl.pz[i] * (1 - u) + cl.pz[i + 1] * u;
}

function frameAt(cl, t, s, roll = 0) {
  const e = 0.5 / cl.S;
  sampleAt(cl, Math.max(0, t - e), s.a);
  sampleAt(cl, Math.min(1, t + e), s.b);
  let tx = s.b[0] - s.a[0], ty = s.b[1] - s.a[1], tz = s.b[2] - s.a[2];
  let tl = Math.hypot(tx, ty, tz);
  if (tl < 1e-5) { tx = 0; ty = 1; tz = 0; tl = 1; }
  tx /= tl; ty /= tl; tz /= tl;
  sampleAt(cl, t, s.p);
  let hx = s.p[0], hz = s.p[2];
  const hl = Math.hypot(hx, hz) || 1;
  hx /= hl; hz /= hl;
  // 圆背朝外，管缝朝花心，沿长度几乎不扭转
  let ix = hx, iy = 0.35, iz = hz;
  const id = ix * tx + iy * ty + iz * tz;
  ix -= tx * id; iy -= ty * id; iz -= tz * id;
  let il = Math.hypot(ix, iy, iz);
  if (il < 1e-5) { ix = 0; iy = 1; iz = 0; il = 1; }
  ix /= il; iy /= il; iz /= il;
  let bx = ty * iz - tz * iy;
  let by = tz * ix - tx * iz;
  let bz = tx * iy - ty * ix;
  const bl = Math.hypot(bx, by, bz) || 1;
  bx /= bl; by /= bl; bz /= bl;
  s.N[0] = ix; s.N[1] = iy; s.N[2] = iz;
  s.B[0] = bx; s.B[1] = by; s.B[2] = bz;
  if (roll) {
    const ang = roll * t;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const nx = s.N[0], ny = s.N[1], nz = s.N[2];
    const bx2 = s.B[0], by2 = s.B[1], bz2 = s.B[2];
    s.N[0] = nx * c + bx2 * sn;
    s.N[1] = ny * c + by2 * sn;
    s.N[2] = nz * c + bz2 * sn;
    s.B[0] = bx2 * c - nx * sn;
    s.B[1] = by2 * c - ny * sn;
    s.B[2] = bz2 * c - nz * sn;
  }
}

function tubeAt(spec, v) {
  // 根稍细、中段饱满、尖端再收，圆管而不是等粗塑料棍
  const belly = 0.78 + 0.22 * Math.sin(Math.PI * Math.pow(Math.min(1, v / 0.82), 0.9));
  const taper = spec.kind === 'tail'
    ? 1 - 0.48 * smooth(0.08, 1, v)
    : 1 - 0.22 * smooth(0.72, 1, v);
  return { rad: Math.max(0.055, spec.tubeR * belly * taper), sweep: spec.sweep };
}

function petalGeo(spec, seg, paint) {
  const cl = bakeCurve(spec);
  const nu = Math.max(6, Math.round(spec.nu * seg));
  const nv = Math.max(8, Math.round(spec.nv * seg));
  const s = {
    a: [0, 0, 0], b: [0, 0, 0], p: [0, 0, 0],
    N: [0, 0, 0], B: [0, 1, 0],
  };
  return paramSurface((u, v, o) => {
    const { rad, sweep } = tubeAt(spec, v);
    const ang = (u - 0.5) * sweep;
    const across = Math.sin(ang) * rad;
    const lift = Math.cos(ang) * rad;
    frameAt(cl, v, s, spec.roll || 0);
    o.set(
      s.p[0] + s.B[0] * across + s.N[0] * lift,
      s.p[1] + s.B[1] * across + s.N[1] * lift,
      s.p[2] + s.B[2] * across + s.N[2] * lift,
    );
  }, nu, nv, {
    thickness: spec.thick,
    color: (u, v, back) => {
      const c = paint(u, v, back, spec.tone);
      return c.map(x => (x > 1 ? x : x * spec.tone));
    },
  });
}

function paintWhite(u, v, back) {
  const edge = Math.abs(u - 0.5) * 2;
  const groove = Math.pow(edge, 1.15);
  const tip = Math.pow(v, 0.85);
  // 瓣根淡黄绿，管缝更暗，受光的圆背接近白
  const base = [0.74, 0.84, 0.58];
  const lit = [0.97, 0.98, 0.94];
  const slit = [0.52, 0.6, 0.4];
  let c = base.map((s, i) => s * (1 - tip) + lit[i] * tip);
  c = c.map((x, i) => x * (1 - 0.62 * groove) + slit[i] * 0.62 * groove);
  const rib = 0.84 + 0.16 * (0.5 + 0.5 * Math.cos((u - 0.5) * Math.PI * 2));
  c = c.map(x => x * rib);
  if (back) c = [c[0] * 0.8, c[1] * 0.84, c[2] * 0.7];
  return paleColor(c, tip * (1 - groove) * 0.05);
}

function paintPink(u, v, back) {
  const edge = Math.abs(u - 0.5) * 2;
  const groove = Math.pow(edge, 1.1);
  const tip = Math.pow(v, 1.05);
  // 瓣根浅粉，瓣尖偏品红，管缝压暗
  const pale = [1, 0.93, 0.96];
  const deep = [0.7, 0.26, 0.48];
  let c = pale.map((s, i) => s * (1 - tip) + deep[i] * tip);
  c = c.map(x => x * (1 - 0.38 * groove));
  const rib = 0.86 + 0.14 * (0.5 + 0.5 * Math.cos((u - 0.5) * Math.PI * 2));
  c = c.map(x => x * rib);
  if (back) c = c.map(x => x * 0.86);
  return paleColor(c, (1 - tip) * (1 - groove) * 0.12);
}

const geoCache = new Map();
const cached = (key, fn) => geoCache.get(key) || geoCache.set(key, fn()).get(key);

function mumLeaf() {
  return cached('mum-leaf', () => paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2;
    const env = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.78)), 0.85);
    // 羽状深裂：裂片之间几乎收到中脉
    const lobe = Math.pow(Math.max(0, Math.sin(v * Math.PI * 4.6)), 0.62);
    const teeth = 1 - 0.07 * Math.abs(Math.sin(v * Math.PI * 22)) * smooth(0.08, 0.2, v);
    const w = env * (0.12 + 0.88 * lobe) * teeth * (v < 0.07 ? v / 0.07 : 1);
    const len = 11.2;
    const wid = 8.4;
    const x = s * wid * 0.5 * w;
    const y = v * len;
    const z = -Math.abs(s) * w * 0.85 - 0.22 * v * v * len + 0.35 * Math.sin(s * Math.PI) * lobe;
    o.set(x, y, z);
  }, 12, 28, {
    thickness: 0.06,
    color: (u, v, back) => {
      const mid = 1 - Math.min(1, Math.abs(u - 0.5) * 4.5);
      const k = 0.78 + 0.22 * (1 - v);
      const c = [0.55 * k + 0.1 * mid, 0.82 * k, 0.42 * k];
      return back ? c.map(x => Math.min(1, x * 0.88 + 0.06)) : c;
    },
  }));
}

function bractGeo(seg) {
  const nu = Math.max(3, Math.round(4 * seg));
  const nv = Math.max(4, Math.round(7 * seg));
  return cached(`bract-${nu}-${nv}`, () => paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2;
    const w = Math.sin(Math.PI * Math.pow(v, 0.85)) ** 0.65;
    o.set(s * 0.32 * w, v * 1.85, -0.62 * v * v);
  }, nu, nv, { thickness: 0.04, color: () => [0.7, 0.86, 0.52] }));
}

function discGeo(seg) {
  const nu = Math.max(8, Math.round(12 * seg));
  const nv = Math.max(4, Math.round(6 * seg));
  return cached(`disc-${nu}-${nv}`, () => paramSurface((u, v, o) => {
    const th = u * Math.PI * 2;
    const polar = v * Math.PI * 0.5;
    const wob = 1 + 0.16 * Math.sin(th * 9) * Math.sin(polar * 7);
    const r = DISC_R * wob;
    o.set(r * Math.sin(polar) * Math.cos(th), r * Math.cos(polar) + 0.22, r * Math.sin(polar) * Math.sin(th));
  }, nu, nv, {
    thickness: 0.06,
    color: (u, v, back) => {
      const n = 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(u * Math.PI * 18) * Math.cos(v * Math.PI * 7));
      return back ? [n * 0.8, n * 0.8, n * 0.7] : [n, n * 0.98, n * 0.9];
    },
  }));
}

const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f7a38, roughness: 0.62, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e4624, roughness: 0.58, vertexColors: true });
leafMat.userData.part = 'leaf';
applyOrganMaps(leafMat, 'leaf', 0.55);

const VARIANT = {
  ruiyundian_white: {
    silk: true, disc: 0xb4d24e, leaves: 6,
    rough: 0.55, sheen: 0.32, sheenRough: 0.55, backlight: 0.24, emissive: 0.012, normal: 0.32,
    paint: paintWhite,
  },
  ruiyundian_pink: {
    silk: false, disc: 0xe6b03a, leaves: 6,
    rough: 0.48, sheen: 0.16, sheenRough: 0.58, backlight: 0.22, emissive: 0.015, normal: 0.34,
    paint: paintPink,
  },
};

function buildRuiyundian(type, length, random, color, detail) {
  const variant = VARIANT[type];
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = length || 70;
  const B = new Builder();
  const stem = new THREE.CatmullRomCurve3([
    V3(0, -0.4, 0),
    V3(0.12, L * 0.34, -0.08),
    V3(-0.1, L * 0.67, 0.09),
    V3(0, L, 0),
  ], false, 'centripetal');
  B.add(taperTube(stem, (t) => 0.36 - 0.1 * t, 36, 8, {
    color: (t) => {
      const k = 0.8 + 0.2 * t;
      return [k * 0.9, k, k * 0.74];
    },
  }), stemMat);
  const neck = stem.getPointAt(1);
  const place = new THREE.Matrix4().makeTranslation(neck.x, neck.y, neck.z);
  const hex = color || '#ffffff';
  const petalMat = new THREE.MeshPhysicalMaterial({
    color: hex,
    vertexColors: true,
    roughness: variant.rough,
    sheen: variant.sheen,
    sheenRoughness: variant.sheenRough,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color(0xffffff), variant.silk ? 0.62 : 0.4),
    emissive: new THREE.Color(hex),
    emissiveIntensity: variant.emissive,
  });
  petalMat.userData.role = 'petal';
  applyOrganMaps(petalMat, 'petal', variant.normal);
  addBacklight(petalMat, variant.backlight);
  addPaleMix(petalMat);

  const discMat = new THREE.MeshStandardMaterial({
    color: variant.disc, roughness: 0.72, vertexColors: true,
  });
  discMat.userData.keepColor = true;
  discMat.userData.part = 'disc';
  const bractMat = new THREE.MeshStandardMaterial({
    color: 0x4e7c3a, roughness: 0.6, vertexColors: true,
  });
  bractMat.userData.keepColor = true;
  bractMat.userData.part = 'bract';

  const list = specsOf((random() * 1e9) | 0);
  let longPetals = 0;
  for (const spec of list) {
    if (spec.long) longPetals++;
    B.add(petalGeo(spec, ps, variant.paint), petalMat, place);
  }
  B.add(discGeo(ps), discMat, place);
  const knob = new THREE.SphereGeometry(0.62, 10, 8);
  knob.translate(0, 0.02, 0);
  B.add(knob, bractMat, place);
  const bract = bractGeo(ps);
  const bractN = 12;
  for (let i = 0; i < bractN; i++) {
    const yaw = (i / bractN) * Math.PI * 2 + 0.17;
    B.add(bract, bractMat, matYawPitch(neck.clone().add(V3(0, 0.02, 0)), yaw, 2.02 + (i % 2) * 0.12, 0, 0.82 + (i % 3) * 0.08));
  }

  const leafN = variant.leaves ? Math.max(0, Math.round(variant.leaves * ls)) : 0;
  const leaf = mumLeaf();
  // 花头下先 2 片小叶，再往下 4 片羽状深裂叶，互生。距离是离花头的厘米数。
  const leafPlace = [
    { gap: 3.2, scale: 0.4 },
    { gap: 6.4, scale: 0.48 },
    { gap: 15, scale: 1.02 },
    { gap: 26, scale: 1.08 },
    { gap: 37, scale: 0.94 },
    { gap: 48, scale: 0.84 },
  ];
  let topLeafGap = 0;
  for (let i = 0; i < leafN; i++) {
    const slot = leafPlace[i];
    const t = Math.min(0.96, Math.max(0.1, 1 - (slot.gap - 0.72) / L));
    const yaw = i * Math.PI + i * 0.42;
    const p = stem.getPointAt(t);
    if (i === 0) topLeafGap = neck.y + 0.72 - p.y;
    B.add(leaf, leafMat, matYawPitch(p, yaw, 1.15 + (i % 2) * 0.14, (i % 2 ? 0.2 : -0.14), slot.scale));
  }

  return {
    B,
    head: neck.clone().add(V3(0, 0.72, 0)),
    headR: HEAD_R,
    stemR: 0.36,
    stemMat,
    accent: [petalMat, discMat, bractMat],
    smallMats: [leafMat, bractMat],
    stats: { petals: list.length, leaves: leafN, bracts: bractN, longPetals, droop: list.droop, topLeafGap },
  };
}

const NOTE_WHITE = '单头大菊「瑞云殿」，匙管瓣，花径约 18–20 cm。花心黄绿，瓣根淡黄绿，管缝有阴影。茎直立，花头下有小叶，往下有羽状深裂叶。上市季节、瓶插天数、处理要点、价格：待确认。';
const NOTE_PINK = '单头大菊「瑞云殿」，匙管瓣，花径约 18–20 cm。浅粉花瓣瓣尖偏品红、瓣根更浅，花心黄色。茎直立，花头下有小叶，往下有羽状深裂叶。上市季节、瓶插天数、处理要点、价格：待确认。';

export const RUIYUNDIAN = {
  ruiyundian_white: {
    name: '瑞云殿（白）',
    tag: '精细建模',
    en: "Chrysanthemum 'Ruiyun Dian' white · spoon-tube · true 3D",
    cat: 'main',
    defLen: 70,
    colors: ['#fbfaf7'],
    colorNames: ['白'],
    sample3d: true,
    note: NOTE_WHITE,
  },
  ruiyundian_pink: {
    name: '瑞云殿（粉）',
    tag: '精细建模',
    en: "Chrysanthemum 'Ruiyun Dian' pink · spoon-tube · true 3D",
    cat: 'main',
    defLen: 70,
    colors: ['#f7c5dc'],
    colorNames: ['粉'],
    sample3d: true,
    note: NOTE_PINK,
  },
};

export function buildRuiyundianPlant(type, length, seed, color, detail) {
  const def = RUIYUNDIAN[type];
  const built = buildRuiyundian(type, length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = built.B.build();
  g.userData = {
    head: built.head,
    headR: built.headR,
    stemR: built.stemR,
    stemMat: built.stemMat,
    accent: built.accent,
    type,
    stats: built.stats,
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && built.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}

// 瑞云殿：单头大菊，匙管瓣。白、粉两个 id，不覆盖小菊 / 乒乓菊 / 扫描菊。
// 1 unit = 1 cm。花径约 16–18 cm；内层瓣向心抱合成杯，露出小花心；外层长瓣下垂，瓣尖钩或螺旋。
// 花瓣形状各不相同，按材质合并成少量网格；段数跟 modelDetail().petalScale，叶数跟 leafScale。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const HEAD_R = 9;
const DISC_R = 0.92;

function h01(n) {
  let x = Math.imul(n | 0, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}
const mix = (ab, t) => ab[0] + (ab[1] - ab[0]) * t;

// 四层：眼圈（抱住花心）、穹顶、肩、下垂。n 是高档瓣数；段数另乘 petalScale。
const LAYERS = [
  {
    name: 'eye', n: 26,
    reach: [1.6, 2.6], rise: [1.4, 2.2], drop: [0.1, 0.45],
    riseAt: 0.78, dropAt: 0.7, dropPow: 1.2, reachPow: 0.8, flare: [0, 0.06],
    half: [0.32, 0.46], cup0: 1.4, cup1: 0.9,
    turns: [1.05, 1.7], curl0: 0.46, curlR: [0.5, 0.85], plane: [0.12, 0.45], curlUp: [0.7, 1.15],
    yaw: 0.42, rho0: [0.95, 1.1], y0: 0.28,
    nu: 6, nv: 16, samples: 44, thick: 0.07, wave: 0.03,
  },
  {
    name: 'dome', n: 32,
    reach: [3.3, 5.0], rise: [2.0, 3.0], drop: [0.35, 1.4],
    riseAt: 0.6, dropAt: 0.52, dropPow: 1.1, reachPow: 0.7, flare: [0, 0.16],
    half: [0.42, 0.58], cup0: 1.25, cup1: 0.5,
    turns: [0.85, 1.55], curl0: 0.52, curlR: [0.6, 1.05], plane: [0.35, 0.8], curlUp: [0.25, 0.7],
    yaw: 0.18, rho0: [1.02, 1.16], y0: 0.16,
    nu: 6, nv: 18, samples: 48, thick: 0.066, wave: 0.04,
  },
  {
    name: 'shoulder', n: 18,
    reach: [5.2, 6.5], rise: [1.15, 2.0], drop: [2.6, 5.4],
    riseAt: 0.38, dropAt: 0.28, dropPow: 1.05, reachPow: 0.58, flare: [0.1, 0.4],
    half: [0.48, 0.68], cup0: 1.12, cup1: 0.38,
    turns: [0.8, 1.55], curl0: 0.54, curlR: [0.85, 1.35], plane: [0.45, 0.92], curlUp: [-0.05, 0.4],
    yaw: 0.1, rho0: [1.06, 1.16], y0: 0.08,
    nu: 6, nv: 24, samples: 56, thick: 0.06, wave: 0.05,
  },
  {
    name: 'cascade', n: 16,
    reach: [5.0, 6.2], rise: [0.7, 1.35], drop: [6.5, 10.5],
    riseAt: 0.28, dropAt: 0.2, dropPow: 1.02, reachPow: 0.52, flare: [0.25, 0.7],
    half: [0.5, 0.72], cup0: 1.02, cup1: 0.3,
    turns: [1.0, 1.75], curl0: 0.5, curlR: [1.05, 1.65], plane: [0.55, 0.98], curlUp: [-0.15, 0.35],
    yaw: 0.06, rho0: [1.08, 1.18], y0: 0.05,
    nu: 6, nv: 36, samples: 80, thick: 0.058, wave: 0.05,
    // 少数特别长，垂到花头下方很远，瓣尖多绕一圈
    longDrop: [13.5, 17.5], longTurns: [1.55, 2.25], longAt: 0.72,
  },
];

function specsOf(seed) {
  const specs = [];
  let i = 0;
  for (const layer of LAYERS) {
    for (let k = 0; k < layer.n; k++, i++) {
      const a = h01(i * 17 + 3 + (seed % 997) * 13);
      const b = h01(i * 29 + 7 + (seed % 991) * 3);
      const c = h01(i * 41 + 11);
      const spin = a < 0.5 ? 1 : -1;
      const long = layer.longDrop && c > layer.longAt;
      specs.push({
        layer: layer.name,
        long,
        phi: i * GOLDEN + (a - 0.5) * 0.22,
        reach: mix(layer.reach, b),
        rise: mix(layer.rise, a),
        drop: long ? mix(layer.longDrop, b) : mix(layer.drop, c),
        riseAt: layer.riseAt,
        dropAt: layer.dropAt,
        dropPow: layer.dropPow,
        reachPow: layer.reachPow,
        flare: mix(layer.flare, a),
        half: mix(layer.half, c),
        cup0: layer.cup0,
        cup1: layer.cup1,
        turns: spin * (long ? mix(layer.longTurns, a) : mix(layer.turns, b)),
        curl0: layer.curl0,
        curlR: long ? mix(layer.curlR, b) + 0.08 : mix(layer.curlR, c),
        plane: mix(layer.plane, a),
        curlUp: mix(layer.curlUp, b),
        yaw: spin * layer.yaw * (0.45 + a),
        rho0: mix(layer.rho0, c),
        y0: layer.y0,
        nu: layer.nu,
        nv: layer.nv,
        samples: layer.samples,
        thick: layer.thick,
        wave: layer.wave,
        phase: b * Math.PI * 2,
        roll0: (c - 0.5) * 0.45,
        rollGain: 0.16,
        rollCurl: 0.42,
      });
    }
  }
  return specs;
}

function axisPoint(t, spec) {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  const grow = Math.sin(Math.PI * 0.5 * Math.pow(u, spec.reachPow));
  const arch = Math.sin(Math.PI * Math.min(1, u / spec.riseAt));
  const fallT = Math.max(0, (u - spec.dropAt) / (1 - spec.dropAt));
  const fall = Math.pow(fallT, spec.dropPow);
  const rho = spec.rho0 + spec.reach * grow + spec.flare * fall;
  const y = spec.y0 + spec.rise * arch - spec.drop * fall;
  const theta = spec.phi + spec.yaw * u + spec.wave * Math.sin(Math.PI * 2 * u + spec.phase);
  return { rho, y, theta };
}

function bakeCurve(spec) {
  const S = spec.samples;
  const px = new Float32Array(S + 1);
  const py = new Float32Array(S + 1);
  const pz = new Float32Array(S + 1);
  for (let i = 0; i <= S; i++) {
    const t = i / S;
    const a = axisPoint(t, spec);
    let x = a.rho * Math.cos(a.theta);
    let y = a.y;
    let z = a.rho * Math.sin(a.theta);
    if (t > spec.curl0 && spec.turns) {
      const u = (t - spec.curl0) / (1 - spec.curl0);
      const ang = spec.turns * Math.PI * 2 * Math.pow(u, 0.9);
      const rad = spec.curlR * Math.min(1, u / 0.16);
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const ox = Math.cos(a.theta);
      const oz = Math.sin(a.theta);
      const sx = -oz;
      const sz = ox;
      const p = spec.plane;
      // 垂直面里的蕨卷（fiddlehead）和水平面里的螺旋按 plane 混合
      const fy = rad * (1 - c) * spec.curlUp;
      x += (1 - p) * (ox * rad * s) + p * (sx * rad * s + ox * rad * (1 - c) * 0.35);
      y += (1 - p) * fy + p * (rad * (1 - c) * 0.08);
      z += (1 - p) * (oz * rad * s) + p * (sz * rad * s + oz * rad * (1 - c) * 0.35);
    }
    px[i] = x;
    py[i] = y;
    pz[i] = z;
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

function frameAt(cl, t, roll, s) {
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
  const wr = ty * ty;
  let ix = hx * wr, iy = 1 - wr, iz = hz * wr;
  const il = Math.hypot(ix, iy, iz) || 1;
  ix /= il; iy /= il; iz /= il;
  let bx = ty * iz - tz * iy;
  let by = tz * ix - tx * iz;
  let bz = tx * iy - ty * ix;
  let bl = Math.hypot(bx, by, bz);
  if (bl < 1e-5) { bx = 1; by = 0; bz = 0; bl = 1; }
  bx /= bl; by /= bl; bz /= bl;
  let nx = by * tz - bz * ty;
  let ny = bz * tx - bx * tz;
  let nz = bx * ty - by * tx;
  if (nx * ix + ny * iy + nz * iz < 0) {
    nx = -nx; ny = -ny; nz = -nz;
    bx = -bx; by = -by; bz = -bz;
  }
  if (roll) {
    const c = Math.cos(roll), sn = Math.sin(roll);
    const nx2 = nx * c + bx * sn;
    const ny2 = ny * c + by * sn;
    const nz2 = nz * c + bz * sn;
    const bx2 = bx * c - nx * sn;
    const by2 = by * c - ny * sn;
    const bz2 = bz * c - nz * sn;
    nx = nx2; ny = ny2; nz = nz2;
    bx = bx2; by = by2; bz = bz2;
  }
  s.N[0] = nx; s.N[1] = ny; s.N[2] = nz;
  s.B[0] = bx; s.B[1] = by; s.B[2] = bz;
}

function gutter(spec, v) {
  const open = smooth(0.04, 0.32, v);
  // 基部收成管，中段展开成浅槽飘带；尖端保持宽度，卷进钩或螺旋，不收成针尖
  const half = spec.half * (0.46 + 0.54 * smooth(0.02, 0.2, v)) * (1 - 0.06 * smooth(0.92, 1, v));
  const cup = spec.cup0 + (spec.cup1 - spec.cup0) * open;
  return { half: Math.max(0.12, half), cup };
}

function petalGeo(spec, seg, paint) {
  const cl = bakeCurve(spec);
  const nu = Math.max(4, Math.round(spec.nu * seg));
  const nv = Math.max(6, Math.round(spec.nv * seg));
  const s = {
    a: [0, 0, 0], b: [0, 0, 0], p: [0, 0, 0],
    N: [0, 0, 0], B: [0, 1, 0],
  };
  return paramSurface((u, v, o) => {
    const { half, cup } = gutter(spec, v);
    const arc = Math.min(2.05, Math.max(0.18, cup));
    const rad = half / Math.sin(arc);
    const ang = (u - 0.5) * 2 * arc;
    const across = Math.sin(ang) * rad;
    const lift = (1 - Math.cos(ang)) * rad;
    const curlU = v > spec.curl0 ? (v - spec.curl0) / (1 - spec.curl0) : 0;
    const roll = spec.roll0 + spec.rollGain * v + curlU * spec.turns * spec.rollCurl;
    frameAt(cl, v, roll, s);
    o.set(
      s.p[0] + s.B[0] * across + s.N[0] * lift,
      s.p[1] + s.B[1] * across + s.N[1] * lift,
      s.p[2] + s.B[2] * across + s.N[2] * lift,
    );
  }, nu, nv, {
    thickness: spec.thick,
    color: (u, v, back) => paint(u, v, back),
  });
}

function paintWhite(u, v, back) {
  const edge = Math.abs(u - 0.5) * 2;
  if (back) return [0.94, 0.95, 0.96];
  const k = 0.975 + 0.025 * v;
  return paleColor([k, k, Math.min(1, k * 1.01)], 0.06 + 0.12 * edge * v);
}

function paintPink(u, v, back) {
  const edge = Math.abs(u - 0.5) * 2;
  const tip = Math.pow(v, 1.25);
  // 瓣根接近白，瓣尖略深；乘到浅粉材质上仍是浅粉
  const deep = [0.84, 0.68, 0.76];
  const pale = [1, 0.98, 0.99];
  const c = [0, 1, 2].map(i => pale[i] * (1 - tip) + deep[i] * tip);
  const edged = c.map(x => x * (1 - 0.06 * edge * tip));
  if (back) return edged.map(x => Math.min(1, x * 0.9));
  return paleColor(edged, (1 - tip) * 0.48);
}

const geoCache = new Map();
const cached = (key, fn) => geoCache.get(key) || geoCache.set(key, fn()).get(key);

function mumLeaf() {
  return cached('mum-leaf', () => paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2;
    const env = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.82)), 0.9);
    const lobes = 0.62 + 0.38 * (0.5 + 0.5 * Math.cos(v * Math.PI * 5.2));
    const teeth = 1 - 0.045 * Math.abs(Math.sin(v * Math.PI * 16)) * smooth(0.12, 0.28, v);
    const w = env * (0.7 + 0.3 * lobes) * teeth * (v < 0.12 ? v / 0.12 : 1);
    const len = 7.2;
    const wid = 4.4;
    const x = s * wid * 0.5 * w;
    const y = (v < 0.12 ? v * 0.35 : 0.12 * 0.35 + (v - 0.12) * len);
    const z = -Math.abs(x) * 0.16 - 0.18 * v * v * len + 0.12 * s * s * w;
    o.set(x, y, z);
  }, 8, 18, {
    thickness: 0.045,
    color: (u, v, back) => {
      const mid = 1 - Math.min(1, Math.abs(u - 0.5) * 5);
      const k = 0.82 + 0.18 * (1 - v);
      const c = [0.62 * k + 0.08 * mid, 0.86 * k, 0.5 * k];
      return back ? c.map(x => Math.min(1, x * 0.9 + 0.08)) : c;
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
applyOrganMaps(leafMat, 'leaf', 0.55);

const VARIANT = {
  ruiyundian_white: {
    silk: true, disc: 0xb4d24e, leaves: 0,
    rough: 0.3, sheen: 0.74, sheenRough: 0.3, backlight: 0.4, emissive: 0.045, normal: 0.12,
    paint: paintWhite,
  },
  ruiyundian_pink: {
    silk: false, disc: 0xe6b03a, leaves: 4,
    rough: 0.46, sheen: 0.34, sheenRough: 0.48, backlight: 0.28, emissive: 0.03, normal: 0.22,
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

  const leafN = variant.leaves ? Math.max(1, Math.round(variant.leaves * ls)) : 0;
  const leaf = mumLeaf();
  const leafAt = [0.52, 0.64, 0.75, 0.84];
  for (let i = 0; i < leafN; i++) {
    const t = leafAt[i];
    const yaw = i * 1.7 + 0.4;
    const p = stem.getPointAt(t);
    B.add(leaf, leafMat, matYawPitch(p, yaw, 1.12 + (i % 2) * 0.16, (i - 1.5) * 0.15, 0.92 + (i % 2) * 0.12));
  }

  return {
    B,
    head: neck.clone().add(V3(0, 0.72, 0)),
    headR: HEAD_R,
    stemR: 0.36,
    stemMat,
    accent: [petalMat, discMat, bractMat],
    smallMats: [leafMat, bractMat],
    stats: { petals: list.length, leaves: leafN, bracts: bractN, longPetals },
  };
}

const NOTE_WHITE = '单头大菊「瑞云殿」，匙管瓣，花径约 15–20 cm。花心黄绿，茎直立、不带叶。上市季节、瓶插天数、处理要点、价格：待确认。';
const NOTE_PINK = '单头大菊「瑞云殿」，匙管瓣，花径约 15–20 cm。浅粉花瓣瓣尖略深、瓣根略浅，花心黄色，茎上有深绿羽状浅裂叶。上市季节、瓶插天数、处理要点、价格：待确认。';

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

// 瑞云殿：单头大菊，匙管瓣。白、粉两个 id，不覆盖小菊 / 乒乓菊 / 扫描菊。
// 1 unit = 1 cm。花头是半球：中上部是圆管 / C 形管，瓣尖收成小圈或钩；只有外圈约 10 片长瓣下垂。
// 花瓣按材质合并；段数跟 modelDetail().petalScale，叶数跟 leafScale。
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

// 三层拱成半球，最外只留约 10 片下垂。sweep 是管壁张角（弧度），5 左右是圆管或深 C。
const LAYERS = [
  {
    name: 'eye', n: 18, kind: 'arch',
    len: [2.6, 3.6], a0: [0.18, 0.32], a1: [0.62, 0.82],
    rho0: [1.35, 1.6], y0: 0.18,
    tube: [0.28, 0.38], sweep: [5.35, 5.75],
    turns: [0.7, 1.05], curl0: 0.64, curlR: [0.42, 0.62],
    hookUp: [0.85, 1], hookIn: [0.05, 0.2], hookSide: [-0.25, 0.25],
    nu: 8, nv: 14, samples: 40, thick: 0.075,
  },
  {
    name: 'dome', n: 34, kind: 'arch',
    len: [5.2, 7.2], a0: [0.12, 0.28], a1: [0.92, 1.18],
    rho0: [1.4, 1.7], y0: 0.22,
    tube: [0.34, 0.48], sweep: [5.15, 5.65],
    turns: [0.82, 1.15], curl0: 0.6, curlR: [0.55, 0.88],
    hookUp: [0.62, 0.95], hookIn: [0.05, 0.25], hookSide: [-0.85, 0.85],
    nu: 8, nv: 18, samples: 48, thick: 0.07,
  },
  {
    name: 'mantle', n: 20, kind: 'arch',
    len: [6.8, 8.4], a0: [0.28, 0.48], a1: [1.12, 1.38],
    rho0: [1.45, 1.75], y0: 0.12,
    tube: [0.36, 0.5], sweep: [5.0, 5.5],
    turns: [0.7, 1.05], curl0: 0.62, curlR: [0.5, 0.78],
    hookUp: [0.4, 0.8], hookIn: [0.1, 0.35], hookSide: [-0.6, 0.6],
    nu: 8, nv: 20, samples: 52, thick: 0.065,
  },
  {
    name: 'tail', n: 10, kind: 'tail',
    reach: [6.6, 8.0], rise: [1.6, 2.6], drop: [8.5, 13],
    longDrop: [15.5, 19], longAt: 0.6,
    rho0: [1.35, 1.6], y0: 0.08,
    tube: [0.34, 0.46], sweep: [5.05, 5.55],
    turns: [0.55, 0.85], curl0: 0.86, curlR: [0.4, 0.62],
    hookUp: [0.25, 0.55], hookIn: [0.75, 1], hookSide: [-0.2, 0.2],
    nu: 8, nv: 26, samples: 64, thick: 0.06,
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
      specs.push({
        layer: layer.name,
        kind: layer.kind,
        long,
        droop: layer.kind === 'tail',
        phi: i * GOLDEN + (a - 0.5) * 0.18,
        len: layer.len ? mix(layer.len, b) : 0,
        a0: layer.a0 ? mix(layer.a0, a) : 0,
        a1: layer.a1 ? mix(layer.a1, c) : 0,
        reach: layer.reach ? mix(layer.reach, b) : 0,
        rise: layer.rise ? mix(layer.rise, a) : 0,
        drop: long ? mix(layer.longDrop, b) : (layer.drop ? mix(layer.drop, c) : 0),
        rho0: mix(layer.rho0, c),
        y0: layer.y0,
        tubeR: mix(layer.tube, a),
        sweep: mix(layer.sweep, c),
        turns: mix(layer.turns, b),
        curl0: layer.curl0,
        curlR: mix(layer.curlR, c),
        hookUp: mix(layer.hookUp, a),
        hookIn: mix(layer.hookIn, b),
        hookSide: spin * Math.abs(side),
        yaw: spin * 0.06 * (0.4 + a),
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
    const out = Math.sin(Math.PI * 0.5 * Math.min(1, u / 0.48));
    const rise = Math.sin(Math.PI * Math.min(1, u / 0.36));
    const fall = Math.pow(Math.max(0, (u - 0.34) / 0.66), 1.12);
    return {
      rho: spec.rho0 + spec.reach * out,
      y: spec.y0 + spec.rise * rise - spec.drop * fall,
      theta: spec.phi + spec.yaw * u,
    };
  }
  const grow = Math.pow(u, 0.48);
  const a = spec.a0 + (spec.a1 - spec.a0) * Math.pow(u, 1.25);
  const R = spec.len * grow;
  return {
    rho: spec.rho0 + R * Math.sin(a),
    y: spec.y0 + R * Math.cos(a),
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

function frameAt(cl, t, s) {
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
}

function tubeAt(spec, v) {
  const belly = 0.78 + 0.22 * smooth(0.04, 0.22, v);
  const tip = 1 - 0.08 * smooth(0.9, 1, v);
  return { rad: Math.max(0.16, spec.tubeR * belly * tip), sweep: spec.sweep };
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
    frameAt(cl, v, s);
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
    stats: { petals: list.length, leaves: leafN, bracts: bractN, longPetals, droop: list.droop },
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

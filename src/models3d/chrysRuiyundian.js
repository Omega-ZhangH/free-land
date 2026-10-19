// 瑞云殿：单头大菊，匙管瓣。白、粉两个 id，不覆盖小菊 / 乒乓菊 / 扫描菊。
// 1 unit = 1 cm。中上部管瓣沿半球经线从花心向外上方放射，高度约为花径的一半稍多；
// 瓣尖只收一个整齐的小钩。外圈 20 片细管下垂，绕茎一圈，根粗尖细。
// 花瓣按材质合并；段数跟 modelDetail().petalScale，叶数跟 leafScale。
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

// 同一球面：alpha 是瓣尖的极角（0 在头顶，π/2 在赤道）。越往外 alpha 越大、管越长。
// sweep 是管壁张角（弧度），5 左右是圆管或深 C。H/R 让高度约为花径的 0.55。
const DOME_H = 10.6;
const DOME_R = 8.5;
const LAYERS = [
  {
    name: 'eye', n: 16, kind: 'arch', phase: 0,
    alpha: [0.22, 0.46],
    rho0: [1.2, 1.4], y0: 0.22,
    tube: [0.22, 0.30], sweep: [5.25, 5.6],
    turns: [0.52, 0.68], curl0: 0.86, curlR: [0.30, 0.42],
    hookUp: [0.92, 1], hookIn: [0.02, 0.1], hookSide: [-0.12, 0.12],
    bulge: 0.35, roll: 0.15,
    nu: 7, nv: 16, samples: 36, thick: 0.05,
  },
  {
    name: 'dome', n: 26, kind: 'arch', phase: 0.42,
    alpha: [0.46, 0.92],
    rho0: [1.22, 1.42], y0: 0.2,
    tube: [0.24, 0.34], sweep: [5.15, 5.5],
    turns: [0.5, 0.66], curl0: 0.87, curlR: [0.32, 0.46],
    hookUp: [0.8, 0.98], hookIn: [0.04, 0.14], hookSide: [-0.16, 0.16],
    bulge: 0.55, roll: 0.2,
    nu: 7, nv: 18, samples: 42, thick: 0.048,
  },
  {
    name: 'mantle', n: 22, kind: 'arch', phase: 0.18,
    alpha: [0.92, 1.38],
    rho0: [1.28, 1.5], y0: 0.16,
    tube: [0.22, 0.32], sweep: [5.05, 5.45],
    turns: [0.48, 0.64], curl0: 0.88, curlR: [0.30, 0.44],
    hookUp: [0.45, 0.75], hookIn: [0.12, 0.28], hookSide: [-0.18, 0.18],
    bulge: 0.7, roll: 0.25,
    nu: 7, nv: 20, samples: 46, thick: 0.045,
  },
  {
    name: 'tail', n: 20, kind: 'tail', phase: 0.5,
    reach: [4.8, 7.2], rise: [1.8, 2.8],
    drop: [5.5, 18], longAt: 0.78,
    rho0: [1.7, 2.2], y0: 0.35,
    tube: [0.16, 0.24], sweep: [5.05, 5.45],
    turns: [0.42, 0.62], curl0: 0.9, curlR: [0.22, 0.36],
    hookUp: [0.1, 0.35], hookIn: [0.75, 1], hookSide: [-0.15, 0.15],
    sway: [0.22, 0.48], roll: 0.7,
    nu: 7, nv: 28, samples: 56, thick: 0.035,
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
      const alpha = layer.alpha ? mix(layer.alpha, rank) + (a - 0.5) * 0.04 : 0;
      const rhoTip = layer.kind === 'arch' ? DOME_R * Math.sin(alpha) : 0;
      const yTip = layer.kind === 'arch' ? DOME_H * Math.cos(alpha) : 0;
      specs.push({
        layer: layer.name,
        kind: layer.kind,
        long,
        droop: layer.kind === 'tail',
        phi: ((k + (layer.phase || 0)) / layer.n) * Math.PI * 2 + (b - 0.5) * 0.05,
        rhoTip,
        yTip,
        bulge: layer.bulge || 0,
        reach: layer.reach ? mix(layer.reach, b) : 0,
        rise: layer.rise ? mix(layer.rise, a) : 0,
        drop: layer.drop ? mix(layer.drop, Math.pow(c, 0.85)) : 0,
        sway: spin * (layer.sway ? mix(layer.sway, a) : 0),
        rho0: mix(layer.rho0, c),
        y0: layer.y0,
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
  // 先抬起再张开，瓣尖落在半球面上
  const open = Math.pow(u, 1.08);
  const climb = Math.pow(u, 0.7);
  const bulge = Math.sin(Math.PI * u) * spec.bulge;
  return {
    rho: spec.rho0 + (spec.rhoTip - spec.rho0) * open,
    y: spec.y0 + spec.yTip * climb + bulge,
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
  const belly = spec.kind === 'tail' ? 1 : 0.86 + 0.14 * smooth(0.04, 0.22, v);
  // 下垂瓣从根到尖收到大约一半；半球上的管只在尖端略收
  const taper = spec.kind === 'tail'
    ? 1 - 0.55 * smooth(0.02, 1, v)
    : 1 - 0.16 * smooth(0.78, 1, v);
  return { rad: Math.max(0.07, spec.tubeR * belly * taper), sweep: spec.sweep };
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
    color: (u, v, back) => paint(u, v, back),
  });
}

function paintWhite(u, v, back) {
  const edge = Math.abs(u - 0.5) * 2;
  const tip = Math.pow(v, 1.05);
  // 瓣根和管缝留一点淡黄绿，受光的瓣尖更白，避免整片纯白
  const shade = [0.86, 0.93, 0.78];
  const lit = [0.97, 0.985, 0.95];
  const mixT = tip * (1 - 0.4 * edge);
  let c = shade.map((s, i) => s * (1 - mixT) + lit[i] * mixT);
  if (back) c = [c[0] * 0.88 + 0.04, c[1] * 0.9 + 0.05, c[2] * 0.82];
  return paleColor(c, tip * (1 - edge) * 0.1);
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
    silk: true, disc: 0xb4d24e, leaves: 4,
    rough: 0.38, sheen: 0.62, sheenRough: 0.42, backlight: 0.32, emissive: 0.02, normal: 0.16,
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

  const leafN = variant.leaves ? Math.max(0, Math.round(variant.leaves * ls)) : 0;
  const leaf = mumLeaf();
  // 离花头的距离（cm）。最上一片约 10 cm，互生。
  const leafGap = [10, 20, 31, 43];
  let topLeafGap = 0;
  for (let i = 0; i < leafN; i++) {
    const gap = leafGap[i];
    const t = Math.min(0.94, Math.max(0.12, 1 - (gap - 0.72) / L));
    const yaw = i * Math.PI + i * 0.38;
    const p = stem.getPointAt(t);
    if (i === 0) topLeafGap = neck.y + 0.72 - p.y;
    B.add(leaf, leafMat, matYawPitch(p, yaw, 1.22 + (i % 2) * 0.12, (i % 2 ? 0.18 : -0.12), 0.92 + (i % 3) * 0.08));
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

const NOTE_WHITE = '单头大菊「瑞云殿」，匙管瓣，花径约 15–20 cm。花心黄绿，瓣上带一点淡黄绿阴影。茎直立，有深绿羽状深裂叶。上市季节、瓶插天数、处理要点、价格：待确认。';
const NOTE_PINK = '单头大菊「瑞云殿」，匙管瓣，花径约 15–20 cm。浅粉花瓣瓣尖略深、瓣根略浅，花心黄色，茎上有深绿羽状深裂叶。上市季节、瓶插天数、处理要点、价格：待确认。';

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

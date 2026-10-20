// 真 3D「黄蜘蛛菊」切花（蜘蛛瓣 / 管瓣型单头菊）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态（花市黄蜘蛛菊切花，并对照蓬松、放射的大花头）：
// - 花径约 10–12 cm。花瓣是细长管状瓣，从花心向外放射，不是瑞云殿那种宽匙球。
// - 外圈长、内圈短。末端只微微内卷成小钩（约 60°–100°，钩半径 0.35–0.55 cm），不卷成大螺旋。
// - 花心半开、略收拢：一圈短管瓣抱着绿黄色小花盘，花盘露在正中。
// - 颜色鲜黄，花心偏绿黄。茎直立，只带少量深裂菊叶。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const lerp = (a, b, t) => a + (b - a) * t;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5d8644, roughness: 0.72, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({
  color: 0x3d6b38,
  roughness: 0.62,
  vertexColors: true,
  side: THREE.DoubleSide,
});
applyOrganMaps(leafMat, 'leaf', 0.45);
const centerMat = new THREE.MeshStandardMaterial({ color: 0xc5d24a, roughness: 0.78, vertexColors: true });

const COUNTS = {
  high: { inner: 48, outer: 112, center: 32 },
  medium: { inner: 36, outer: 84, center: 24 },
  low: { inner: 24, outer: 56, center: 16 },
};
const NU = { high: 6, medium: 5, low: 4 };

/**
 * 花瓣中线。a 是与花轴的夹角（0 向上，π/2 水平）。
 * bend > 0 时瓣身向花轴收；curl > 0 时末端向内（减小 a）卷成半径 rad 的小钩。
 * @returns {{ r: Float32Array, y: Float32Array, a: Float32Array, t: Float32Array, w: Float32Array }}
 */
export function petalCenterline(o) {
  const curlLen = Math.min(o.len * 0.4, Math.abs(o.curl) * o.rad);
  const bodyLen = Math.max(0.2, o.len - curlLen);
  const kc = curlLen > 1e-4 ? o.curl / curlLen : 0;
  const M = 120;
  const R = new Float32Array(M + 1);
  const Y = new Float32Array(M + 1);
  const A = new Float32Array(M + 1);
  const T = new Float32Array(M + 1);
  const W = new Float32Array(M + 1);
  R[0] = o.r0;
  Y[0] = o.y0;
  A[0] = o.a0;
  const ds = o.len / M;
  for (let i = 1; i <= M; i++) {
    const s = (i - 0.5) * ds;
    const k = s < bodyLen ? -o.bend : -kc;
    A[i] = A[i - 1] + k * ds;
    const a = (A[i] + A[i - 1]) / 2;
    R[i] = R[i - 1] + Math.sin(a) * ds;
    Y[i] = Y[i - 1] + Math.cos(a) * ds;
    T[i] = T[i - 1] + (s < bodyLen ? 0 : Math.abs(kc) * ds);
    W[i] = W[i - 1] + ds * (1 + 3.2 * Math.abs(k));
  }
  return { r: R, y: Y, a: A, t: T, w: W, len: o.len, curlLen };
}

function rowAt(W, v) {
  const M = W.length - 1;
  const target = v * W[M];
  let lo = 0;
  let hi = M;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (W[mid] < target) lo = mid;
    else hi = mid;
  }
  const t = W[hi] > W[lo] ? (target - W[lo]) / (W[hi] - W[lo]) : 0;
  return [lo, hi, t];
}

/**
 * 一枚细管瓣，直接写在花头局部坐标（花托中心为原点，+Y 为花轴）。
 * 横截面是略扁的椭圆管，留一条细缝，像卷起来的管瓣。
 * o: { phi, r0, y0, a0, len, bend, curl, rad, tube, nu, nv, drift, roll, center }
 */
export function tubePetal(o) {
  const line = petalCenterline(o);
  const cp = Math.cos(o.phi);
  const sp = Math.sin(o.phi);
  const seam = 0.28;
  const surf = (u, v, out) => {
    const [i0, i1, t] = rowAt(line.w, v);
    const r = lerp(line.r[i0], line.r[i1], t);
    const y = lerp(line.y[i0], line.y[i1], t);
    const a = lerp(line.a[i0], line.a[i1], t);
    const tw = lerp(line.t[i0], line.t[i1], t);
    const sl = (i0 + t) / (line.w.length - 1);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tx = sa * cp;
    const ty = ca;
    const tz = sa * sp;
    const nx = -ca * cp;
    const ny = sa;
    const nz = -ca * sp;
    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;
    const lat = (o.drift || 0) * tw;
    const cx = r * cp + bx * lat;
    const cy = y + by * lat;
    const cz = r * sp + bz * lat;
    const env = smooth(0, 0.1, sl) * (1 - 0.72 * smooth(0.86, 1, sl));
    const rx = o.tube * (0.42 + 0.58 * env);
    const ry = rx * 0.78;
    const theta = -Math.PI + seam + u * (TAU - seam * 2) + (o.roll || 0);
    const cth = Math.cos(theta);
    const sth = Math.sin(theta);
    out.set(
      cx + nx * cth * ry + bx * sth * rx,
      cy + ny * cth * ry + by * sth * rx,
      cz + nz * cth * ry + bz * sth * rx,
    );
  };
  return paramSurface(surf, o.nu, o.nv, {
    thickness: 0,
    color: (u, v) => {
      if (o.center) {
        const k = 0.8 + 0.2 * v;
        return [k * (0.82 + 0.18 * v), k, k * (0.78 - 0.2 * v)];
      }
      const k = 0.84 + 0.16 * smooth(0, 0.4, v);
      return [k, k * 0.98, k * 0.9];
    },
  });
}

function centerGeo() {
  const g = new THREE.SphereGeometry(0.72, 16, 8, 0, TAU, 0, Math.PI * 0.55);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const bump = 1 + 0.08 * Math.sin(x * 18) * Math.sin(z * 18);
    p.setXYZ(i, x * bump, y * 0.62 * bump, z * bump);
    const k = 0.78 + 0.22 * Math.max(0, y / 0.72);
    col.set([k * 0.92, k, k * 0.72], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** 深裂菊叶：羽状裂片带钝齿。局部 +Y 为叶尖，+Z 为正面。 */
function leafGeo(len, wid, detail = 1) {
  const n = Math.max(24, Math.round(48 * detail));
  const half = (v) => {
    if (v < 0.18) return 0.07 + 0.05 * (v / 0.18);
    const q = (v - 0.18) / 0.82;
    const env = Math.sin(Math.PI * Math.pow(q, 0.8)) * (1 - 0.2 * q);
    const lobe = Math.pow(Math.abs(Math.sin(Math.PI * 2.5 * q + 0.15)), 0.55);
    const teeth = 0.06 * Math.abs(Math.sin(Math.PI * 9 * q));
    return Math.max(0.06, env * (0.28 + 0.72 * lobe) - teeth * env);
  };
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i <= n; i++) shape.lineTo(half(i / n) * wid, (i / n) * len);
  for (let i = n; i >= 0; i--) shape.lineTo(-half(i / n) * wid, (i / n) * len);
  const g = new THREE.ShapeGeometry(shape, 1);
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const v = y / len;
    const z = -0.18 * len * v * v + 0.1 * (x * x) / wid - 0.04 * Math.exp(-((x / 0.08) ** 2));
    p.setXYZ(i, x, y, z);
    uv.set([x / wid + 0.5, v], i * 2);
    const vein = Math.exp(-((x / 0.06) ** 2));
    const k = 0.78 + 0.22 * v;
    col.set([k * (0.85 + 0.25 * vein), k * (0.95 + 0.1 * vein), k * (0.85 + 0.2 * vein)], i * 3);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function stemCurve(len) {
  // 切花直茎。只留 0.15 cm 以内的起伏，避免完全共线时管状标架翻转。
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const w = 0.15 * Math.sin(Math.PI * t);
    pts.push(V3(w, t * len, w * 0.35));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

function segCount(base, petalScale) {
  return Math.max(4, Math.round(base * petalScale));
}

/** 放射瓣参数。f：0 靠花心 → 1 最外。外圈更长，末端 curl > 0 为内卷小钩。 */
export function rayRecipe(f, random, tier, petalScale = 1) {
  const jitter = (a) => (random() - 0.5) * a;
  const nu = NU[tier] || 6;
  const inner = f < 0.36;
  if (inner) {
    const q = f / 0.36;
    return {
      phi: 0,
      r0: 0.42 + 0.55 * q,
      y0: 0.05 - 0.15 * q,
      a0: 0.12 + 0.34 * q + jitter(0.06),
      len: 3.8 + 1.15 * q + jitter(0.22),
      bend: 0.06 + 0.04 * (1 - q),
      curl: 0.95 + 0.45 * random(),
      rad: 0.32 + 0.06 * q,
      tube: 0.115 + 0.03 * q,
      drift: 0.02,
      roll: random() * TAU,
      nu: Math.max(4, nu - 1),
      nv: segCount(9, petalScale),
      center: false,
    };
  }
  const q = (f - 0.36) / 0.64;
  const a0 = 0.55 + 0.95 * q + jitter(0.1);
  const targetR = 4.95 + 0.85 * q + jitter(0.2);
  const r0 = 0.62 + 0.42 * q;
  const reach = Math.max(0.48, Math.sin(Math.min(Math.max(a0, 0.05), 1.35)));
  return {
    phi: 0,
    r0,
    y0: 0.08 - 0.72 * q,
    a0,
    len: Math.min(7.6, Math.max(4.5, (targetR - r0) / reach)),
    bend: -0.01 * q,
    curl: 1.75 + 0.3 * random(),
    rad: 0.4 + 0.1 * random(),
    tube: 0.145 + 0.04 * random(),
    drift: 0.025,
    roll: random() * TAU,
    nu,
    nv: segCount(12, petalScale),
    center: false,
  };
}

function centerRecipe(i, n, random, tier, petalScale) {
  const f = (i + 0.5) / n;
  const q = Math.sqrt(f);
  return {
    phi: i * GOLDEN,
    r0: 0.22 + 0.78 * q,
    y0: 0.22 - 0.28 * q,
    a0: 0.16 + 0.48 * q + (random() - 0.5) * 0.08,
    len: 1.2 + 1.25 * q + (random() - 0.5) * 0.16,
    bend: 0.1 + 0.06 * (1 - q),
    curl: 0.65 + 0.4 * random(),
    rad: 0.26,
    tube: 0.085 + 0.03 * q,
    drift: 0.012,
    roll: random() * TAU,
    nu: tier === 'low' ? 4 : 5,
    nv: segCount(6, petalScale),
    center: true,
  };
}

function buildSpider(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const counts = COUNTS[tier] || COUNTS.high;
  const B = new Builder();
  const stemLen = Math.max(28, length - 4);
  const stem = stemCurve(stemLen);
  B.add(
    taperTube(stem, (t) => 0.36 - 0.14 * t, Math.max(16, Math.round(28 * ps)), 7, {
      color: (t) => [0.82 + 0.18 * t, 0.9 + 0.1 * t, 0.8 + 0.16 * t],
    }),
    stemMat,
  );

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.42,
    sheen: 0.48,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35),
    clearcoat: 0.18,
    clearcoatRoughness: 0.4,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.035,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.22);
  addBacklight(petalMat, 0.28);

  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  const N = counts.inner + counts.outer;
  let inner = 0;
  let outer = 0;
  let innerLen = 0;
  let outerLen = 0;
  for (let k = 0; k < N; k++) {
    const f = (k + 0.5) / N;
    const o = rayRecipe(f, random, tier, ps);
    o.phi = k * GOLDEN + (random() - 0.5) * 0.06;
    B.add(tubePetal(o), petalMat, H);
    if (f < 0.36) { inner++; innerLen += o.len; }
    else { outer++; outerLen += o.len; }
  }
  let centers = 0;
  for (let i = 0; i < counts.center; i++) {
    const o = centerRecipe(i, counts.center, random, tier, ps);
    B.add(tubePetal(o), centerMat, H);
    centers++;
  }
  B.add(centerGeo(), centerMat, H.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.28, 0)));

  const leafCount = Math.max(2, Math.round(3 * ls));
  const yaw0 = random() * TAU;
  let leaves = 0;
  for (let i = 0; i < leafCount; i++) {
    const t = 0.46 + (0.28 * i) / Math.max(1, leafCount - 1);
    const p = stem.getPointAt(t);
    const up = 1 - i / Math.max(1, leafCount - 1);
    const len = 5.2 + 2.2 * up + random() * 0.4;
    B.add(leafGeo(len, len * 0.42, ls), leafMat, matYawPitch(p, yaw0 + i * Math.PI, 0.95 + 0.15 * random(), 0, 1));
    leaves++;
  }

  return {
    B,
    head: V3(0, 1.6, 0).applyMatrix4(H),
    receptacle: V3(0, 0.2, 0).applyMatrix4(H),
    headR: 5.8,
    stemR: 0.36,
    accent: [petalMat],
    smallMats: [leafMat],
    stats: {
      heads: 1,
      petals: inner + outer,
      inner,
      outer,
      center: centers,
      leaves,
      innerLen: inner ? innerLen / inner : 0,
      outerLen: outer ? outerLen / outer : 0,
    },
  };
}

export const SPIDER_CHRYSANTHEMUM = {
  spider_chrysanthemum: {
    name: '黄蜘蛛菊',
    tag: '精细建模',
    en: 'Yellow spider chrysanthemum · true 3D',
    cat: 'main',
    defLen: 60,
    colors: ['#f6c400', '#ffe14a', '#e6a800'],
    colorNames: ['鲜黄', '亮黄', '金黄'],
    note: '单头黄蜘蛛菊切花，花径约 10–12 cm。细长管状瓣从花心向外放射，外圈长、内圈短，瓣端微微内卷成小钩；花心半开、略收拢，绿黄色。茎直立，只带少量深裂菊叶。',
  },
};

export function buildSpiderChrysanthemumPlant(type, length, seed, color, detail) {
  const def = SPIDER_CHRYSANTHEMUM.spider_chrysanthemum;
  const r = buildSpider(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat,
    centerMat,
    receptacle: r.receptacle,
    accent: r.accent,
    type: 'spider_chrysanthemum',
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    flattened: true,
    heads: [],
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && r.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}

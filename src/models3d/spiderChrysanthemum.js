// 真 3D「黄蜘蛛菊」切花（蜘蛛瓣 / 管瓣型单头菊）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态（对照花市黄蜘蛛菊的俯视）：
// - 花径约 10–12 cm。细长圆管从花心向外放射，瓣与瓣之间留缝，不糊成硬壳。
// - 外圈瓣长约为花径的 40–45%，近水平并略下垂；越往里越短，向内抱住花心。
// - 管身细圆，顶端只微微膨大，不收成尖针，也不卷成钩。
// - 明亮柠檬黄，瓣尖更亮，花心绿黄。茎直立，3–4 片宽卵形、浅裂圆钝的中绿菊叶，叶面平整。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const lerp = (a, b, t) => a + (b - a) * t;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5d8644, roughness: 0.72, vertexColors: true });
const LEAF_COLOR = 0x5ea348;
const leafMat = new THREE.MeshStandardMaterial({
  color: LEAF_COLOR,
  roughness: 0.58,
  vertexColors: true,
  side: THREE.DoubleSide,
});
applyOrganMaps(leafMat, 'leaf', 0.16);
const centerMat = new THREE.MeshStandardMaterial({ color: 0xd6e46a, roughness: 0.7, vertexColors: true });

// 同一条射线上叠 6–8 轮，轮与轮错开长度，射线之间留缝。高档 105 条 × 8 轮 = 840。
const LAYOUT = {
  high: { rays: 105, whorls: 8 },
  medium: { rays: 72, whorls: 6 },
  low: { rays: 48, whorls: 6 },
};
const SEG = {
  high: { nu: 6, nv: 9, center: 48 },
  medium: { nu: 5, nv: 7, center: 28 },
  low: { nu: 4, nv: 5, center: 16 },
};

/**
 * 花瓣中线。a 是与花轴的夹角（0 向上，π/2 水平）。
 * bend > 0 时瓣身向花轴收；curl > 0 时末端减小 a，只是轻微内弯，不卷成钩。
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
  const seam = 0.08;
  const surf = (u, v, out) => {
    const [i0, i1, t] = rowAt(line.w, v);
    const r = lerp(line.r[i0], line.r[i1], t);
    const y = lerp(line.y[i0], line.y[i1], t);
    const a = lerp(line.a[i0], line.a[i1], t);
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
    const lat = (o.drift || 0) * Math.sin(Math.PI * sl);
    const cx = r * cp + bx * lat;
    const cy = y + by * lat;
    const cz = r * sp + bz * lat;
    // 细圆管。末端约两成略膨大，最末端收圆，避免开着的管口，也避免收成针尖。
    const base = smooth(0, 0.05, sl);
    const bulb = smooth(0.82, 0.95, sl);
    const cap = 1 - smooth(0.975, 1, sl);
    const rad = o.tube * (0.75 + 0.25 * base) * (1 + 0.28 * bulb) * (0.5 + 0.5 * cap);
    const rx = rad;
    const ry = rad;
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
        const k = 0.86 + 0.14 * v;
        return [k * 0.9, k, k * 0.62];
      }
      // 瓣身保持柠檬黄，越靠近尖越提白。
      return paleColor([1, 0.98, 0.92], smooth(0.82, 1, v) * 0.1);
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

/** 宽卵形菊叶：浅到中裂的圆钝裂片，叶面平整。局部 +Y 为叶尖，+Z 为正面。 */
function leafGeo(len, wid, detail = 1) {
  const n = Math.max(48, Math.round(96 * detail));
  const half = (v) => {
    if (v < 0.06) return 0.04 + 0.03 * (v / 0.06);
    const q = (v - 0.06) / 0.94;
    const qCap = 0.84;
    const bodyAt = (t) => Math.sin(Math.PI * Math.pow(Math.min(1, t), 0.58) * 0.5);
    const body = q < qCap
      ? bodyAt(q / qCap)
      : bodyAt(1) * Math.sqrt(Math.max(0, 1 - ((q - qCap) / (1 - qCap)) ** 2));
    const lobe = 0.72 + 0.28 * Math.pow(Math.max(0, Math.sin(Math.PI * 3 * q)), 0.42);
    return body * lobe;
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
    p.setXYZ(i, x, y, 0);
    uv.set([x / wid + 0.5, v], i * 2);
    const vein = Math.exp(-((x / (0.08 * wid)) ** 2));
    const k = 0.94 + 0.06 * v;
    col.set([k * (0.92 + 0.08 * vein), k, k * (0.9 + 0.06 * vein)], i * 3);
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

/**
 * 放射瓣参数。f：0 最内轮 → 1 最外轮。
 * bend > 0 瓣身向花轴收（内圈抱住花心）；bend < 0 向外打开并略下垂。
 * curl 只是末端转过的弧度，保持很小，不收成钩。
 * tube 是中段管半径。细圆管，全宽约 2×tube（约 2 mm），顶端另有轻微膨大。
 */
export function rayRecipe(f, random, tier, petalScale = 1, reach = 1) {
  const jitter = (a) => (random() - 0.5) * a;
  const seg = SEG[tier] || SEG.high;
  const q = Math.min(1, Math.max(0, f));
  // 外圈瓣长约 4.8 cm，落在花径 11 cm 的 40–45%。内圈明显更短。
  const len = lerp(1.55, 4.72, Math.pow(q, 1.05)) * reach + jitter(0.04);
  const a0 = lerp(0.5, 1.62, Math.pow(q, 0.82)) + jitter(0.04);
  const bend = lerp(0.18, -0.045, q) + jitter(0.008);
  return {
    phi: 0,
    r0: lerp(0.22, 0.7, q),
    y0: lerp(0.4, -0.5, q),
    a0,
    len,
    bend,
    curl: lerp(0.2, 0.08, q) + jitter(0.03),
    rad: 0.5,
    tube: lerp(0.07, 0.088, q) + jitter(0.003),
    drift: (random() - 0.5) * 0.1,
    roll: random() * TAU,
    nu: seg.nu,
    nv: segCount(seg.nv, petalScale),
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
    len: 0.9 + 1.05 * q + (random() - 0.5) * 0.12,
    bend: 0.14 + 0.05 * (1 - q),
    curl: 0.3 + 0.15 * random(),
    rad: 0.4,
    tube: 0.11 + 0.04 * q,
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
  const layout = LAYOUT[tier] || LAYOUT.high;
  const seg = SEG[tier] || SEG.high;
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
    roughness: 0.38,
    sheen: 0.18,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25),
    clearcoat: 0.04,
    clearcoatRoughness: 0.6,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.16,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.12);
  addBacklight(petalMat, 0.22);
  addPaleMix(petalMat);

  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  let inner = 0;
  let outer = 0;
  let innerLen = 0;
  let outerLen = 0;
  const whorls = layout.whorls;
  const rays = layout.rays;
  const yaw0 = random() * TAU;
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1);
    for (let i = 0; i < rays; i++) {
      const reach = 0.98 + 0.02 * random();
      const fUse = Math.min(0.999, Math.max(0, f + (random() - 0.5) * 0.015));
      const o = rayRecipe(fUse, random, tier, ps, reach);
      o.phi = yaw0 + ((i + 0.5) / rays) * TAU + (random() - 0.5) * 0.018;
      B.add(tubePetal(o), petalMat, H);
      if (f < 0.4) { inner++; innerLen += o.len; }
      else { outer++; outerLen += o.len; }
    }
  }
  let centers = 0;
  for (let i = 0; i < seg.center; i++) {
    const o = centerRecipe(i, seg.center, random, tier, ps);
    B.add(tubePetal(o), centerMat, H);
    centers++;
  }
  B.add(centerGeo(), centerMat, H.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.35, 0)));

  const leafCount = Math.max(3, Math.round(4 * ls));
  const leafYaw = random() * TAU;
  let leaves = 0;
  let leafMin = Infinity;
  let leafMax = 0;
  for (let i = 0; i < leafCount; i++) {
    const t = 0.78 + (0.08 * i) / Math.max(1, leafCount - 1);
    const p = stem.getPointAt(t);
    const len = 6.4 + 1.15 * (i % 2) + random() * 0.3;
    leafMin = Math.min(leafMin, len);
    leafMax = Math.max(leafMax, len);
    // 叶面法线大致水平朝外，叶尖平伸略下垂。pitch 过大时叶面朝上，侧看会变成一条缝。
    const yaw = leafYaw + i * (TAU / leafCount);
    const pitch = 0.46 + 0.14 * random();
    const roll = (i % 2 === 0 ? 1.82 : -1.9) + (random() - 0.5) * 0.16;
    B.add(
      leafGeo(len, len * 0.4, Math.max(ls, 0.75)),
      leafMat,
      matYawPitch(p, yaw, pitch, roll, 1),
    );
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
      whorls,
      leaves,
      leafMin,
      leafMax,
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
    colors: ['#fff200', '#fff7a0', '#ffe20a'],
    colorNames: ['柠檬黄', '浅柠', '亮黄'],
    note: '单头黄蜘蛛菊切花，花径约 10–12 cm。细圆管瓣从花心放射，外圈瓣长约为花径的四成，平展并略下垂，顶端微微膨大；内圈较短，向内抱住绿黄花心。茎直立，3–4 片宽卵形浅裂菊叶。',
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

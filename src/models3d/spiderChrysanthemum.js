// 真 3D「黄蜘蛛菊」切花（宽管瓣 / 匙瓣型单头菊）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态（对照花市黄蜘蛛菊）：
// - 花径约 10–12 cm，侧面是半球穹顶：花头高度约为花径的一半到六成。
// - 瓣是宽的匙状管瓣，瓣宽约为瓣长的 1/7，瓣尖圆钝；瓣数少，相邻的瓣能分开看。
// - 长度、角度、弯曲仍有约 ±20% 的差异，射线错开，不排成同心环。
// - 明亮的柠檬黄到金黄（约 #f5c800）。瓣根只微微偏暖。花心是一团短的、向内合抱的黄绿小匙瓣。
// - 茎直立。3–4 片统一中绿的宽卵形羽状浅裂叶，带叶柄，互生，正反面都受光。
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
  roughness: 0.62,
  metalness: 0,
  vertexColors: true,
  side: THREE.DoubleSide,
});
// 不用叶片法线贴图：背面切线方向会把法线拧向光的反面，侧看会变成一块黑。
const centerMat = new THREE.MeshStandardMaterial({
  color: 0xd2dc58,
  roughness: 0.55,
  metalness: 0,
  vertexColors: true,
  side: THREE.DoubleSide,
});

// 宽匙瓣要能分开看。高档 40 条 × 5 轮 = 200，不到上一版 840 的一半。
const LAYOUT = {
  high: { rays: 40, whorls: 5 },
  medium: { rays: 28, whorls: 4 },
  low: { rays: 18, whorls: 3 },
};
const SEG = {
  high: { nu: 10, nv: 12, center: 36 },
  medium: { nu: 8, nv: 8, center: 24 },
  low: { nu: 6, nv: 6, center: 16 },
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
 * 一枚宽匙瓣，直接写在花头局部坐标（花托中心为原点，+Y 为花轴）。
 * 基部是较窄的管，向外展成扁匙，瓣尖圆钝收口，不收成针。
 * o.width 是匙面全宽。o: { phi, r0, y0, a0, len, bend, curl, rad, tube, width, nu, nv, drift, roll, center }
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
    // 宽轴沿瓣的法线（朝外的那一面），侧看才是宽匙，不是一条棱。
    // 前段就展开，中后段保持全宽，最末端收成圆钝的尖，不收成针。
    const flare = smooth(0.02, 0.38, sl);
    const halfW = lerp(o.tube * 1.4, (o.width || o.tube * 4) * 0.5, flare);
    const halfT = lerp(o.tube, (o.width || o.tube * 4) * 0.22, flare);
    const cap = 1 - smooth(0.94, 1, sl);
    const rx = halfT * (0.72 + 0.28 * cap);
    const ry = halfW * (0.72 + 0.28 * cap);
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
        const k = 0.92 + 0.08 * v;
        return [k * 0.9, k, k * 0.42];
      }
      // 瓣根只微微偏暖，不要压成橙。整瓣保持明亮的金黄。
      const root = 1 - smooth(0.02, 0.4, v);
      return paleColor(
        [1, lerp(0.97, 1, 1 - root), lerp(0.55, 0.72, 1 - root)],
        smooth(0.82, 1, v) * 0.03,
      );
    },
  });
}

/** 宽卵形菊叶：叶柄清楚，羽状浅裂，有一点厚度，正反面法线都朝外。局部 +Y 为叶尖。 */
function leafGeo(len, wid, detail = 1) {
  const n = Math.max(64, Math.round(110 * detail));
  const half = (v) => {
    if (v < 0.18) return 0.1 + 0.03 * (v / 0.18);
    const q = (v - 0.18) / 0.82;
    const env = Math.sin(Math.PI * Math.pow(q, 0.66)) * (1 - 0.05 * q);
    const wave = Math.sin(Math.PI * (0.2 + 2.2 * q));
    const lobe = 0.64 + 0.36 * Math.pow(Math.max(0, wave), 0.4);
    return env * lobe;
  };
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i <= n; i++) shape.lineTo(half(i / n) * wid, (i / n) * len);
  for (let i = n; i >= 0; i--) shape.lineTo(-half(i / n) * wid, (i / n) * len);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -0.05);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.set([0.97, 1, 0.94], i * 3);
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
 * bend > 0 瓣身向花轴收（内圈立起并合抱）；bend < 0 向外打开并下垂。
 * 长度、出射角、弯曲各有约 ±20% 的随机差。width 是匙面全宽，约为瓣长的 1/7。
 */
export function rayRecipe(f, random, tier, petalScale = 1, reach = 1) {
  const vary = (base, frac) => base * (1 + (random() - 0.5) * 2 * frac);
  const seg = SEG[tier] || SEG.high;
  const q = Math.min(1, Math.max(0, f));
  const len0 = lerp(3.85, 4.45, Math.pow(q, 0.75));
  const a00 = lerp(0.15, 1.48, Math.pow(q, 0.92));
  let bend = vary(lerp(0.055, -0.012, q), 0.22);
  if (q > 0.64) bend -= 0.022 + 0.032 * random();
  bend += (random() - 0.5) * 0.07;
  const len = Math.max(1.2, vary(len0, 0.22) * reach);
  return {
    phi: 0,
    r0: lerp(0.42, 0.26, q) * (0.9 + 0.2 * random()),
    y0: lerp(0.15, 0.0, q) + (random() - 0.5) * 0.14,
    a0: Math.min(1.62, Math.max(0.08, vary(a00, 0.2) + (random() - 0.5) * 0.12)),
    len,
    bend,
    curl: Math.max(0.04, vary(lerp(0.22, 0.1, q), 0.2)),
    rad: 0.45,
    tube: Math.max(0.1, len * 0.028),
    width: len / 6.4,
    drift: (random() - 0.5) * 0.18,
    roll: (random() - 0.5) * 0.7,
    nu: seg.nu,
    nv: segCount(seg.nv, petalScale),
    center: false,
  };
}

function centerRecipe(i, n, random, tier, petalScale) {
  const f = (i + 0.5) / n;
  const q = Math.sqrt(f);
  const len = 1.05 + 0.85 * q + (random() - 0.5) * 0.12;
  return {
    phi: i * GOLDEN,
    r0: 0.08 + 0.28 * q,
    y0: 0.35 + 0.15 * (1 - q),
    a0: 0.2 + 0.45 * q + (random() - 0.5) * 0.08,
    len,
    bend: 0.2 + 0.06 * (1 - q),
    curl: 0.35 + 0.12 * random(),
    rad: 0.35,
    tube: 0.1,
    width: 0.36 + 0.08 * q,
    drift: 0.02,
    roll: (random() - 0.5) * 0.5,
    nu: tier === 'low' ? 6 : 8,
    nv: segCount(7, petalScale),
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
    roughness: 0.34,
    metalness: 0,
    sheen: 0.45,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(0xffe98a),
    clearcoat: 0.03,
    clearcoatRoughness: 0.72,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.16,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.14);
  addBacklight(petalMat, 0.36);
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
  const spacing = TAU / rays;
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1);
    // 每轮错开约半个缝，单瓣再抖 ±25% 缝宽，俯视不再是一条条径向梳齿。
    const phase = yaw0 + (w + 0.35) * spacing * 0.53 + random() * spacing * 0.2;
    for (let i = 0; i < rays; i++) {
      const fUse = Math.min(1, Math.max(0, f + (random() - 0.5) * 0.4));
      const o = rayRecipe(fUse, random, tier, ps, 1);
      o.phi = phase + ((i + 0.5) / rays) * TAU + (random() - 0.5) * spacing * 0.5;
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
  const leafCount = Math.max(3, Math.round(4 * ls));
  const leafYaw = random() * TAU;
  let leaves = 0;
  let leafMin = Infinity;
  let leafMax = 0;
  for (let i = 0; i < leafCount; i++) {
    const t = 0.68 + (0.24 * i) / Math.max(1, leafCount - 1);
    const p = stem.getPointAt(t);
    const len = 6.3 + 0.9 * (i % 2) + random() * 0.45;
    leafMin = Math.min(leafMin, len);
    leafMax = Math.max(leafMax, len);
    // 2/5 叶序。叶片斜向外展，并转过约 40°，侧看能见到叶面，不会剩一条棱。
    const yaw = leafYaw + i * TAU * 0.4;
    const pitch = 0.62 + 0.1 * random();
    const roll = (i % 2 === 0 ? 0.95 : -0.95) + (random() - 0.5) * 0.1;
    B.add(
      leafGeo(len, len * 0.5, Math.max(ls, 0.75)),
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
    colors: ['#f5c800', '#ffe566', '#f0c030'],
    colorNames: ['金黄', '柠檬黄', '亮金'],
    note: '单头黄蜘蛛菊切花，花径约 10–12 cm，侧面是半球穹顶。宽匙瓣瓣宽约为瓣长的七分之一，瓣尖圆钝，相邻瓣能分开；内圈立起，外圈下垂。明亮金黄，瓣根只微微偏暖，花心是一团黄绿小匙瓣。茎直立，3–4 片中绿宽卵形羽状浅裂叶，互生。',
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

// 真 3D「黄蜘蛛菊」切花（管状匙瓣单头菊）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态（对照花市黄蜘蛛菊）：
// - 花径约 10–12 cm，侧面是半球穹顶：花头高度约为花径的一半到六成。
// - 瓣是管状匙瓣：横截面是弯的槽，不是平纸条；中线由瓣根向外、向上弯成弧，瓣尖收成圆匙。
// - 各瓣按轮均匀放射，只留很小的角度差，不聚成一束一束。
// - 明亮的柠檬黄到金黄（约 #f5c800）。瓣根只微微偏暖。
// - 花心是两三圈向内合抱的短匙瓣，正中带黄绿，俯视正对花心时能看见。
// - 茎直立。3–4 片同一中绿色的宽卵形叶：主脉、3–5 个圆裂片、叶面微弯，带叶柄。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5d8644, roughness: 0.72, vertexColors: true });
const LEAF_COLOR = 0x4e9a43;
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

// 每轮射线均匀铺开。高档 36 × 5 = 180，相邻瓣能分开，又不聚成束。
const LAYOUT = {
  high: { rays: 36, whorls: 5 },
  medium: { rays: 24, whorls: 4 },
  low: { rays: 16, whorls: 3 },
};
const SEG = {
  high: { nu: 12, nv: 16 },
  medium: { nu: 8, nv: 10 },
  low: { nu: 6, nv: 7 },
};
// 花心：由内到外三圈短匙瓣，正中一圈更绿、更短、更合抱。
const CENTER_RINGS = {
  high: [
    { n: 9, r: 0.05, len: 0.46, a0: 0.42, bend: 0.42, width: 0.2, green: 0.92 },
    { n: 12, r: 0.26, len: 0.74, a0: 0.78, bend: 0.58, width: 0.28, green: 0.62 },
    { n: 14, r: 0.48, len: 1.02, a0: 1.02, bend: 0.4, width: 0.36, green: 0.38 },
  ],
  medium: [
    { n: 7, r: 0.06, len: 0.46, a0: 0.42, bend: 0.42, width: 0.2, green: 0.92 },
    { n: 10, r: 0.32, len: 0.82, a0: 0.9, bend: 0.48, width: 0.3, green: 0.5 },
  ],
  low: [
    { n: 8, r: 0.12, len: 0.6, a0: 0.6, bend: 0.45, width: 0.24, green: 0.7 },
  ],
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
 * 一枚管状匙瓣，直接写在花头局部坐标（花托中心为原点，+Y 为花轴）。
 * 横截面是一段圆弧：基部槽更深，接近细管；向瓣尖展开成匙，平面轮廓收到圆头，不是方切口。
 * 宽轴仍沿瓣的外法线，侧看是宽匙。o.width 是匙面全宽。
 * o: { phi, r0, y0, a0, len, bend, curl, rad, tube, width, nu, nv, drift, roll, center, green }
 */
export function tubePetal(o) {
  const line = petalCenterline(o);
  const cp = Math.cos(o.phi);
  const sp = Math.sin(o.phi);
  const surf = (u, v, out) => {
    const bx = -sp;
    const by = 0;
    const bz = cp;
    // 最后两成改成圆匙帽：中线停住，端面沿切线鼓出半圆，不是齐平的方切口。
    const capStart = 0.8;
    const vUse = Math.min(v, capStart);
    const lat = (o.drift || 0) * Math.sin(Math.PI * vUse);
    const [j0, j1, tv] = rowAt(line.w, vUse);
    const rC = lerp(line.r[j0], line.r[j1], tv);
    const yC = lerp(line.y[j0], line.y[j1], tv);
    const aC = lerp(line.a[j0], line.a[j1], tv);
    const caC = Math.cos(aC);
    const saC = Math.sin(aC);
    const tcx = saC * cp;
    const tcy = caC;
    const tcz = saC * sp;
    const ncx = -caC * cp;
    const ncy = saC;
    const ncz = -caC * sp;
    const flare = smooth(0.05, 0.5, vUse);
    const spoon = 1 + 0.08 * smooth(0.35, 0.72, vUse);
    const chord = lerp((o.tube || 0.12) * 2.3, (o.width || 0.6) * spoon, flare);
    // 深槽：基部接近圆管，瓣尖打开成匙。弓高和瓣宽接近，侧看、俯视都不是一条纸边。
    const span = lerp(4.5, 3.55, flare);
    const rad = chord / (2 * Math.sin(span / 2));
    const polar = v <= capStart ? 0 : ((v - capStart) / (1 - capStart)) * Math.PI * 0.5;
    const shrink = Math.cos(polar);
    const ang = (u - 0.5) * span;
    const across = Math.sin(ang) * rad * shrink;
    // 槽心低于两侧，开口朝外法线（朝上 / 朝外），正对花心时看见匙面。
    const bowl = (Math.cos(span / 2) - Math.cos(ang)) * rad * shrink;
    const fwd = Math.sin(polar) * rad * 0.92;
    const roll = o.roll || 0;
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const da = across * cr - bowl * sr;
    const db = across * sr + bowl * cr;
    out.set(
      (rC * cp + bx * lat) + tcx * fwd + ncx * db + bx * da,
      yC + tcy * fwd + ncy * db + by * da,
      (rC * sp + bz * lat) + tcz * fwd + ncz * db + bz * da,
    );
  };
  return paramSurface(surf, o.nu, o.nv, {
    thickness: 0,
    color: (u, v) => {
      if (o.center) {
        const g = o.green ?? 0.6;
        const tip = smooth(0.35, 1, v);
        return [
          lerp(0.62, 1, tip) * lerp(1, 0.78, g),
          lerp(0.9, 1, tip),
          lerp(0.18, 0.48, g * (1 - tip * 0.45)),
        ];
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

/**
 * 宽卵形菊叶。叶柄 + 一侧 2 个圆裂片和 1 个顶裂（全叶 5 个圆裂），裂口浅。
 * 主脉隆起，叶面沿中脉拱起、两侧微微下弯，不是挤出的平板。局部 +Y 为叶尖，+Z 为叶面。
 */
function leafGeo(len, wid, detail = 1) {
  const nu = Math.max(12, Math.round(18 * detail));
  const nv = Math.max(24, Math.round(40 * detail));
  const half = (v) => {
    const stem = 0.14;
    if (v <= stem) return lerp(0.04, 0.075, v / stem);
    const q = (v - stem) / (1 - stem);
    const ovate = Math.sin(Math.PI * Math.pow(q, 0.72));
    const centers = [0.2, 0.48, 0.76];
    const widths = [0.15, 0.15, 0.17];
    let bump = 0;
    for (let i = 0; i < 3; i++) {
      const d = (q - centers[i]) / widths[i];
      bump = Math.max(bump, Math.exp(-d * d));
    }
    return Math.max(0.05, 0.5 * ovate * (0.5 + 0.5 * bump));
  };
  return paramSurface((u, v, out) => {
    const s = u * 2 - 1;
    const hw = half(v) * wid;
    const x = s * hw;
    const y = v * len;
    const blade = smooth(0.12, 0.22, v);
    const arch = 0.95 * Math.sin(Math.PI * v);
    const cup = -0.34 * s * s * blade;
    const vein = 0.09 * Math.exp(-(s * s) / 0.012) * blade;
    out.set(x, y, (arch + cup + vein) * (0.35 + 0.65 * blade));
  }, nu, nv, {
    thickness: 0,
    color: (u) => {
      const s = u * 2 - 1;
      const vein = Math.exp(-(s * s) / 0.01);
      const k = 1 - 0.16 * vein;
      return [0.93 * k, k, 0.86 * k];
    },
  });
}

function eyeGeo() {
  const g = new THREE.SphereGeometry(0.22, 12, 8);
  g.scale(1, 0.55, 1);
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) c.set([0.72, 0.95, 0.28], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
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
 * bend > 0：瓣身向花轴收、末端上弯。内圈更陡，外圈出射更平，但整条瓣都是向外上弯的弧。
 * 长度和出射角仍有约 ±16% 的差。角度上只留很小的抖动，避免聚成束。
 * width 是匙面全宽，约为瓣长的 1/6.5。
 */
export function rayRecipe(f, random, tier, petalScale = 1, reach = 1) {
  const vary = (base, frac) => base * (1 + (random() - 0.5) * 2 * frac);
  const seg = SEG[tier] || SEG.high;
  const q = Math.min(1, Math.max(0, f));
  const len0 = lerp(4.9, 5.05, Math.pow(q, 0.8));
  const a00 = lerp(0.42, 1.14, Math.pow(q, 0.88));
  const bend = Math.max(0.035, vary(lerp(0.072, 0.05, q), 0.14));
  const len = Math.max(1.2, vary(len0, 0.16) * reach);
  return {
    phi: 0,
    r0: lerp(1.15, 0.95, q),
    y0: lerp(0.9, 0.22, q),
    a0: Math.min(1.42, Math.max(0.16, vary(a00, 0.18))),
    len,
    bend,
    curl: Math.max(0.1, vary(0.3, 0.12)),
    rad: 2.2,
    tube: Math.max(0.1, len * 0.02),
    width: len / 6.5,
    drift: (random() - 0.5) * 0.04,
    roll: (random() - 0.5) * 0.16,
    nu: seg.nu,
    nv: segCount(seg.nv, petalScale),
    center: false,
  };
}

function centerRecipe(ring, i, random, tier, petalScale) {
  const seg = SEG[tier] || SEG.high;
  return {
    phi: (i + 0.5) * (TAU / ring.n) + (random() - 0.5) * 0.08,
    r0: ring.r,
    y0: 4.9 + ring.r * 0.2,
    a0: ring.a0 + (random() - 0.5) * 0.06,
    len: ring.len,
    bend: ring.bend,
    curl: 0.34,
    rad: 0.7,
    tube: 0.07,
    width: ring.width,
    drift: 0,
    roll: (random() - 0.5) * 0.12,
    nu: Math.max(6, Math.round(seg.nu * 0.7)),
    nv: segCount(Math.max(6, Math.round(seg.nv * 0.55)), petalScale),
    center: true,
    green: ring.green,
  };
}

function buildSpider(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const layout = LAYOUT[tier] || LAYOUT.high;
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
    // 相邻两轮正好错开半个缝。单瓣只抖 ±8% 缝宽，从花心均匀散开，不聚成束。
    const phase = yaw0 + w * spacing * 0.5;
    for (let i = 0; i < rays; i++) {
      const fUse = Math.min(1, Math.max(0, f + (random() - 0.5) * 0.05));
      const o = rayRecipe(fUse, random, tier, ps, 1);
      o.phi = phase + ((i + 0.5) / rays) * TAU + (random() - 0.5) * spacing * 0.08;
      B.add(tubePetal(o), petalMat, H);
      if (f < 0.4) { inner++; innerLen += o.len; }
      else { outer++; outerLen += o.len; }
    }
  }
  let centers = 0;
  const rings = CENTER_RINGS[tier] || CENTER_RINGS.high;
  const ringYaw = yaw0 + spacing * 0.25;
  for (const ring of rings) {
    for (let i = 0; i < ring.n; i++) {
      const o = centerRecipe(ring, i, random, tier, ps);
      o.phi += ringYaw;
      B.add(tubePetal(o), centerMat, H);
      centers++;
    }
  }
  B.add(eyeGeo(), centerMat, matYawPitch(new THREE.Vector3(0, 5.05, 0), 0, 0, 0).premultiply(H));
  const leafCount = Math.max(3, Math.round(4 * ls));
  let leaves = 0;
  let leafMin = Infinity;
  let leafMax = 0;
  for (let i = 0; i < leafCount; i++) {
    const t = 0.62 + (0.28 * i) / Math.max(1, leafCount - 1);
    const p = stem.getPointAt(t);
    const len = 6.4 + 0.7 * (i % 2) + random() * 0.4;
    leafMin = Math.min(leafMin, len);
    leafMax = Math.max(leafMax, len);
    // 叶面朝向侧面镜头（+X），左右错开，能看到同一中绿色的圆裂叶面，而不是一条棱。
    const yaw = Math.PI / 2 + (i - (leafCount - 1) / 2) * 0.42;
    const pitch = 0.72;
    const roll = (i % 2 === 0 ? 0.18 : -0.18);
    B.add(
      leafGeo(len, len * 0.78, Math.max(ls, 0.75)),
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
    note: '单头黄蜘蛛菊切花，花径约 10–12 cm，侧面是半球穹顶。管状匙瓣横截面是弯槽，由瓣根向外上弯，瓣尖是圆匙，从花心均匀放射。明亮金黄，花心是一圈圈内抱的短匙瓣，正中带黄绿。茎直立，3–4 片同一中绿色的宽卵形叶，有主脉和 3–5 个圆裂片，叶面微弯。',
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

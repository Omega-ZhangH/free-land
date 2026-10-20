// 真 3D「黄蜘蛛菊」切花（圆管细瓣单头菊）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态（对照花市黄蜘蛛菊）：
// - 外圈是一根根圆管细瓣，宽约为长的 1/15（比上一版细一圈）。管背朝上，根部稍细，瓣尖是圆头。
//   瓣与瓣之间留缝，整体均匀放射。瓣长是最内轮的 2.5–3 倍。
// - 内三四轮是短、密、向上向内卷的小瓣，堆成圆丘。外轮是长瓣，向外、略向下打开。
//   瓣长和倾角沿一条平滑曲线过渡，轮与轮只差一小步。侧面高约为花径的 0.5–0.6。
// - 瓣根按黄金角 137.5° 螺旋排开，不整轮对齐。
// - 瓣面是明亮的柠檬金黄（约 #ffd21a）。管背有高光，管底更深。花心短瓣是一样亮的金黄到黄绿。
// - 茎顶是一颗小圆花托。花头贴在花托上。3–4 片同一中绿色的宽卵形叶：主脉、3–5 个圆裂片、叶面微弯。
// - 重做（PR #50）：瓣改为匙状（根部细管、前段摊成浅勺、半圆圆头并内弯）；内扣外垂连续过渡，高/径 0.6–0.7；花心黄绿圆丘直径约 1 cm；瓣长 ±10%、倾角 ±8° 抖动；茎顶平滑放大成倒锥花托，瓣根埋入。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5d8644, roughness: 0.72, vertexColors: true });
const receptacleMat = stemMat.clone();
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
  color: 0xe6de4e,
  roughness: 0.62,
  metalness: 0,
  vertexColors: true,
  side: THREE.DoubleSide,
});

// 轮数加到 12–14，总瓣数仍约 280。最外轮瓣数是最内轮的 1.5 倍，中间按轮序平滑加密。
const LAYOUT = {
  high: { whorls: 14, innerRays: 16, outerRays: 24 },
  medium: { whorls: 10, innerRays: 11, outerRays: 17 },
  low: { whorls: 8, innerRays: 8, outerRays: 12 },
};
/** 黄金角，瓣根绕茎一圈圈错开，不排成对齐的环。 */
export const GOLDEN_ANGLE = 137.5 * Math.PI / 180;
const SEG = {
  high: { nu: 12, nv: 16 },
  medium: { nu: 8, nv: 10 },
  low: { nu: 6, nv: 7 },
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
 * 圆管细瓣。管背朝上（俯视看到圆管和一道高光，不是开口的扁纸条），
 * 末端收成短圆头，不摊成匙，也不收成一抹尖。o.width 是管的外径。
 */
export function tubePetal(o) {
  const line = petalCenterline(o);
  const cp = Math.cos(o.phi);
  const sp = Math.sin(o.phi);
  const rootW = o.width || 0.6;
  const cap0 = 0.08;
  const surf = (u, gv, out) => {
    const vLine = Math.min(0.999, gv);
    const bx = -sp;
    const by = 0;
    const bz = cp;
    const lat = (o.drift || 0) * Math.sin(Math.PI * Math.min(vLine, 0.999));
    const [j0, j1, tv] = rowAt(line.w, Math.min(vLine, 0.999));
    const rC = lerp(line.r[j0], line.r[j1], tv);
    const yC = lerp(line.y[j0], line.y[j1], tv);
    const aC = lerp(line.a[j0], line.a[j1], tv);
    const caC = Math.cos(aC);
    const saC = Math.sin(aC);
    const tcx = saC * cp;
    const tcy = caC;
    const tcz = saC * sp;
    // 浅匙截面：根部保留细管，向前逐渐摊宽并形成向上开口的浅勺。
    const ncx = -caC * cp;
    const ncy = saC;
    const ncz = -caC * sp;
    const q = smooth(0, 1, vLine);
    const spread = smooth(0.38, 0.78, vLine);
    // 最后 15% 形成匙头圆弧：按半圆的 sqrt(1-t²) 收拢，保留圆钝匙尖。
    const tip = vLine > 0.85 ? Math.sqrt(Math.max(0, 1 - Math.pow((vLine - 0.85) / 0.15, 2))) : 1;
    const width = rootW * lerp(1, 2.18, spread) * tip;
    const edge = Math.sin(Math.PI * u);
    const across = (u - 0.5) * width;
    const tubeDepth = 0.82 * rootW * (1 - spread);
    const bowlDepth = rootW * (0.18 + 0.38 * spread) * edge * edge;
    const bowl = tubeDepth * edge + bowlDepth;
    const fwd = 0;
    const roll = (o.roll || 0) + (o.twist || 0) * vLine;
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
    color: (u, gv) => {
      const v = gv <= cap0 ? gv / cap0 : 1;
      const root = 1 - smooth(0.0, 0.16, v);
      const crown = Math.sin(Math.PI * u);
      const core = o.core || 0;
      // 管底比管背暗。花心短瓣保持和周围一样亮，只从金黄偏一点黄绿。
      let k = (0.78 + 0.22 * crown) * (1 - root * 0.02);
      if (core > 0) k = Math.max(k, 0.88 + 0.12 * Math.max(0, crown));
      k = Math.min(1, k);
      return [
        k * (1 - 0.08 * core),
        k,
        k * (1 + 0.35 * core),
      ];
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

/** 花心圆盘：俯视把花心封死，缝里是暗金，不透背景。 */
function capGeo(radius) {
  const nu = 20;
  const nv = 8;
  return paramSurface((u, v, out) => {
    const ang = u * TAU;
    const rr = Math.sqrt(v) * radius;
    const dome = 0.22 * (1 - v);
    out.set(Math.cos(ang) * rr, dome, Math.sin(ang) * rr);
  }, nu, nv, {
    thickness: 0,
    color: (_u, v) => {
      const k = lerp(0.94, 1, v);
      return [k, k, k];
    },
  });
}

/** 茎顶小圆花托，绿色，稍扁，花头贴在上面。 */
function receptacleGeo() {
  const pts = [];
  // 从茎顶的 0.22 半径无台阶放大，贯穿所有瓣根；顶部收成圆顶而非平截面。
  for (let i = 0; i <= 12; i++) pts.push(V3(0, -0.70 + 6.15 * i / 12, 0));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  return taperTube(curve, (t) => {
    if (t < 0.86) return lerp(0.22, 1.38, smooth(0, 1, t / 0.86));
    return 1.38 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.86) / 0.14, 2)));
  }, 24, 8, {
    color: (t) => [0.82 + 0.18 * t, 0.9 + 0.1 * t, 0.8 + 0.16 * t],
  });
}

function eyeGeo() {
  // 明显的黄绿色圆丘，直径约 1.1 cm。
  const g = new THREE.SphereGeometry(0.52, 16, 12);
  g.scale(1, 0.9, 1);
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) c.set([0.96, 1, 0.55], i * 3);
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

// 内端是 599b004 的内卷圆丘，外端是那一版的长瓣轻垂。中间不设台阶，按 q 平滑插值。
// 0.80 把整朵收进俯视和侧面镜头，高/径不变。
const FIT = 0.80;
const INNER = { a0: 0.32, bend: 0.045, curl: 1.45, rad: 1.40 * FIT, y0: 2.95 * FIT + 0.40, r0: 0.34 * FIT, len: 2.92 * FIT };
const OUTER = { a0: 1.94, bend: -0.038, curl: 0.28, rad: 1.28 * FIT, y0: 2.10 * FIT, r0: 0.28 * FIT, len: 7.45 * FIT };

/** 瓣长先在圆丘里保持短，再平滑拉到外轮。倾角用 q^0.75，比线性更早打开，肩部就不会和花心一样高。 */
function shapeAt(q) {
  const sLen = smooth(0.10, 0.84, q);
  const sAng = q ** 0.75;
  // 肩部的根再低一截。花心仍是最高点，侧影从圆丘连续落到外轮。
  const shoulder = Math.exp(-(((q - 0.55) / 0.16) ** 2));
  return {
    len: lerp(INNER.len, OUTER.len, sLen),
    a0: lerp(INNER.a0, OUTER.a0, sAng),
    bend: lerp(INNER.bend, OUTER.bend, sAng),
    curl: lerp(INNER.curl, OUTER.curl, sAng),
    rad: lerp(INNER.rad, OUTER.rad, sAng),
    y0: lerp(INNER.y0, OUTER.y0, sAng) - shoulder + 0.78 + 1.15 * (1 - q) + 0.28,
    r0: lerp(INNER.r0, OUTER.r0, sAng),
  };
}

/**
 * 放射瓣参数。f：0 最内轮 → 1 最外轮。
 * 花心短、向上向内卷。向外瓣长和倾角沿平滑曲线打开，最外轮末端轻垂。
 * 管径从内到外平滑变细，外圈约为瓣长的 1/15。
 */
export function rayRecipe(f, random, tier, petalScale = 1, reach = 1) {
  const vary = (base, frac) => base * (1 + (random() - 0.5) * 2 * frac);
  const seg = SEG[tier] || SEG.high;
  const q = Math.min(1, Math.max(0, f));
  const shape = shapeAt(q);
  const mound = q < 0.32;
  const lenFrac = q > 0.52 && q < 0.68 ? 0.16 : q < 0.2 ? 0.05 : 0.035;
  const len = Math.max(1.2, vary(shape.len, lenFrac) * reach);
  const a0Frac = q > 0.15 && q < 0.72 ? 0.09 : q < 0.12 ? 0.035 : 0.02;
  const kind = mound ? 'mound' : q < 0.78 ? 'bridge' : 'flat';
  return {
    phi: 0,
    r0: shape.r0,
    y0: shape.y0,
    a0: Math.min(2.20, Math.max(0.22, vary(shape.a0, a0Frac))),
    len,
    bend: shape.bend + (random() - 0.5) * (q < 0.7 ? 0.016 : 0.012),
    curl: shape.curl,
    rad: shape.rad,
    tube: Math.max(0.06, len * 0.02),
    width: len / (lerp(8.2, 11.5, q) / 0.7),
    drift: (random() - 0.5) * 0.04,
    roll: (random() - 0.5) * (mound ? 0.16 : 0.22),
    twist: (random() - 0.5) * 0.40,
    core: 1 - smooth(0.04, 0.36, q),
    nu: seg.nu,
    nv: segCount(mound ? seg.nv : Math.max(6, seg.nv - 4), petalScale),
    center: false,
    kind,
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
  // 茎管在花心以下收住，顶端埋进花头，侧看不会从穹顶穿出。
  const bury = 0.7;
  const endT = Math.max(0.55, 1 - bury / stemLen);
  const tubePts = [];
  for (let i = 0; i <= 10; i++) tubePts.push(stem.getPointAt((endT * i) / 10));
  const tube = new THREE.CatmullRomCurve3(tubePts, false, 'centripetal');
  B.add(
    taperTube(tube, (t) => 0.36 - 0.14 * t, Math.max(16, Math.round(28 * ps)), 7, {
      color: (t) => [0.82 + 0.18 * t, 0.9 + 0.1 * t, 0.8 + 0.16 * t],
    }),
    stemMat,
  );

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.48,
    metalness: 0,
    sheen: 0,
    clearcoat: 0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.02,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.08);
  addBacklight(petalMat, 0.12);

  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  let petals = 0;
  let inner = 0;
  let outer = 0;
  let innerLen = 0;
  let outerLen = 0;
  const lenJitters = [];
  const angJitters = [];
  const whorls = layout.whorls;
  let petalIndex = 0;
  for (let w = 0; w < whorls; w++) {
    const f = whorls <= 1 ? 0 : w / (whorls - 1);
    const nRays = Math.round(lerp(layout.innerRays, layout.outerRays, f));
    for (let i = 0; i < nRays; i++) {
      const o = rayRecipe(f, random, tier, ps, 1);
      const widthRatio = o.width / o.len;
      const recipeLen = o.len;
      const lenRatio = 0.9 + 0.2 * random();
      o.len *= lenRatio;
      lenJitters.push(lenRatio);
      o.width = o.len * widthRatio;
      if (f > 0.35 && f < 0.8) o.curl += (random() - 0.5) * 0.04;
      // 整朵按黄金角依次落子。同一轮里的瓣不再均分圆周，轮与轮也不会对齐成辐条。
      const angJitter = (random() * 2 - 1) * (8 * Math.PI / 180);
      o.a0 = Math.min(2.20, Math.max(0.22, o.a0 + angJitter));
      angJitters.push(angJitter * 180 / Math.PI);
      o.phi = petalIndex * GOLDEN_ANGLE + (random() - 0.5) * 0.04;
      petalIndex++;
      B.add(tubePetal(o), petalMat, H);
      petals++;
      if (w === 0) { inner++; innerLen += o.len; }
      else if (w === whorls - 1) { outer++; outerLen += o.len; }
    }
  }
  // 小圆花托跨过茎的可见顶端（花心以下约 0.7 cm），不再用方托。
  B.add(receptacleGeo(), receptacleMat, H);
  B.add(capGeo(0.54), petalMat, matYawPitch(new THREE.Vector3(0, 5.02, 0), 0, 0, 0).premultiply(H));
  B.add(eyeGeo(), centerMat, matYawPitch(new THREE.Vector3(0, 5.25, 0), 0, 0, 0).premultiply(H));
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
      petals,
      inner,
      outer,
      center: 1,
      whorls,
      leaves,
      leafMin,
      leafMax,
      innerLen: inner ? innerLen / inner : 0,
      outerLen: outer ? outerLen / outer : 0,
      lenJitter: { min: Math.min(...lenJitters), max: Math.max(...lenJitters) },
      angJitterDeg: { min: Math.min(...angJitters), max: Math.max(...angJitters) },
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
    colors: ['#ffd21a', '#ffe566', '#f5c800'],
    colorNames: ['柠檬金', '柠檬黄', '金黄'],
    note: '单头黄蜘蛛菊切花。内轮短瓣向上向内卷成亮黄绿圆丘，外轮长瓣向外轻垂，瓣长和倾角平滑过渡。瓣根按黄金角螺旋排开。侧面是连续圆拱，高约为花径的一半到六成。管径约瓣长的 1/15，末端是圆头。3–4 片同一中绿色的宽卵形叶。',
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

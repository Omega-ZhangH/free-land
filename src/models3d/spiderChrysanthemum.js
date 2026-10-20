// 真 3D「黄蜘蛛菊」切花（管状匙瓣单头菊）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态（对照花市黄蜘蛛菊）：
// - 最外两轮是扁弯匙：浅 U 槽、瓣根窄、中段最宽、尖端收到圆点，中线弯成弧。瓣长是最内轮的 2.5–3 倍。
// - 圆丘和外圈之间有过渡轮。侧面轮廓从圆丘顺滑落到下垂的外瓣。高约为花径的 0.45–0.55。
// - 瓣面是明亮的柠檬金黄（约 #ffd21a）。只有瓣缝和瓣下是暗黄。花心正中一点黄绿。
// - 茎直立。3–4 片同一中绿色的宽卵形叶：主脉、3–5 个圆裂片、叶面微弯。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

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
  color: 0xe6de4e,
  roughness: 0.62,
  metalness: 0,
  vertexColors: true,
  side: THREE.DoubleSide,
});

// 内轮按 rays，最外两轮约为 1.5 倍。高档在圆丘和外圈之间加两轮过渡。
const LAYOUT = {
  high: { rays: 36, whorls: 7, mound: 3 },
  medium: { rays: 24, whorls: 5, mound: 2 },
  low: { rays: 16, whorls: 4, mound: 1 },
};
const OUTER_RAY_MUL = 1.5;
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
 * 一枚管状匙瓣，直接写在花头局部坐标（花托中心为原点，+Y 为花轴）。
 * 横截面是一段圆弧：基部槽更深，接近细管；向瓣尖展开成匙，平面轮廓收到圆头，不是方切口。
 * 宽轴仍沿瓣的外法线，侧看是宽匙。o.width 是匙面全宽。
 * o: { phi, r0, y0, a0, len, bend, curl, rad, tube, width, nu, nv, drift, roll, center, green }
 */
export function tubePetal(o) {
  const line = petalCenterline(o);
  const cp = Math.cos(o.phi);
  const sp = Math.sin(o.phi);
  if (o.kind === 'flat' || o.kind === 'bridge' || o.kind === 'mound') return flatSpoon(o, line, cp, sp);
  const surf = (u, gv, out) => {
    // 网格的后一半用来画末端 25% 的圆匙，避免四分之一圆只有三四段、看起来像齐口。
    const v = gv <= 0.5 ? gv * 1.5 : 0.75 + (gv - 0.5) * 0.5;
    const bx = -sp;
    const by = 0;
    const bz = cp;
    // 末端约 25% 是封口圆匙：中线停住，平面收成半圆，尖端并成一点，不留管口。
    const capStart = 0.75;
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
    // 瓣身由细到宽。末端 25% 把深槽展成浅匙，再沿切线收成半圆并封口。
    const flare = smooth(0.0, 0.75, vUse);
    const tipW = o.width || 0.5;
    const spoonT = v <= capStart ? 0 : (v - capStart) / (1 - capStart);
    const chord = lerp(tipW * 0.42, tipW, flare);
    // 一进匙区就把深槽展成浅弧，避免末端还露着圆管断口。
    const opened = spoonT <= 0 ? 0 : smooth(0.0, 0.35, spoonT);
    const span = lerp(lerp(2.55, 2.05, flare), 0.9, opened);
    const rad = chord / (2 * Math.sin(span / 2));
    const rim = spoonT * Math.PI * 0.5;
    const shrink = Math.cos(rim);
    const ang = (u - 0.5) * span;
    const across = Math.sin(ang) * rad * shrink;
    // 槽心低于两侧，开口朝外法线（朝上 / 朝外）。匙尖并拢后不再看见管口。
    const bowl = (Math.cos(span / 2) - Math.cos(ang)) * rad * shrink;
    const fwd = Math.sin(rim) * tipW * 0.5;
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
    color: (u, gv) => moundColor(o, gv),
  });
}

function moundColor(o, gv) {
  const v = gv <= 0.5 ? gv * 1.5 : 0.75 + (gv - 0.5) * 0.5;
  if (o.center) {
    const g = o.green ?? 0.15;
    return [1 - 0.18 * g, 1, 0.12 + 0.35 * g];
  }
  // 亮面保持柠檬金。只在瓣基略压暗，不把色相拧向赭黄，也不沿槽心划一条黑线。
  const root = 1 - smooth(0.0, 0.16, v);
  const k = 1 - root * 0.18;
  return [k, k, k];
}

/**
 * 外圈扁弯匙。横截面是浅 U（宽约为厚的 3 倍以上），开口朝上。
 * 瓣根窄，中段最宽，尖端沿圆弧收到一个点。没有管口，也没有贴在末端的平圆盖。
 */
function flatSpoon(o, line, cp, sp) {
  const mound = o.kind === 'mound';
  const span = mound ? 2.2 : o.kind === 'bridge' ? 2.22 : 1.92;
  const surf = (u, gv, out) => {
    // 外瓣把多几行分给末端圆头，尖是短半圆，不是从中段拉出去的刺。
    const v = o.kind === 'flat'
      ? (gv <= 0.72 ? gv * (0.86 / 0.72) : 0.86 + (gv - 0.72) * (0.14 / 0.28))
      : gv;
    const bx = -sp;
    const by = 0;
    const bz = cp;
    const lat = (o.drift || 0) * Math.sin(Math.PI * Math.min(v, 0.999));
    const [j0, j1, tv] = rowAt(line.w, Math.min(v, 0.999));
    const rC = lerp(line.r[j0], line.r[j1], tv);
    const yC = lerp(line.y[j0], line.y[j1], tv);
    const aC = lerp(line.a[j0], line.a[j1], tv);
    const caC = Math.cos(aC);
    const saC = Math.sin(aC);
    const ncx = -caC * cp;
    const ncy = saC;
    const ncz = -caC * sp;
    const tipW = o.width || 0.5;
    const peak = o.kind === 'flat' ? 0.4 : 0.36;
    const nose = o.kind === 'flat' ? 0.86 : 0.62;
    let chord;
    if (v <= peak) chord = lerp(tipW * (o.kind === 'flat' ? 0.3 : 0.16), tipW, smooth(0.0, peak, v));
    else if (v <= nose) chord = o.kind === 'flat' ? tipW : tipW * lerp(1, 0.78, ((v - peak) / (nose - peak)) ** 2);
    else chord = tipW * (o.kind === 'flat' ? 1 : 0.78) * Math.sqrt(Math.max(0, 1 - ((v - nose) / (1 - nose)) ** 2));
    const rad = chord < 1e-4 ? 0 : chord / (2 * Math.sin(span / 2));
    const ang = (u - 0.5) * span;
    const across = Math.sin(ang) * rad;
    const bowl = (Math.cos(span / 2) - Math.cos(ang)) * rad;
    const roll = o.roll || 0;
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const da = across * cr - bowl * sr;
    const db = across * sr + bowl * cr;
    out.set(
      (rC * cp + bx * lat) + ncx * db + bx * da,
      yC + ncy * db + by * da,
      (rC * sp + bz * lat) + ncz * db + bz * da,
    );
  };
  return paramSurface(surf, o.nu, o.nv, {
    thickness: 0,
    color: (u, gv) => {
      if (mound) return moundColor(o, gv);
      const root = 1 - smooth(0.0, 0.16, gv);
      // 槽心只轻轻压一点，亮面仍是柠檬金。
      const groove = Math.cos((u - 0.5) * Math.PI);
      const k = (1 - root * 0.12) * (1 - groove * groove * 0.18);
      return [k, k, k];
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

/** 茎顶浅托。外瓣是薄片，托把茎端和花盘连上，侧看不会露出一角背景。 */
function collarGeo() {
  const nu = 20;
  const nv = 5;
  return paramSurface((u, v, out) => {
    const ang = u * TAU;
    const r = v < 0.45 ? lerp(0.24, 1.25, v / 0.45) : 1.25;
    const y = lerp(0.45, -2.55, v);
    out.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
  }, nu, nv, {
    thickness: 0,
    color: () => [1, 1, 1],
  });
}

function eyeGeo() {
  // 直径 0.62 cm。花径约 15.5 cm 时约占 4%，低于 5%。黄绿，被内卷瓣尖挡住内半。
  const g = new THREE.SphereGeometry(0.31, 12, 8);
  g.scale(1, 0.55, 1);
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) c.set([0.72, 0.92, 0.28], i * 3);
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
 * 外圈瓣长约为内圈的 2–3 倍，细长管匙向外伸。内圈 bend 大，瓣尾向花心合抱。
 * 长度有约 ±20% 的差，外轮廓参差；角度只小抖，避免聚成束。
 * 外圈匙宽约为瓣长的 1/7，从瓣根到瓣尖平滑变宽。内圈稍宽。
 * bend > 0 向花轴收，bend < 0 向外打开并下垂。长度和放射沿 690dac2，只把穹顶拉到高/径 0.45–0.55。
 */
export function rayRecipe(f, random, tier, petalScale = 1, reach = 1) {
  const vary = (base, frac) => base * (1 + (random() - 0.5) * 2 * frac);
  const seg = SEG[tier] || SEG.high;
  const q = Math.min(1, Math.max(0, f));
  // 内三轮（q<0.62）保持原来的圆丘。0.62–0.80 是过渡轮，再往外是扁弯匙。
  const mound = q < 0.62;
  const bridge = !mound && q < 0.80;
  const t = mound ? q / 0.62 : bridge ? (q - 0.62) / 0.18 : (q - 0.80) / 0.20;
  const len0 = mound
    ? lerp(2.88, 3.35, Math.pow(t, 0.85))
    : bridge
      ? lerp(4.15, 5.45, t)
      : lerp(7.12, 7.36, Math.pow(Math.max(t, 0), 0.75));
  const outerBand = !mound && !bridge;
  const uOut = Math.pow(Math.max(t, 0), 0.75);
  const a00 = mound
    ? lerp(0.48, 0.92, t)
    : bridge
      ? lerp(1.06, 1.18, t)
      : lerp(1.32, 1.4, uOut);
  const bend0 = mound
    ? lerp(0.2, 0.16, t)
    : bridge
      ? lerp(-0.24, -0.22, t)
      : lerp(0.01, -0.03, uOut);
  const len = Math.max(1.2, vary(len0, mound ? (t < 0.2 ? 0.05 : 0.15) : 0.05) * reach);
  const kind = mound ? 'mound' : bridge ? 'bridge' : 'flat';
  return {
    phi: 0,
    r0: mound ? lerp(0.48, 1.28, Math.pow(t, 0.85)) : bridge ? lerp(1.25, 1.22, t) : lerp(0.42, 0.2, uOut),
    // 外瓣根留在茎顶附近，花头才不会悬空；内卷匙从这儿抬起来，侧面才有高度。
    y0: mound ? lerp(2.5, 1.5, Math.pow(t, 0.8)) : bridge ? lerp(1.7, 0.9, t) : lerp(-0.45, -0.95, uOut),
    a0: Math.min(1.72, Math.max(0.35, vary(a00, mound && t < 0.2 ? 0.035 : 0.09))),
    len,
    bend: bend0 + (random() - 0.5) * (mound ? 0.016 : outerBand ? 0.02 : 0.09),
    curl: mound ? lerp(2.55, 1.85, t) : outerBand ? lerp(-0.05, -0.6, Math.pow(Math.max(t, 0), 0.75)) : 0,
    rad: mound ? lerp(0.72, 0.62, t) : outerBand ? 4 : 1.4,
    tube: Math.max(0.06, len * 0.02),
    width: len / (mound ? lerp(3.7, 4.4, t) : bridge ? lerp(5.2, 5.6, t) : lerp(6.0, 6.4, t)),
    drift: (random() - 0.5) * 0.03,
    roll: (random() - 0.5) * (mound ? 0.08 : bridge ? 0.5 : 0.72),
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
    roughness: 0.72,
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
  const whorls = layout.whorls;
  const rays = layout.rays;
  const moundN = layout.mound ?? Math.max(1, whorls - 2);
  const outerN = 2;
  const bridgeN = Math.max(0, whorls - moundN - outerN);
  const yaw0 = random() * TAU;
  const moundF = moundN <= 1 ? [0] : moundN === 2 ? [0, 0.5] : [0, 0.25, 0.5];
  for (let w = 0; w < whorls; w++) {
    let f;
    if (w < moundN) f = moundF[w];
    else if (w >= whorls - outerN) f = w === whorls - 1 ? 1 : 0.88;
    else {
      const k = w - moundN;
      f = lerp(0.66, 0.76, bridgeN === 1 ? 0.5 : k / (bridgeN - 1));
    }
    const outerWhorl = w >= whorls - outerN;
    const bridgeWhorl = w >= moundN && w < whorls - outerN;
    const nRays = outerWhorl
      ? Math.round(rays * OUTER_RAY_MUL)
      : bridgeWhorl
        ? Math.round(rays * 0.9)
        : rays;
    const spacing = TAU / nRays;
    const phase = yaw0 + w * spacing * 0.5;
    for (let i = 0; i < nRays; i++) {
      const o = rayRecipe(f, random, tier, ps, 1);
      const widthRatio = o.width / o.len;
      o.len *= 1 + (o.kind === 'mound' ? (f < 0.1 ? 0.03 : 0.08) : 0.04) * Math.sin((i + 0.37) * 2.15 + w * 1.3);
      o.width = o.len * widthRatio;
      o.phi = phase + ((i + 0.5) / nRays) * TAU + (random() - 0.5) * spacing * 0.06;
      B.add(tubePetal(o), petalMat, H);
      petals++;
      if (w === 0) { inner++; innerLen += o.len; }
      else if (w === whorls - 1) { outer++; outerLen += o.len; }
    }
  }
  const collarMat = petalMat.clone();
  collarMat.vertexColors = false;
  collarMat.side = THREE.DoubleSide;
  B.add(collarGeo(), collarMat, H);
  B.add(capGeo(0.18), petalMat, matYawPitch(new THREE.Vector3(0, 4.18, 0), 0, 0, 0).premultiply(H));
  B.add(eyeGeo(), centerMat, matYawPitch(new THREE.Vector3(0, 4.35, 0), 0, 0, 0).premultiply(H));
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
    note: '单头黄蜘蛛菊切花。侧面是圆顶，高约为花径的一半。外圈匙瓣约为内圈的两到三倍长，从瓣根到瓣尖由细到宽平滑展开，外圈宽约瓣长的 1/7，外两轮更密；内圈立起，外圈下垂。明亮柠檬金黄，茎收在花头里。3–4 片同一中绿色的宽卵形叶。',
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

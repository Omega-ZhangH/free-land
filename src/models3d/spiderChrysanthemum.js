// 真 3D「黄蜘蛛菊」切花（圆管细瓣单头菊）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态（对照花市黄蜘蛛菊）：
// - 外圈是一根根圆管细瓣，宽约为长的 1/15。管背朝上，根部稍细，瓣尖是圆头。
//   瓣与瓣之间留缝，整体均匀放射。
// - 每片瓣的尖落在半椭球面上（半径 R = 花径/2，高 H = 0.55R–0.6R），极角从顶点附近均匀排到赤道稍下。
//   瓣根都从半径约 1.5 cm 的花托半球长出。方向是根指向尖，中段微弯。侧影是一条连续圆拱。
// - 瓣面是明亮的柠檬金黄（约 #ffd21a）。管背有高光，管底更深。花心短瓣是一样亮的金黄到黄绿。
// - 茎顶是那颗小圆花托。花头贴在花托上。3–4 片同一中绿色的宽卵形叶：主脉、3–5 个圆裂片、叶面微弯。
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
 * 半椭球壳。瓣尖落在面上：极角 θ 从顶点附近排到赤道稍下 100°。
 * H/R 在 0.55–0.6，所以这层壳本身比半球扁，侧影是连续圆拱，不是平台加裙边。
 */
export const DOME = {
  R: 7.2,
  hOverR: 0.575,
  cup: 1.5,
  thetaMin: 10 * Math.PI / 180,
  thetaMax: 100 * Math.PI / 180,
};

export function domeTip(theta) {
  const H = DOME.R * DOME.hOverR;
  return { r: DOME.R * Math.sin(theta), y: H * Math.cos(theta) };
}

/** 瓣根在花托半球上。φ 比瓣尖极角更收，最外不超过 78°，根都留在上半球。 */
export function domeRoot(theta) {
  const phi = Math.min(theta * 0.70, 78 * Math.PI / 180);
  return {
    r: DOME.cup * Math.sin(phi),
    y: DOME.cup * Math.cos(phi),
    phi,
  };
}

function rotateAboutRoot(root, tip, spin) {
  const dr = tip.r - root.r;
  const dy = tip.y - root.y;
  const L = Math.hypot(dr, dy);
  const a = Math.atan2(dr, dy) + spin;
  return { r: root.r + Math.sin(a) * L, y: root.y + Math.cos(a) * L };
}

/** 中段弯向椭球面外侧，让弦的中点贴着壳，而不是弯进花心。 */
function bowPerp(p0r, p0y, p2r, p2y) {
  const dr = p2r - p0r;
  const dy = p2y - p0y;
  const L = Math.hypot(dr, dy) || 1e-6;
  const ax = -dy / L;
  const ay = dr / L;
  const H = DOME.R * DOME.hOverR;
  const mr = (p0r + p2r) / 2;
  const my = (p0y + p2y) / 2;
  const ell = (r, y) => (r / DOME.R) ** 2 + (y / H) ** 2;
  const sign = ell(mr + ax, my + ay) >= ell(mr - ax, my - ay) ? 1 : -1;
  return { x: ax * sign, y: ay * sign, L };
}

/**
 * 花瓣中线。根在花托半球上，尖在半椭球面上。方向是根指向尖，中段微弯。
 * a 是与花轴的夹角（0 向上，π/2 水平）。
 * @returns {{ r: Float32Array, y: Float32Array, a: Float32Array, t: Float32Array, w: Float32Array }}
 */
export function petalCenterline(o) {
  const M = 120;
  const R = new Float32Array(M + 1);
  const Y = new Float32Array(M + 1);
  const A = new Float32Array(M + 1);
  const T = new Float32Array(M + 1);
  const W = new Float32Array(M + 1);
  const p0r = o.r0;
  const p0y = o.y0;
  const p2r = o.rTip;
  const p2y = o.yTip;
  const perp = bowPerp(p0r, p0y, p2r, p2y);
  const bow = o.bend || 0;
  const p1r = (p0r + p2r) / 2 + perp.x * bow * perp.L;
  const p1y = (p0y + p2y) / 2 + perp.y * bow * perp.L;
  let prevR = p0r;
  let prevY = p0y;
  R[0] = p0r;
  Y[0] = p0y;
  for (let i = 0; i <= M; i++) {
    const t = i / M;
    const u = 1 - t;
    const r = u * u * p0r + 2 * u * t * p1r + t * t * p2r;
    const y = u * u * p0y + 2 * u * t * p1y + t * t * p2y;
    if (i > 0) {
      W[i] = W[i - 1] + Math.hypot(r - prevR, y - prevY);
      A[i] = Math.atan2(r - prevR, y - prevY);
    }
    R[i] = r;
    Y[i] = y;
    prevR = r;
    prevY = y;
  }
  A[0] = A[1];
  return { r: R, y: Y, a: A, t: T, w: W, len: W[M], curlLen: 0 };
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
  const tubeR = (o.width || 0.6) * 0.5;
  // 约 307°，缝留在管的下侧。
  const span = 5.35;
  const cap0 = 0.70;
  const thetaMax = 1.18;
  const surf = (u, gv, out) => {
    let vLine;
    let theta;
    if (gv <= cap0) {
      vLine = (gv / cap0) * 0.97;
      theta = 0;
    } else {
      vLine = 0.97;
      theta = ((gv - cap0) / (1 - cap0)) * thetaMax;
    }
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
    // 水平瓣的法线朝上。圆背沿法线鼓出，缝在下方。
    const ncx = -caC * cp;
    const ncy = saC;
    const ncz = -caC * sp;
    const rad = tubeR * lerp(0.78, 1, smooth(0, 0.32, Math.min(vLine, 0.999)));
    const ring = Math.cos(theta);
    const fwd = Math.sin(theta) * rad * 1.15;
    const ang = (u - 0.5) * span;
    const across = Math.sin(ang) * rad * ring;
    const bowl = (Math.cos(ang) - Math.cos(span / 2)) * rad * ring;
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
      const crown = Math.cos((u - 0.5) * Math.PI);
      const core = o.core || 0;
      // 管底比管背暗。花心短瓣保持和周围一样亮，只从金黄偏一点黄绿。
      let k = (0.50 + 0.50 * crown * crown) * (1 - root * 0.08);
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

/** 茎顶小圆花托：半径 1.5 cm 的上半球，瓣根就长在这层表面上。 */
function receptacleGeo() {
  const g = new THREE.SphereGeometry(DOME.cup, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) c.set([0.9, 1, 0.76], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function eyeGeo() {
  // 直径 0.62 cm。花径约 15.5 cm 时约占 4%，低于 5%。黄绿，被内卷瓣尖挡住内半。
  const g = new THREE.SphereGeometry(0.31, 12, 8);
  g.scale(1, 0.55, 1);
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

/**
 * 放射瓣参数。f：0 最内轮 → 1 最外轮，对应极角从 θMin 均匀排到 100°。
 * 瓣尖在半椭球面上，瓣根在花托半球上。长度和角度的随机只沿根→尖缩放或绕根转动，
 * random()=0.5 时端点正好在面上。管径仍约为瓣长的 1/15，内圈稍宽。
 */
export function rayRecipe(f, random, tier, petalScale = 1, reach = 1) {
  const vary = (base, frac) => base * (1 + (random() - 0.5) * 2 * frac);
  const seg = SEG[tier] || SEG.high;
  const q = Math.min(1, Math.max(0, f));
  // 0.40 / 0.80 跟均匀极角对齐：高档前三轮是圆丘（nv 更高），接着两轮过渡，最外两轮放平。
  const mound = q < 0.40;
  const bridge = !mound && q < 0.80;
  const t = mound ? q / 0.40 : bridge ? (q - 0.40) / 0.40 : (q - 0.80) / 0.20;
  const uOut = Math.pow(Math.max(t, 0), 0.75);
  const theta = lerp(DOME.thetaMin, DOME.thetaMax, q);
  // 中段角度参差大一些；外圈收着，侧影才贴得住椭球。
  const spinAmp = q > 0.45 && q < 0.72 ? 0.16 : 0.045;
  const spin = (random() - 0.5) * 2 * spinAmp;
  const lenFrac = q > 0.48 && q < 0.72 ? 0.16 : q < 0.18 ? 0.05 : 0.03;
  const scale = Math.max(0.72, vary(1, lenFrac)) * (reach || 1);
  const root = domeRoot(theta);
  // 外两轮允许在椭球面下方再垂，这里取 0：端点就在面上，侧面参考线能穿过瓣尖。
  const hang = 0;
  const spun = rotateAboutRoot(root, domeTip(theta), spin + hang);
  const tip = {
    r: root.r + (spun.r - root.r) * scale,
    y: root.y + (spun.y - root.y) * scale,
  };
  const bow = 0.055 + (random() - 0.5) * 0.04;
  const partial = { r0: root.r, y0: root.y, rTip: tip.r, yTip: tip.y, bend: bow };
  const line = petalCenterline(partial);
  const kind = mound ? 'mound' : bridge ? 'bridge' : 'flat';
  return {
    phi: 0,
    r0: root.r,
    y0: root.y,
    rTip: tip.r,
    yTip: tip.y,
    theta,
    a0: line.a[0],
    len: line.len,
    bend: bow,
    curl: 0,
    rad: 1,
    tube: Math.max(0.06, line.len * 0.02),
    width: line.len / ((mound ? lerp(8.2, 8.8, t) : bridge ? lerp(9.5, 10.3, t) : lerp(10.7, 11.5, uOut)) / 0.7),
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
  // 茎管收到花托中心以内，侧看不会从椭球顶穿出。
  const bury = 0.35;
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
  const whorls = layout.whorls;
  const rays = layout.rays;
  const moundN = layout.mound ?? Math.max(1, whorls - 2);
  const outerN = 2;
  const yaw0 = random() * TAU;
  for (let w = 0; w < whorls; w++) {
    // 极角按轮序均匀排开。射线数仍按轮序：最外两轮 1.5 倍，过渡轮 0.9 倍。
    const f = whorls <= 1 ? 0 : w / (whorls - 1);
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
      const phiJit = outerWhorl ? 0.045 : 0.10;
      o.phi = phase + ((i + 0.5) / nRays) * TAU + (random() - 0.5) * spacing * phiJit;
      B.add(tubePetal(o), petalMat, H);
      petals++;
      if (w === 0) { inner++; innerLen += o.len; }
      else if (w === whorls - 1) { outer++; outerLen += o.len; }
    }
  }
  const domeH = DOME.R * DOME.hOverR;
  const capY = domeH * Math.cos(DOME.thetaMin) - 0.36;
  B.add(receptacleGeo(), receptacleMat, H);
  B.add(capGeo(0.48), petalMat, matYawPitch(new THREE.Vector3(0, capY, 0), 0, 0, 0).premultiply(H));
  B.add(eyeGeo(), centerMat, matYawPitch(new THREE.Vector3(0, capY + 0.16, 0), 0, 0, 0).premultiply(H));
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
    dome: {
      R: DOME.R,
      H: DOME.R * DOME.hOverR,
      thetaMax: DOME.thetaMax,
      origin: V3(0, 0, 0).applyMatrix4(H),
      axis: new THREE.Vector3(0, 1, 0).transformDirection(H),
    },
    headR: DOME.R,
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
    note: '单头黄蜘蛛菊切花。瓣尖落在半椭球面上，高约为半径的六成，侧影是一条连续圆拱。外圈是圆管细瓣，宽约瓣长的 1/15，根部稍细，末端是圆头，瓣根从半径约 1.5 cm 的圆花托长出。花心短瓣是一样亮的金黄到黄绿。3–4 片同一中绿色的宽卵形叶。',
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
    dome: r.dome,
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

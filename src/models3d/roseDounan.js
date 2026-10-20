// 真 3D 斗南玫瑰（云南切花单头玫瑰，参照「卡罗拉」这类红色高心品种）。
// 本文件同时放两种单头切花玫瑰共用的建模函数（roseMarket.js 复用）：
//   花瓣在花轴柱坐标里直接生成（思路同 roseCut.js，但这里独立实现、不 import 它），
//   内层螺旋成锥形高心、中层直立成筒、外层 2 轮张开、上部外翻、瓣缘后卷成尖。
// 单位 cm，入口点为原点，+Y 向上；所有网格直接挂在根下（物理弯曲只认根下网格）。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const GOLDEN = (137.508 * Math.PI) / 180;

/* ---------------- 共享材质（不进 accent，换色不碰） ---------------- */
const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f6e38, roughness: 0.5, vertexColors: true });
const leafMat = applyOrganMaps(new THREE.MeshStandardMaterial({ color: 0x2c5428, roughness: 0.36, vertexColors: true }), 'leaf', 0.6);
const sepalMat = new THREE.MeshStandardMaterial({ color: 0x4d7238, roughness: 0.55, vertexColors: true });
const thornMat = new THREE.MeshStandardMaterial({ color: 0x7a4a34, roughness: 0.6 });
const stemShade = t => { const k = 0.84 + 0.16 * t; return [k, k, k * 0.95]; };
// 宽度方向采样向两侧边缘加密，轮廓更圆
const edgeWarp = u => 0.6 * (0.5 - 0.5 * Math.cos(Math.PI * u)) + 0.4 * u;

/** 每枝独立的花瓣材质（setPlantColor / setHeadColor 改它）。双色时 color 为白，颜色全在顶点色里 */
export function rosePetalMaterial(color, { bicolour = false, emissiveColor = color } = {}) {
  const c = new THREE.Color(bicolour ? 0xffffff : color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.5,
    sheen: 0.15,
    sheenRoughness: 0.5,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45),
    // setPlantColor 会把颜色写进 emissive，强度必须很低（否则红色发珊瑚色）
    emissive: new THREE.Color(emissiveColor),
    emissiveIntensity: 0.03,
  });
  m.userData.role = 'petal';
  m.userData.owned = true;
  applyOrganMaps(m, 'petal', 0.3);
  addBacklight(m, 0.3);
  return m;
}

/**
 * 一片花瓣，直接在花头局部柱坐标里生成（花托顶为原点，+Y 花轴）。
 * 中线：从 (baseR, baseY) 出发，按与花轴的夹角 alpha(v) 积分得到 (rho, y)：
 *   alpha(v) = A·(1−v)^1.4 + Bf·v^2.5 − C·v —— 瓣基先向外鼓（A），中段收拢成杯（−C），瓣端再外翻（Bf）；
 * 横向：半宽 halfW（cm）× 倒卵形轮廓，换成角度 th = phi ± halfW/rho（内层最多包住约 155°）。
 * roll：上部瓣缘向外后卷（外层「卷边尖瓣」）；reflex：瓣尖整体外翻下垂。
 */
function petalGeometry(p) {
  const { phi, k, len, halfW, A, Bf, C, roll, reflex, baseR, baseY, nu, nv, colorFn } = p;
  const S = 24;
  const rho = new Float32Array(S + 1), ys = new Float32Array(S + 1);
  rho[0] = baseR; ys[0] = baseY;
  for (let i = 1; i <= S; i++) {
    const v = (i - 0.5) / S;
    const a = A * Math.pow(1 - v, 1.4) + Bf * Math.pow(v, 2.5) - C * v;
    rho[i] = Math.max(0.04, rho[i - 1] + (Math.sin(a) * len) / S);
    ys[i] = ys[i - 1] + (Math.cos(a) * len) / S;
  }
  const at = (arr, v) => {
    const f = v * S, i = Math.min(S - 1, Math.floor(f)), t = f - i;
    return arr[i] * (1 - t) + arr[i + 1] * t;
  };
  const tipMix = smooth(0.4, 0.65, k); // 外层瓣端圆钝收窄；内层不收窄（保持包成锥的花心）
  return paramSurface((u, v, o) => {
    const s = 2 * edgeWarp(u) - 1, e = Math.abs(s);
    // 倒卵形：瓣基（爪）窄，约 62% 处最宽
    let shape = 0.24 + 0.76 * Math.pow(Math.sin((Math.PI / 2) * Math.min(1, v / 0.62)), 0.75);
    if (v > 0.7) {
      const q = (v - 0.7) / 0.3;
      shape *= 1 - tipMix + tipMix * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - q * q)));
    }
    const r0 = at(rho, v);
    let r = r0, y = at(ys, v);
    y -= 0.15 * e * e * len * v * v; // 上缘两侧略低 → 瓣端圆
    const tip = Math.max(0, (v - 0.5) / 0.5);
    r += roll * (0.55 * e * e * tip + 0.3 * e * e * e * tip * tip);
    y -= roll * (0.28 * e * e * tip + 0.12 * e * e * e * tip);
    r += reflex * tip * tip * 0.9;
    y -= reflex * tip * tip * 0.6;
    r -= (1 - k) * 0.08 * e * e * v; // 内层瓣缘略向内收，花心更紧
    const half = Math.min(1.35, (halfW * shape) / Math.max(0.3, r0));
    const th = phi + s * half;
    o.set(r * Math.cos(th), y, r * Math.sin(th));
  }, nu, nv, { thickness: 0.045, color: colorFn });
}

/** 单色：顶点色只做明暗（越内层越暗、瓣基略暗略暖、瓣缘略亮）；最低 0.5，深红不发黑 */
function solidShade(k) {
  const depth = 0.6 + 0.4 * Math.pow(k, 0.7);
  return (u, v, back) => {
    const e = Math.abs(2 * u - 1);
    const base = smooth(0, 0.3, v);
    let c = depth * (0.84 + 0.16 * base) + 0.07 * e * e * v;
    c = Math.min(1, Math.max(0.5, c));
    const warm = 1 - base; // 瓣基一点暖黄
    const rgb = [c, c * (1 - 0.03 * warm), c * (1 - 0.1 * warm)];
    return back ? rgb.map(x => Math.max(0.5, x * 0.88)) : rgb;
  };
}

/** 双色（奶白底 + 红色瓣缘，Double Delight 那样）：c1 = 瓣缘色，c2 = 底色（线性 RGB） */
function bicolourShade(k, c1, c2) {
  const depth = 0.84 + 0.16 * Math.pow(k, 0.7);
  const width = 0.7 + 0.6 * k; // 外层红边更宽
  return (u, v, back) => {
    const e = Math.abs(2 * u - 1);
    let t = smooth(0.25, 1, e) * (0.3 + 0.7 * v) + 0.9 * smooth(0.55, 1, v) * (0.4 + 0.6 * e);
    t = Math.min(1, t * width * (back ? 0.7 : 1));
    const shade = Math.min(1, depth * (0.86 + 0.14 * smooth(0, 0.3, v)));
    return [0, 1, 2].map(i => (c2[i] + (c1[i] - c2[i]) * t) * shade * (back ? 0.92 : 1));
  };
}

/** 萼片：细长披针形，从花托向外再反折向下；边缘带几处羽状小裂片（lobed=true） */
function sepalGeometry(phi, lobed, segScale) {
  const len = 2.8, S = 16;
  const rho = new Float32Array(S + 1), ys = new Float32Array(S + 1);
  rho[0] = 0.62; ys[0] = 0.95;
  for (let i = 1; i <= S; i++) {
    const a = 1.55 + 1.35 * Math.pow((i - 0.5) / S, 0.8); // 由水平外伸渐渐转向朝下
    rho[i] = rho[i - 1] + (Math.sin(a) * len) / S;
    ys[i] = ys[i - 1] + (Math.cos(a) * len) / S;
  }
  const at = (arr, v) => { const f = v * S, i = Math.min(S - 1, Math.floor(f)), t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
  return paramSurface((u, v, o) => {
    const s = 2 * u - 1;
    let w = 0.3 * Math.pow(Math.sin(Math.PI * Math.min(0.999, 0.08 + 0.92 * v)), 0.6) * (1 - 0.55 * v);
    if (lobed) w += 0.16 * (Math.exp(-((v - 0.35) ** 2) / 0.003) + Math.exp(-((v - 0.55) ** 2) / 0.003));
    const r = at(rho, v);
    const th = phi + (s * w) / Math.max(0.5, r);
    o.set(r * Math.cos(th), at(ys, v) + 0.04 * Math.abs(s), r * Math.sin(th));
  }, Math.max(3, Math.round(5 * segScale)), Math.max(6, Math.round(10 * segScale)), {
    thickness: 0.03,
    color: (u, v, back) => (back ? [0.72, 0.82, 0.62] : [0.6 + 0.2 * v, 0.72 + 0.12 * v, 0.5]),
  });
}

/** 小叶：卵形、细锯齿、沿中脉微对折、叶尖略垂；+Y 叶尖，+Z 叶面 */
function leafletGeometry(segScale) {
  const L = 3.4, W = 2.1;
  return paramSurface((u, v, o) => {
    const s = 2 * u - 1;
    let w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.82)), 0.72);
    w *= 1 - 0.07 * Math.pow(Math.abs(Math.sin(v * Math.PI * 9)), 2) * smooth(0.12, 0.3, v); // 锯齿
    const x = s * W * 0.5 * w;
    o.set(x, v * L, 0.2 * Math.abs(x) - 0.35 * v * v);
  }, Math.max(4, Math.round(7 * segScale)), Math.max(6, Math.round(10 * segScale)), {
    thickness: 0.03,
    color: (u, v, back) => (back ? [0.95, 1, 0.9] : [0.86 + 0.1 * v, 0.95, 0.84]),
  });
}

/** 奇数羽状复叶（5 小叶），叶柄基部一对小托叶。M：叶的姿态矩阵（局部 +Y 沿叶轴，+Z 朝上） */
function compoundLeaf(B, M, leaflet, scale) {
  const rachis = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, 2.6 * scale, 0.3), V3(0, 5.4 * scale, -0.2)]);
  B.add(taperTube(rachis, t => 0.075 - 0.03 * t, 10, 5), stemMat, M);
  const put = (t, side, sc) => {
    const q = rachis.getPointAt(t), tg = rachis.getTangentAt(t);
    const dir = side ? V3(side * 1.1, 0.9, 0).add(tg).normalize() : tg;
    B.add(leaflet, leafMat, M.clone().multiply(matAlong(q, dir, 0, sc * scale)));
  };
  put(1, 0, 1.05); // 顶小叶
  for (const [t, sc] of [[0.4, 0.8], [0.74, 0.92]]) { put(t, 1, sc); put(t, -1, sc); }
  // 托叶：叶柄基部两侧贴茎的小窄片
  for (const side of [1, -1]) B.add(leaflet, leafMat, M.clone().multiply(matAlong(V3(side * 0.12, 0.2, 0), V3(side * 0.3, 1, 0), 0, 0.22 * scale)));
  return 5;
}

/** 花头：花托 + 5 萼片 + 螺旋花瓣。H：花头姿态矩阵（花托底在原点，+Y 花轴） */
function roseHead(B, H, random, accent, opts, segScale) {
  const { petals, open, lenScale = 1, colorFn } = opts;
  const hip = new THREE.LatheGeometry(
    [[0.3, -0.3], [0.38, 0.1], [0.62, 0.5], [0.78, 0.95], [0.72, 1.15], [0.42, 1.3], [0, 1.33]].map(([x, y]) => new THREE.Vector2(x, y)),
    Math.max(10, Math.round(16 * segScale)),
  );
  B.add(hip, sepalMat, H);
  const sp0 = random() * 6.28;
  for (let j = 0; j < 5; j++) B.add(sepalGeometry(sp0 + (j * Math.PI * 2) / 5, j % 2 === 0 && j < 4, segScale), sepalMat, H);
  const top = new THREE.Matrix4().makeTranslation(0, 1.2, 0).premultiply(H);
  for (let i = 0; i < petals; i++) {
    const k = i / (petals - 1);
    const jit = () => (random() - 0.5);
    const lip = k > 0.15 && k < 0.6 ? 0.22 * Math.sin((Math.PI * (k - 0.15)) / 0.45) : 0; // 中层瓣口微微外卷
    const outerRoll = k > 0.6 ? ((k - 0.6) / 0.4) * (0.25 + 0.6 * open) : 0;
    B.add(petalGeometry({
      phi: i * GOLDEN + jit() * 0.06,
      k,
      len: (3.9 + 0.35 * k) * lenScale * (1 + jit() * 0.06),
      halfW: (1.1 + 1.2 * Math.pow(k, 0.9)) * lenScale,
      A: 0.15 + 0.95 * Math.pow(k, 1.4) * (0.7 + 0.5 * open) + jit() * 0.04, // 内层瓣基微鼓，外层瓣基外展
      Bf: (0.2 + 0.9 * open) * Math.pow(k, 3), // 外层瓣端外翻
      C: 0.2 * Math.pow(1 - k, 1.5) + 0.06, // 内层向花轴收拢成锥

      roll: Math.max(lip, outerRoll),
      reflex: k > 0.85 ? ((k - 0.85) / 0.15) * 0.4 * open : 0,
      baseR: 0.3 + 0.75 * k,
      baseY: 0.3 - 0.5 * k,
      nu: Math.max(5, Math.round((k > 0.5 ? 11 : 8) * segScale)),
      nv: Math.max(7, Math.round((k > 0.5 ? 14 : 12) * segScale)),
      colorFn: colorFn(k),
    }), accent, top);
  }
}

/**
 * 两种单头切花玫瑰共用：茎 + 刺 + 复叶 + 花头。
 * opts：{ petals, open（0–1 开放度）, lenScale, colorFn(k) → 顶点色函数, accent（花瓣材质） }
 * detail：modelDetail()（petalScale 花瓣细分、leafScale 复叶数量、castShadowSmall）；缺省 = 高档。
 */
export function buildFineRose(length, random, opts, detail) {
  const ps = detail?.petalScale ?? 1, ls = detail?.leafScale ?? 1;
  const B = new Builder();
  // 茎：直、略有起伏；顶端接花托。花托 1.3 cm + 花瓣高出约 4.4 cm → 最高点约 length + 2
  const stemL = Math.max(2, length - 3.5);
  const sway = (random() - 0.5) * 0.5, ph = random() * 6.28;
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(V3(Math.cos(ph) * sway * t * t, -0.4 + t * (stemL + 0.4), Math.sin(ph) * sway * t * t + 0.05 * Math.sin(t * 5)));
  }
  const stem = new THREE.CatmullRomCurve3(pts);
  B.add(taperTube(stem, t => 0.34 - 0.06 * t, Math.max(16, Math.round(36 * Math.min(1, stemL / 40 + 0.4))), 9, { color: stemShade }), stemMat);
  // 皮刺：斗南切花多已去刺，留 0–3 个红褐色钩刺（基部宽、尖端向下）
  let thorns = 0;
  const nThorn = Math.max(0, Math.min(3, Math.floor((stemL - 10) / 8)));
  const thornGeo = new THREE.ConeGeometry(0.17, 0.6, 6, 1);
  thornGeo.translate(0, 0.3, 0);
  for (let i = 0; i < nThorn; i++) {
    const t = Math.min(0.75, 4 / stemL + i * 0.22 + random() * 0.05);
    const p = stem.getPointAt(t), a = ph + i * 2.3 + random();
    const out = V3(Math.cos(a), 0, Math.sin(a));
    B.add(thornGeo, thornMat, matAlong(p.clone().addScaledVector(out, 0.28), out.clone().add(V3(0, -0.55, 0)).normalize(), 0, V3(1, 1, 0.6)));
    thorns++;
  }
  // 复叶：最上一片离花托约 9 cm，往下 6.5 cm 一片，黄金角互生；入口以上 3 cm 内不长叶
  const leaflet = leafletGeometry(Math.max(0.7, ls));
  let leaves = 0, leaflets = 0;
  const nLeaf = Math.max(1, Math.round(3 * ls));
  for (let i = 0; i < nLeaf; i++) {
    const y = stemL - 9 - i * 6.5;
    if (y < 3) break;
    const p = stem.getPointAt(Math.min(1, (y + 0.4) / (stemL + 0.4)));
    const scale = 0.95 - 0.06 * i;
    leaflets += compoundLeaf(B, matYawPitch(p, ph + 1 + i * 2.51, 0.85 + random() * 0.15), leaflet, scale);
    leaves++;
  }
  // 花头
  const top = stem.getPointAt(1), axis = stem.getTangentAt(1);
  const H = matAlong(top, axis, random() * 6.28);
  roseHead(B, H, random, opts.accent, opts, ps);
  return {
    B,
    head: top.clone().addScaledVector(axis, 3.6),
    headR: 3.8,
    stemR: 0.34,
    stemMat,
    accent: [opts.accent],
    smallMats: [leafMat, sepalMat, thornMat],
    stats: { petals: opts.petals, sepals: 5, leaves, leaflets, thorns },
  };
}

/** 把 buildFineRose 的结果打包成植株 Group（userData 结构同 roseCut.js 的 buildRoseCutPlant） */
export function packRose(r, type, detail, extra = {}) {
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat: r.stemMat,
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    ...extra,
  };
  if (detail?.castShadowSmall === false) {
    g.traverse(o => { if (o.isMesh && r.smallMats.includes(o.material)) o.castShadow = false; });
  }
  return g;
}

// 斗南玫瑰：高心、半开，约 40 瓣，花径约 7 cm
export const DOUNAN = { petals: 40, open: 0.6, lenScale: 1 };

export function buildRoseDounanPlant(type, length, seed, color, detail) {
  const c = color || '#9e1b2c';
  const accent = rosePetalMaterial(c);
  const r = buildFineRose(length || 32, rng((seed || 1) >>> 0), { ...DOUNAN, accent, colorFn: solidShade }, detail);
  return packRose(r, type, detail);
}
export { solidShade, bicolourShade };

// 真 3D 多头百合的公共建模（P1-11）：黄天霸 / Tabledance / 西伯利亚（单瓣、重瓣）共用。
// 一枝多头：开放花朝侧面 + 顶端花苞；花被片有厚度、宽而外翻，花喉略深、向外渐浅，无斑点；散生深绿披针形叶。
// 各品种只提供一个参数对象（见 lilyManissa.js / lilyTabledance.js / lilySiberia.js）。
// 单位厘米，入口在原点、+Y 朝上；换色只改开放花的花被片材质（accent）。
// 与随机数无关的几何（叶片、单瓣花被片、花苞花被片）按参数缓存：Builder.add 会 clone，共享安全。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, smooth, rng } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const mats = new Map();
const cached = (k, f) => mats.get(k) || (mats.set(k, f()), mats.get(k));
const std = (hex, rough) => cached('m' + hex + rough, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, vertexColors: true }));

const geoCache = new Map();
/** 按 key 缓存几何（只用于与 seed / 长度 / 颜色无关的几何） */
function cachedGeo(key, make) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}
export const lilyGeoCacheSize = () => geoCache.size;

function tepalMat(color, m) {
  const c = new THREE.Color(color);
  const opts = {
    color: c, vertexColors: true, roughness: m.roughness, sheen: m.sheen, sheenRoughness: m.sheenRoughness,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), m.sheenLerp), emissive: c.clone(), emissiveIntensity: m.emissiveIntensity,
  };
  if (m.specularIntensity !== undefined) opts.specularIntensity = m.specularIntensity;
  const mat = new THREE.MeshPhysicalMaterial(opts);
  // P1-2：花瓣贴图 + 法线 + 背光透射。自发光保持原值：降低会让黄天霸 #e8c20c 看起来发暗
  applyOrganMaps(mat, 'petal', 0.3);
  addBacklight(mat, 0.35);
  addPaleMix(mat);
  return mat;
}
const sub = (B, M) => ({ add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M) });
// P1-2：宽度方向的采样点向两侧边缘加密（同样的列数，轮廓更圆滑）。u ∈ [0,1] → [0,1]，两端不动。
const edgeWarp = u => 0.6 * (0.5 - 0.5 * Math.cos(Math.PI * u)) + 0.4 * u;

/**
 * 花被片：中线按 alpha(v) 积分；宽度方向切向展开（花苞时绕轴卷合），内凹 + 中脉沟 + 内轮波状边。厚 0.05 cm。
 * ruffle：边缘波浪（西伯利亚）；lemon：黄天霸的柠檬金配色（瓣身中性、蓝分量压低）。
 */
function tepal({ phi, len, hw, alpha, recurve, wrap, cup, inner, throat, ruffle = 0, lemon = false, pattern = '', segScale = 1, fine = !wrap }) {
  const S = 40, rho = new Float32Array(S + 1), ys = new Float32Array(S + 1), al = new Float32Array(S + 1);
  rho[0] = 0.55; ys[0] = 0.2;
  const A = v => alpha(v) + recurve * smooth(0.5, 1, v) * (0.6 + 0.4 * v);
  al[0] = A(0);
  for (let i = 1; i <= S; i++) {
    const a = A((i - 0.5) / S), ds = len / S;
    rho[i] = rho[i - 1] + Math.sin(a) * ds; ys[i] = ys[i - 1] + Math.cos(a) * ds; al[i] = A(i / S);
  }
  const at = (arr, v) => { const f = v * S, i = Math.min(S - 1, Math.floor(f)), t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
  const cp = Math.cos(phi), sp = Math.sin(phi);
  return paramSurface((u, v, o) => {
    const s = 2 * edgeWarp(u) - 1, e = Math.abs(s);
    const w = hw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.18 + 0.82 * Math.pow(v, 0.55))), 0.75) * (1 - 0.06 * v);
    const r = at(rho, v), y = at(ys, v), a = at(al, v);
    const nr = -Math.cos(a), ny = Math.sin(a);
    let off = cup * w * e * e;
    off -= (inner ? 0.14 : 0.08) * Math.exp(-(s * s) / 0.02) * Math.sin(Math.PI * v);
    if (inner) off += 0.1 * Math.pow(e, 4) * Math.sin(v * 20) * smooth(0.35, 0.85, v);
    if (ruffle && e > 0.6) off += ruffle * Math.sin((v * 6.2 + phi * 0.37) * Math.PI) * smooth(0.6, 0.9, e);
    const rr = r + nr * off, yy = y + ny * off;
    if (wrap) {
      const th = phi + s * w / Math.max(rr + 0.25, 0.3) * 0.95;
      o.set(rr * Math.cos(th), yy, rr * Math.sin(th));
    } else {
      const lat = s * w;
      o.set(rr * cp - sp * lat, yy, rr * sp + cp * lat);
    }
  // P1-2：开放花 10×18（fine）；花苞和重瓣最内轮（基本被挡住）保持 8×14；都随 detail.petalScale 缩放
  }, Math.max(4, Math.round((fine ? 10 : 8) * segScale)), Math.max(4, Math.round((fine ? 18 : 14) * segScale)), { thickness: 0.05, color: (u, v, back) => {
    // 花喉略浅、带一点乳绿；中段最深；尖端略淡
    const throatG = 1 - smooth(0.02, 0.4, v);
    const tipG = smooth(0.7, 1, v);
    const mid = 1.0;
    const lift = 1 + 0.1 * throatG - 0.06 * tipG;
    let c;
    if (lemon) {
      // 黄天霸：瓣身深金黄（蓝分量压低防发灰）；花喉更深的橙金（参考照片），不是乳绿
      const blade = mid * (1 - 0.06 * tipG);
      c = [blade, blade * (1 - 0.15 * throatG), blade * 0.5 * (1 - 0.4 * throatG)];
    } else {
      c = [
        (mid - throat[0] * throatG * 0.35) * lift,
        (mid - throat[1] * throatG * 0.15) * lift,
        (mid - throat[2] * throatG) * lift,
      ];
    }
    // P1-2：瓣基压暗模拟遮蔽；中脉一条略亮
    const ao = 0.82 + 0.18 * smooth(0, 0.35, v);
    const midrib = Math.abs(2 * edgeWarp(u) - 1) < 0.12 ? 1.04 : 1;
    c = c.map(x => x * ao * midrib);
    let pale = 0;
    const e = Math.abs(2 * edgeWarp(u) - 1);
    if (pattern === 'pinkOT') {
      // 粉色 OT（Tabledance 参考照）：瓣缘发白、中脉一带更深的粉、花喉浅白
      const band = (1 - smooth(0.12, 0.35, e)) * smooth(0.12, 0.3, v) * (1 - smooth(0.75, 0.95, v));
      c = c.map(x => x * (1 - 0.15 * band));
      pale = Math.max(0.45 * smooth(0.7, 1, e), 0.55 * (1 - smooth(0.05, 0.28, v)));
    }
    if (wrap) {
      // 花苞：基部绿，向尖端渐浅（参考照：淡绿白的棒状花苞）
      pale = 0.3 * smooth(0.45, 1, v);
    }
    // 顶点色编码见 petal-material.js paleColor / addPaleMix（>1 的部分表示提白）
    return paleColor(back ? c.map(x => x * 0.9) : c, pale);
  } });
}

function leafGeo(len, wid) {
  return cachedGeo(`leaf|${len}|${wid}`, () => paramSurface((u, v, o) => {
    const s = 2 * u - 1;
    const W = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.5)), 0.9);
    o.set(s * wid * 0.5 * 1.35 * W, v * len * (1 - 0.05 * v), 0.22 * wid * 0.5 * Math.abs(s) - 0.3 * len * v * v);
  }, 4, 10, { thickness: 0.04, color: (u, v, back) => back ? [0.8, 0.86, 0.74] : [0.88 + 0.12 * v, 0.95, 0.88] }));
}

/** 重瓣花（西伯利亚重瓣型）：三轮花被片，phi 随花的随机数偏转（不缓存）。 */
function doubleFlower(H, pm, gm, seed, segScale = 1) {
  const whorls = [
    { len: 10.5, hw: 3.6, alpha: v => 0.7 + 0.9 * v, recurve: 1.35, rot: 0, cup: 0.08 },
    { len: 8.5, hw: 3.2, alpha: v => 0.35 + 0.35 * v, recurve: 0.35, rot: Math.PI / 6, cup: 0.05 },
    { len: 6, hw: 2.6, alpha: v => 0.35 + 0.25 * v, recurve: 0.05, rot: Math.PI / 3, cup: 0.16 },
  ];
  whorls.forEach((w, q) => {
    for (let i = 0; i < 6; i++) {
      H.add(tepal({
        phi: w.rot + i * Math.PI / 3 + seed * 0.03 * (q + 1), len: w.len, hw: w.hw, alpha: w.alpha, recurve: w.recurve,
        wrap: 0, cup: q === 2 ? 0.22 : w.cup, inner: q === 2, throat: [0.02, 0.04, 0.12], ruffle: 0.15, segScale, fine: q !== 2,
      }), pm);
    }
  });
  H.add(new THREE.CylinderGeometry(0.3, 0.24, 0.8, 10), gm, new THREE.Matrix4().makeTranslation(0, 0.12, 0));
  H.add(new THREE.SphereGeometry(0.34, 10, 6), gm, new THREE.Matrix4().makeTranslation(0, 0.5, 0));
}

/** 一朵开放的单瓣花：花头坐标花轴 +Y。浅碗状大开（星状），非窄喇叭；内轮更宽，尖端后卷。 */
function singleFlower(H, pm, { fm, am, gm }, v, segScale = 1) {
  const len = 11.0;
  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 1;
    const geo = cachedGeo(`open|${v.ruffle}|${v.lemon}|${v.pattern || ''}|${segScale}|${i}`, () => tepal({
      phi: i * Math.PI / 3, len: len * (inner ? 1 : 0.95), hw: inner ? 4.5 : 3.7,
      // 早外展、中段近水平、尖端 recurve → 浅碗 OT，不是细长喇叭
      alpha: t => 0.78 + 0.72 * Math.pow(t, 0.6), recurve: inner ? 1.1 : 1.3, wrap: 0, cup: 0.08, inner,
      throat: [0.02, 0.04, 0.14], ruffle: v.ruffle, lemon: v.lemon, pattern: v.pattern, segScale,
    }));
    H.add(geo, pm);
  }
  H.add(new THREE.CylinderGeometry(0.38, 0.3, 1.1, 10), gm, new THREE.Matrix4().makeTranslation(0, 0.15, 0));
  const anther = new THREE.CapsuleGeometry(v.antherRadius || 0.22, v.antherLength || 1.45, 3, 6);
  const filamentLen = v.filamentLen || 1; // 花丝长度系数（品种参数）
  for (let i = 0; i < 6; i++) {
    const phi = i * Math.PI / 3 + Math.PI / 6;
    const pts = [];
    let rr = 0.35, yy = 0.35;
    for (let j = 0; j <= 6; j++) {
      const a = 0.55 + 0.7 * (j / 6); // 花丝随扁平花形外展
      pts.push(V3(rr * Math.cos(phi), yy, rr * Math.sin(phi)));
      rr += Math.sin(a) * len * 0.72 * filamentLen / 6; yy += Math.cos(a) * len * 0.55 * filamentLen / 6;
    }
    const fc = new THREE.CatmullRomCurve3(pts);
    H.add(taperTube(fc, t => 0.075 - 0.03 * t, 10, 5), fm);
    H.add(anther, am, matAlong(fc.getPointAt(1), V3(-Math.sin(phi), 0, Math.cos(phi))));
  }
  const pc = new THREE.CatmullRomCurve3([V3(0, 0.4, 0), V3(0.15, len * 0.28, 0.08), V3(0.55, len * 0.42, 0.2)]);
  H.add(taperTube(pc, t => 0.1 - 0.02 * t, 12, 6), fm);
  const tip = pc.getPointAt(1);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094;
    H.add(new THREE.SphereGeometry(0.2, 8, 6), gm, new THREE.Matrix4().makeTranslation(tip.x + Math.cos(a) * 0.16, tip.y + 0.05, tip.z + Math.sin(a) * 0.16));
  }
}

/** 花苞：6 枚花被片绕轴合成棒状（不随换色）。 */
function bud(H, bm, len, ruffle, lemon, segScale = 1) {
  for (let i = 0; i < 6; i++) {
    const geo = cachedGeo(`bud|${len}|${ruffle}|${lemon}|${segScale}|${i}`, () => tepal({
      phi: i * Math.PI / 3, len, hw: i % 2 ? 1.42 : 1.22, alpha: v => 0.1 + 0.14 * Math.sin(Math.PI * v) - 0.3 * v * v,
      recurve: 0, wrap: 1, cup: 0.08, inner: false, throat: [0.05, 0, 0.1], ruffle, lemon, segScale,
    }));
    H.add(geo, bm);
  }
}

/** 花梗：从茎上 p 出发，先斜向上，再转到 dir；返回曲线。 */
function pedicel(p, out, dir, len) {
  const a = p.clone().addScaledVector(V3(0, 1, 0), len * 0.35).addScaledVector(out, len * 0.25);
  const b = a.clone().addScaledVector(V3(0, 1, 0).lerp(dir, 0.5).normalize(), len * 0.35);
  const c = b.clone().addScaledVector(dir, len * 0.3);
  return new THREE.CatmullRomCurve3([p, a, b, c]);
}

/** 每枝开放花朵数（OPEN 的长度） */
export const OPEN_FLOWERS = 3;
const OPEN = [
  { t: 0.86, yaw: 0.4, plen: 11, up: 0.05 },
  { t: 0.9, yaw: 2.5, plen: 9.5, up: 0.12 },
  { t: 0.935, yaw: 4.4, plen: 8.5, up: 0.2 },
];

/**
 * 整枝。v 为品种参数：
 *   tepal: 花被片材质参数；colors: { fm, am, amRough, bm } 花丝 / 花药 / 花苞颜色；
 *   leaf: [长, 宽, 片数]；buds: [[yaw, 花梗长, 花苞长], …]；ruffle / budRuffle：波浪边；
 *   lemon：柠檬金配色；flowerSeed：每朵开放花多取一个随机数（西伯利亚）；double：重瓣。
 */
export function buildLily(L, r, color, v, detail) {
  // detail（PR #13 的 modelDetail() 结果，可缺省）：缺省 = 高档 = 今天的完整细节
  const ps = detail?.petalScale ?? 1; // 花被片两条边的段数系数
  const ls = detail?.leafScale ?? 1; // 散生叶片数系数
  const B = new Builder();
  const pm = tepalMat(color, v.tepal);
  const sm = std(0x4f6e2c, 0.55), gm = std(0x86a04a, 0.6);
  // P1-2：叶片、花苞用专属材质（加叶 / 花瓣贴图），不与花丝、花药等共用 std() 缓存
  const lm = cached('leaf-tex', () => applyOrganMaps(new THREE.MeshStandardMaterial({ color: 0x3b6a2c, roughness: 0.42, vertexColors: true }), 'leaf', 0.6));
  const bm = cached('bud-tex' + v.colors.bm, () => applyOrganMaps(new THREE.MeshStandardMaterial({ color: v.colors.bm, roughness: 0.5, vertexColors: true }), 'petal', 0.3));
  const fm = std(v.colors.fm, 0.5), am = std(v.colors.am, v.colors.amRough);
  // 主茎：几乎直立
  const sway = (r() - 0.5) * 1.2;
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V3(sway * t * t, -0.4 + t * (L + 0.4), (r() - 0.5) * 0.3 * t)); }
  const stem = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  B.add(taperTube(stem, t => 0.6 - 0.25 * t, 64, 9, { color: t => { const k = 0.85 + 0.15 * t; return [k, k, k * 0.95]; } }), sm);
  // 散生叶：按绝对间距（约 4.5 cm 一片）排在最低一朵开放花以下，到离底端 12% 为止。
  // 以前按茎长比例排，剪短的枝会把 20 多片叶挤成一团「莲座」；花序附近的叶较小，往下逐渐变大。
  const [leafLen, leafWid, nl] = v.leaf;
  const leaf = leafGeo(leafLen, leafWid);
  const maxLeaves = Math.round(nl * ls);
  for (let i = 0; i < maxLeaves; i++) {
    const dist = 3 + 4.5 * i;
    const t = OPEN[0].t - dist / (L + 0.4);
    if (t < 0.12) break;
    const p = stem.getPointAt(t);
    const s = 0.65 + 0.4 * Math.min(1, dist / 30);
    B.add(leaf, lm, matYawPitch(p, i * 2.4 + r() * 0.5, 0.5 + r() * 0.3, 0, s));
  }
  // 花序（总状）：3 朵开放花（朝侧面）+ 顶端直立花苞
  const top = stem.getPointAt(1);
  const heads = [];
  for (const f of OPEN) {
    const p = stem.getPointAt(f.t);
    const out = V3(Math.cos(f.yaw), 0, Math.sin(f.yaw));
    const dir = out.clone().multiplyScalar(Math.cos(f.up)).add(V3(0, Math.sin(f.up), 0)).normalize();
    const pc = pedicel(p, out, dir, f.plen);
    B.add(taperTube(pc, t => 0.22 - 0.06 * t, 14, 6), sm);
    B.add(leaf, lm, matYawPitch(p, f.yaw + 0.6, 0.6, 0, 0.55)); // 苞片状小叶
    const end = pc.getPointAt(1), tg = pc.getTangentAt(1);
    const H = sub(B, matAlong(end, tg, r() * 6.28));
    const seed = v.flowerSeed ? r() : 0;
    if (v.double) doubleFlower(H, pm, gm, seed, ps);
    else singleFlower(H, pm, { fm, am, gm }, v, ps);
    heads.push(end.clone().addScaledVector(tg, 5));
  }
  for (const [yaw, plen0, blen] of v.buds) {
    const plen = plen0 * 1.4; // 花梗加长：花苞立在开放花之上（参考照）
    const p = stem.getPointAt(0.97);
    const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const dir = V3(0, 1, 0).addScaledVector(out, 0.25).normalize();
    const pc = new THREE.CatmullRomCurve3([p, p.clone().add(V3(0, plen * 0.5, 0)).addScaledVector(out, plen * 0.3), p.clone().addScaledVector(dir, plen)]);
    B.add(taperTube(pc, t => 0.2 - 0.05 * t, 10, 6), sm);
    const end = pc.getPointAt(1), tg = pc.getTangentAt(1);
    bud(sub(B, matAlong(end, tg, r() * 6.28)), bm, blen, v.budRuffle || 0, !!v.lemon, ps);
  }
  B.add(taperTube(new THREE.CatmullRomCurve3([top, top.clone().add(V3(0, 1.5, 0))]), t => 0.35 - 0.2 * t, 2, 6), sm);
  // P1-1：逐朵记录花头点。单瓣花被片长 11 cm、浅碗状外展（中段近水平），花冠半径约 8 cm；
  // 重瓣外轮 10.5 cm 且后卷更多，取 7.5 cm。花心沿花梗切向外移 5 cm（与原来的花头点同口径）。
  const flowerR = v.double ? 7.5 : 8;
  const headPoints = heads.map(p => ({ p, r: flowerR }));
  // 花头点 = 最高的一朵开放花（不再取三朵平均：三朵朝向相隔约 120°，平均会落在主茎上）
  const highest = heads.reduce((a, b) => (b.y > a.y ? b : a));
  return {
    B, head: highest.clone(), headR: flowerR, headPoints, stemR: 0.6, stemMat: sm, accent: [pm],
    stats: { open: heads.length, buds: v.buds.length },
    smallMats: [lm],
  };
}

/** 品种字典 + 构建入口：返回 Group，userData 与其他花材同口径。 */
export function buildLilyPlant(defs, variantOf, type, length, seed, color, detail) {
  const def = defs[type];
  const res = buildLily(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], variantOf(type), detail);
  const g = res.B.build();
  // headPoints：[{ p: 花心（花枝局部坐标）, r: 花冠半径 }]。不叫 userData.heads：
  // flowers-next.js 与扫描花已用 heads 存花头节点（Object3D / 索引），语义不同。
  g.userData = {
    head: res.head, headR: res.headR, headPoints: res.headPoints, stemR: res.stemR, stemMat: res.stemMat,
    accent: res.accent, type, stats: res.stats, detailTier: detail?.tier || 'high',
  };
  // 低档：小叶 / 苞片不投阴影（仍接收阴影）。Builder 按材质合并，所以按材质判断。
  if (detail?.castShadowSmall === false) {
    g.traverse(o => {
      if (o.isMesh && res.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}

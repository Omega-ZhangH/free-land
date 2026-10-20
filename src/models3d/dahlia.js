// 真 3D 装饰型大丽花（Dahlia, informal decorative / 半仙人掌型，花市切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（作品原图 + Wikimedia Commons 切花图，参考图只留本地，不进仓库）：
// - v8（绒球型）：花头接近整球，直径约 11 cm、厚宽比约 0.91；约 120 枚舌状花按黄金角（137.5°）Vogel 螺旋
//   一直排到花托附近。每瓣是封底的卷勺：勺底封死、杯壁有厚度、纵向 4 段，瓣缘往里卷成圆润卷边，不外张；
//   勺口朝花心方向倾斜 50°（花心）→ 30°（外圈），正面主要看到勺背圆鼓的外壁和卷边。
//   最内 16 枚是紧挤的小封口杯（口径 0.4–0.7 cm），外圈 1.15 → 2.6 cm。花托按极角取近瓣背色挡缝；
//   杯里压暗约 30%、卷边提亮，花心到外圈两档明度渐变。花面正对模型正面，不点头。
// - 颜色：中心深、往外越来越浅——花心和内层瓣杏橙色，中层过渡，外层瓣桃粉；瓣基暖黄橙，瓣尖偏粉偏浅。
// - 花背一圈绿色反卷总苞片。
// - 茎粗（约 1.3 cm）、中空，花下一段长花梗；中下部两节对生一回羽状复叶，3–5 片卵形小叶，钝锯齿，深绿。
// - 高 / 中档在上节叶腋带一个绿色球形花苞。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.508°
const tri = (x) => 1 - Math.abs((((x % 1) + 1) % 1) * 2 - 1);

// 茎 / 叶 / 苞片材质按模块共享；花瓣每枝一份以便换色
const stemMat = new THREE.MeshStandardMaterial({ color: 0x5f8a4c, roughness: 0.6, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x31592d, roughness: 0.62, vertexColors: true, side: THREE.DoubleSide });
applyOrganMaps(leafMat, 'leaf', 0.45);
const bractMat = new THREE.MeshStandardMaterial({ color: 0x4f7a3c, roughness: 0.65, vertexColors: true });
const pithMat = new THREE.MeshStandardMaterial({ color: 0xd8dcc0, roughness: 0.9 });

/** 由局部 +Y（dir）和大致的 +Z（正面朝向 zHint）构造姿态矩阵 */
function basis(pos, dir, zHint, scale = 1) {
  const y = dir.clone().normalize();
  const z = zHint.clone().addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.scale(V3(scale, scale, scale));
  m.setPosition(pos);
  return m;
}

/* ---------------- 花瓣（v5：球型 / 装饰型的杯状管瓣） ---------------- */

/**
 * v8：一枚封底的卷勺（绒球大丽花的舌状花向内卷成的圆勺）：局部 +Y 为勺轴、勺口朝 +Y，+Z 指向花心一侧。
 * 勺底是 v=0 的极点（封死，无孔）；杯壁极角走到约 106°，瓣缘往里卷成圆润的卷边，不外张；
 * 朝花心一侧（+Z）的勺沿更低，勺口本身再斜向花心。单位杯：口径约 1、深约 0.9（按 W/L 缩放）。
 * thick>0 时出双层（有厚度）：外层（勺背）亮，内层（勺里）压暗约 30%，卷边提亮。
 */
function petalGeo(nu, nv, tint = [1, 1, 1], thick = 0) {
  const TMAX = 1.85;
  return paramSurface(
    (u, v, out) => {
      const a = u * TAU;
      const t = TMAX * v;
      const r = 0.5 * Math.sin(t);
      const side = Math.sin(a); // +1 = 朝花心一侧
      // 勺口斜：朝花心一侧的壁短一些
      const h = (1 - Math.cos(t)) * 0.62 * (1 - 0.22 * Math.max(0, side) * v);
      out.set(r * Math.cos(a), h, r * side);
    },
    nu,
    nv,
    {
      thickness: thick,
      color: (u, v, back) => {
        const rim = smooth(0.7, 1, v); // 卷边提亮
        const inside = back ? 0 : 1 - rim; // 正面（法线朝勺里）压暗
        const k = (1 - 0.3 * inside) * (0.9 + 0.1 * v) * (1 + 0.14 * rim);
        const warm = 1 - smooth(0, 0.7, v);
        return [k * tint[0], k * (0.95 + 0.06 * warm) * tint[1], k * (0.96 - 0.2 * warm) * tint[2]];
      },
    },
  );
}

// 中心深、往外越来越浅：花心 / 内层瓣推到杏橙色，中层过渡，外层保持所选桃粉
const APRICOT = new THREE.Color(0xe0702a);
const BANDS = 6;
function bandTints(color) {
  const base = new THREE.Color(color);
  const deep = [APRICOT.r / base.r, APRICOT.g / base.g, APRICOT.b / base.b].map((x) => Math.min(1, x));
  const out = [];
  for (let b = 0; b < BANDS; b++) {
    const k = smooth(0.12, 0.92, (b + 0.5) / BANDS); // 0 花心 → 1 外圈
    out.push(deep.map((d) => d + (1 - d) * k));
  }
  return { out, deep };
}

function addHead(B, mat, H, random, tier, color) {
  // v5：按黄金角 Vogel 螺旋把瓣基排在一个压扁的球冠上（半球形、有厚度）
  const N = tier === 'high' ? 120 : tier === 'medium' ? 100 : 92;
  const NC = 16; // 最内 2–3 圈：紧挤的小封口杯
  const TH1 = 0.24; // 小杯区的极角半径
  const nu = tier === 'high' ? 12 : tier === 'medium' ? 10 : 9; // 杯口 12 边（高）
  const nv = tier === 'low' ? 3 : 4; // v8：纵向恢复 4 段
  const thick = tier === 'low' ? 0 : 0.05; // v8：杯壁加厚
  const { out: tints, deep } = bandTints(color);
  // 花心整体再深一档
  // v7：花心 → 外圈约两档明度渐变（花心约 0.55，外圈 1.0）
  for (let b = 0; b < BANDS; b++) {
    const k = 0.55 + 0.45 * Math.pow(b / (BANDS - 1), 0.8);
    tints[b] = tints[b].map((x) => x * k);
  }
  const geos = tints.map((t) => petalGeo(nu, nv, t, thick));
  const Rs = 4.25; // 接近整球的花头半径
  const SQ = 0.94; // 轻微压扁，厚宽比约 0.9
  const cy = 1.7;
  const center = V3(0, cy, 0);
  const TH = 2.62; // 外圈瓣基极角约 150°，底部收拢包住花托
  let petals = 0;
  for (let i = 0; i < N; i++) {
    const f = (i + 0.6) / N; // 0 花心 → 1 最外圈
    const phi = i * GOLDEN + (random() - 0.5) * 0.03;
    const th = i < NC ? TH1 * Math.sqrt((i + 0.5) / NC) : TH1 + (TH - TH1) * Math.pow((i - NC + 0.5) / (N - NC), 0.82);
    const st = Math.sin(th), ct = Math.cos(th);
    const radial = V3(Math.cos(phi), 0, Math.sin(phi));
    const tang = V3(-Math.sin(phi), 0, Math.cos(phi));
    // 球面法线（压扁球按 1/SQ 校正）与沿球面朝外（远离花心）的切向
    const nrm = radial.clone().multiplyScalar(st).addScaledVector(V3(0, 1, 0), ct / SQ).normalize();
    const away = new THREE.Vector3().crossVectors(nrm, tang).normalize();
    // v8：勺口朝花心方向倾斜 50°（花心）→ 30°（外圈）
    const g = Math.min(1, th / 1.9);
    const beta = (50 - 20 * g - 15 * smooth(1.7, 2.4, th)) * (Math.PI / 180) * (i < NC ? 0.5 : 1); // 花背一圈再放平些，盖住花托
    const dir = nrm.clone().multiplyScalar(Math.cos(beta)).addScaledVector(away, -Math.sin(beta)).normalize();
    const inner = away.clone().multiplyScalar(-Math.cos(beta)).addScaledVector(nrm, -Math.sin(beta)).normalize();
    const W = (i < NC ? 0.4 + 0.3 * (i / (NC - 1)) : 1.15 + 1.45 * Math.pow(g, 0.9)) * (0.96 + random() * 0.08);
    const L = W * 0.95; // 杯深约等于口径
    const sink = i < NC ? 0.12 : 0.4 + 0.2 * g; // 瓣基深埋，底部收拢并挡住缝
    const base = V3(radial.x * st * Rs * (1 - sink / Rs), cy + ct * Rs * SQ - nrm.y * sink, radial.z * st * Rs * (1 - sink / Rs));
    // v7：色段按瓣基极角分（正面可见范围 0–90° 内走完两档明度），花心最深
    const bi = Math.min(BANDS - 1, Math.floor((th / 1.65) * (BANDS - 1) + 0.5));
    const M = basis(base, dir, inner, 1);
    M.multiply(new THREE.Matrix4().makeScale(W, L, W));
    B.add(geos[bi], mat, H.clone().multiply(M));
    petals++;
  }
  // 花托：压扁球，深色，藏在瓣下挡缝
  const core = new THREE.SphereGeometry(Rs - 0.25, tier === 'low' ? 12 : 18, tier === 'low' ? 8 : 12);
  core.scale(1, SQ, 1);
  const cc = new Float32Array(core.attributes.position.count * 3);
  for (let i = 0; i < core.attributes.position.count; i++) cc.set(deep.map((d) => d * 0.52), i * 3);
  // v8：花托外表面按所在极角取和瓣背相近的颜色，个别缝里不再露出深色
  for (let i = 0; i < core.attributes.position.count; i++) {
    const y = core.attributes.position.getY(i) / ((Rs - 0.25) * SQ);
    const bt = tints[Math.min(BANDS - 1, Math.floor((Math.acos(Math.max(-1, Math.min(1, y))) / 1.65) * (BANDS - 1) + 0.5))];
    cc.set(bt.map((x) => x * 0.8), i * 3);
  }
  core.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  B.add(core, mat, H.clone().multiply(new THREE.Matrix4().makeTranslation(0, cy, 0)));
  const up = V3(0, 1, 0);
  // 花头背面：8 枚绿色总苞片，反卷
  const bract = paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1;
      const w = 0.45 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.95));
      o.set(s * w, v * 1.3, -0.35 * v * v);
    },
    3,
    4,
    { thickness: 0.02 },
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.2;
    const radial = V3(Math.cos(a), 0, Math.sin(a));
    const dir = radial.clone().multiplyScalar(0.85).addScaledVector(up, -0.35).normalize();
    const tang = V3(-Math.sin(a), 0, Math.cos(a));
    const inner = new THREE.Vector3().crossVectors(tang, dir);
    B.add(bract, bractMat, H.clone().multiply(basis(V3(radial.x * 0.55, 0.25, radial.z * 0.55), dir, inner, 1.25)));
  }
  return { petals, center, R: 5.2 };
}

/* ---------------- 叶 ---------------- */

/** 卵形小叶：钝锯齿，V 形对折，叶尖下弯；局部 +Y 叶尖，+Z 正面 */
function leafletGeo(len, wid, nv) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const teeth = 7;
      const serr = 1 - 0.07 * Math.pow(tri(v * teeth), 1.5) * smooth(0.12, 0.3, v) * (1 - smooth(0.9, 1, v));
      const w = 0.5 * wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + v)), 0.75) * Math.pow(1 - v, 0.25) * serr;
      const x = s * w;
      const fold = Math.abs(s) * w * 0.35;
      const arch = -0.22 * len * v * v;
      out.set(x, v * len, fold + arch);
    },
    6,
    nv,
    {
      thickness: 0.03,
      color: (u, v, back) => {
        const mid = 1 - Math.abs(2 * u - 1);
        const vein = mid > 0.9 ? 1.18 : 1;
        const k = (0.85 + 0.1 * v) * vein * (back ? 1.25 : 1);
        return [k, k, k * 0.95];
      },
    },
  );
}

/** 一回羽状复叶：叶轴 + 侧生小叶 nPairs 对 + 顶小叶 */
function addCompoundLeaf(B, p, yaw, scale, nPairs, nv, random) {
  const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const up = V3(0, 1, 0);
  const rachis = new THREE.CatmullRomCurve3([
    p.clone(),
    p.clone().addScaledVector(out, 2.2 * scale).addScaledVector(up, 2.2 * scale),
    p.clone().addScaledVector(out, 5.5 * scale).addScaledVector(up, 2.6 * scale),
    p.clone().addScaledVector(out, 8.5 * scale).addScaledVector(up, 1.2 * scale),
  ]);
  B.add(taperTube(rachis, (t) => (0.16 - 0.1 * t) * scale, 12, 5), stemMat);
  const big = leafletGeo(4.6 * scale, 2.9 * scale, nv);
  const small = leafletGeo(3.6 * scale, 2.2 * scale, nv);
  let n = 0;
  // 顶小叶
  B.add(big, leafMat, basis(rachis.getPointAt(1), rachis.getTangentAt(1).add(V3(0, -0.15, 0)), up));
  n++;
  const ts = nPairs === 2 ? [0.42, 0.74] : [0.6];
  for (const t of ts) {
    const q = rachis.getPointAt(t);
    const tan = rachis.getTangentAt(t);
    const side = new THREE.Vector3().crossVectors(tan, up).normalize();
    for (const sgn of [1, -1]) {
      const dir = tan.clone().multiplyScalar(0.55).addScaledVector(side, sgn).add(V3(0, -0.12 - random() * 0.1, 0));
      B.add(t < 0.5 ? small : big, leafMat, basis(q, dir, up.clone().addScaledVector(side, sgn * 0.15)));
      n++;
    }
  }
  return n;
}

/* ---------------- 花苞 ---------------- */

function addBud(B, stem, t, yaw) {
  const p = stem.getPointAt(t);
  const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const up = V3(0, 1, 0);
  const ped = new THREE.CatmullRomCurve3([
    p.clone(),
    p.clone().addScaledVector(out, 2.4).addScaledVector(up, 3.5),
    p.clone().addScaledVector(out, 4.6).addScaledVector(up, 11),
  ]);
  B.add(taperTube(ped, (k) => 0.2 - 0.05 * k, 14, 6), stemMat);
  const end = ped.getPointAt(1);
  const dir = ped.getTangentAt(1);
  // 球形花苞 + 5 枚外总苞片（反卷）
  const bud = new THREE.SphereGeometry(1.1, 12, 9);
  bud.scale(1, 0.9, 1);
  const c = new Float32Array(bud.attributes.position.count * 3).fill(0.95);
  bud.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const M = matAlong(end, dir, yaw);
  B.add(bud, bractMat, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.75, 0)));
  const bract = paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1;
      const w = 0.32 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.95));
      const a = 0.5 + 1.4 * v; // 向外反卷
      o.set(s * w, 0.55 * Math.sin(a) * v + 0.1, 0.55 * (1 - Math.cos(a)) * v + 0.55);
    },
    3,
    4,
    { thickness: 0.02 },
  );
  for (let k = 0; k < 5; k++) {
    B.add(bract, bractMat, M.clone().multiply(new THREE.Matrix4().makeRotationY((k / 5) * TAU)));
  }
}

/* ---------------- 整枝 ---------------- */

function buildDahlia(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const B = new Builder();
  // 茎长：花头高约 4 cm，花顶约等于 length + 1
  const stemLen = Math.max(18, length - 3.2);
  const j = () => (random() - 0.5) * 0.6;
  const lean = random() * TAU;
  const stem = new THREE.CatmullRomCurve3(
    [
      V3(0, -0.4, 0),
      V3(j(), stemLen * 0.35, j()),
      V3(j(), stemLen * 0.7, j()),
      V3(Math.cos(lean) * 1.0, stemLen * 0.93, Math.sin(lean) * 1.0),
      V3(Math.cos(lean) * 1.9, stemLen, Math.sin(lean) * 1.9),
    ],
    false,
    'centripetal',
  );
  B.add(
    taperTube(stem, (t) => 0.68 - 0.12 * t - 0.04 * smooth(0.9, 1, t), Math.max(20, Math.round(36 * ps)), 10, {
      // 绿色，上段带紫晕
      color: (t) => [0.95 + 0.08 * smooth(0.6, 1, t), 0.95 - 0.12 * smooth(0.6, 1, t), 0.95],
    }),
    stemMat,
  );
  // 剪口空心：底端盖上贴一圈浅色髓腔
  const pith = new THREE.CircleGeometry(0.42, 10);
  pith.rotateX(Math.PI / 2);
  B.add(pith, pithMat, new THREE.Matrix4().makeTranslation(0, -0.42, 0));

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.6,
    side: THREE.DoubleSide,
    sheen: 0.25,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.3);
  addPaleMix(petalMat);

  // 节：茎中下部两节（约 1/3 与 1/2 处，花下留 15 cm 以上无叶花梗），节略膨大
  const tOfY = (y) => Math.min(0.999, Math.max(0, (y + 0.4) / (stemLen + 0.4)));
  const nodeYs = [stemLen * 0.3, stemLen * 0.52].filter((y) => y < stemLen - 14);
  if (nodeYs.length === 0) nodeYs.push(stemLen * 0.35);
  const knot = new THREE.SphereGeometry(0.8, 10, 6);
  knot.scale(1, 0.7, 1);
  const kc = new Float32Array(knot.attributes.position.count * 3).fill(0.9);
  knot.setAttribute('color', new THREE.BufferAttribute(kc, 3));
  const yaw0 = random() * TAU;
  const nPairs = tier === 'low' ? 1 : 2;
  const nv = tier === 'high' ? 9 : tier === 'medium' ? 8 : 6;
  let leaves = 0;
  let leaflets = 0;
  nodeYs.forEach((y, i) => {
    const p = stem.getPointAt(tOfY(y));
    B.add(knot, stemMat, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
    const sides = ls >= 0.75 ? [0, Math.PI] : [0];
    for (const side of sides) {
      const yaw = yaw0 + (i % 2) * (Math.PI / 2) + side + (random() - 0.5) * 0.25;
      leaflets += addCompoundLeaf(B, p, yaw, 1 - 0.18 * i, nPairs, nv, random);
      leaves++;
    }
  });

  let buds = 0;
  if (tier !== 'low') {
    const iNode = nodeYs.length - 1;
    addBud(B, stem, tOfY(nodeYs[iNode]) + 0.005, yaw0 + ((iNode % 2) * Math.PI) / 2 + Math.PI / 2);
    buds = 1;
  }

  // 花头：沿茎顶切线
  const top = stem.getPointAt(1);
  // 花面沿茎顶切线朝前，避免人为点头
  const tan = stem.getTangentAt(1);
  // 花面正对模型正面（+Z，略朝上，与正面机位一致）；绒球近整球，花颈从花背侧接茎
  const faceDir = V3(0, 0.25, 1).normalize();
  void tan;
  const H = matAlong(top, faceDir, random() * TAU);
  // 花颈：一小段收细的花托
  const neck = new THREE.CylinderGeometry(0.75, 0.52, 0.9, 10, 1);
  neck.translate(0, 0.2, 0);
  B.add(neck, stemMat, H);
  const head = addHead(B, petalMat, H, random, tier, color);

  return {
    B,
    head: head.center.clone().applyMatrix4(H),
    headR: head.R + 0.3,
    stemR: 0.68,
    accent: [petalMat],
    smallMats: [leafMat, bractMat],
    stats: { heads: 1, petals: head.petals, leaves, leaflets, buds, nodes: nodeYs.length },
  };
}

export const DAHLIA = {
  dahlia: {
    name: '装饰型大丽花',
    tag: '精细建模',
    en: 'Decorative dahlia · true 3D',
    cat: 'main',
    defLen: 50,
    colors: ['#f6a272', '#f2907a', '#f8bc94', '#ee8c9c'],
    colorNames: ['桃粉', '橙粉', '浅蜜桃', '粉'],
    note: '真 3D 装饰型大丽花（花市切花）：花头接近整球（直径约 10 cm），约 180 枚圆深杯状舌状花按黄金角螺旋一层层排到花托附近，从花心紧密的深色小杯到外圈较大的杯由小到大；花心与内层瓣杏橙色、往外渐变到外层桃粉；花背绿色总苞片；粗壮中空的长茎，中下部对生深绿羽状复叶。高 / 中画质带一个花苞。品种、花期、价格 待确认。',
  },
};

export function buildDahliaPlant(type, length, seed, color, detail) {
  const def = DAHLIA[type] || DAHLIA.dahlia;
  const r = buildDahlia(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat,
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    // 所有网格都直接挂在根上（物理弯曲只变形根下网格）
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

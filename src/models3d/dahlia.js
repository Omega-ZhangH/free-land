// 真 3D 装饰型大丽花（Dahlia, informal decorative / 半仙人掌型，花市切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（作品原图 + Wikimedia Commons 切花图，参考图只留本地，不进仓库）：
// - v11（绒球型）：花头接近整球，直径约 9.9 cm；140 枚舌状花按黄金角（137.5°）螺旋排布，瓣径按序号平滑 0.8 → 2.4 cm，
//   瓣基极角按累计瓣面积分配（√i 的面积加权推广），相邻瓣盖住内圈瓣根约 30%。每片是圆鼓的实心勺（鼓背 + 亮杯沿 +
//   深色凹口，口里压到 0.14–0.22 亮度）；勺口在花心 2–3 圈沿法线朝前（正面见整个圆口），往外连续转向花心，
//   外圈转到约 80°，只露越来越窄的月牙。高档杯沿 16 边。
// - v12（球形）：花头沿轴拉到 SQ 1.11、瓣排到 159°，侧面厚宽比 ≥ 0.95；瓣背是圆鼓的管背；杯沿是管半径 0.12 的圆滚边（口径约 0.4 瓣宽）；
//   杯口单独暗色材质（无自发光 / 绒面 / 背光，亮度约 0.1）；瓣大小 ±8%、角度抖动用固定种子 rng(12345)，外圈约 3 片前后错开，
//   花头整体偏斜约 2.5°。高档 140 枚 × 14 边、中档 110 枚。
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

/* ---------------- 花瓣（实心卷杯：外壳、亮杯沿、暗杯口） ---------------- */

/**
 * v10：一枚卷起来的小杯（实心外形）：局部 +Y 为杯轴，杯口在外端（+Y）正中、朝外；杯底封死。
 * 外形是圆鼓的短桶（宽 1、高约 1）；顶部一圈亮杯沿（比瓣背亮一档）往里卷，包着一个圆形、下凹的深色杯口，
 * 杯口宽约瓣宽 60%，口里压暗到约 0.4（≥50%）。
 */
function petalGeo(nu, nv, tint = [1, 1, 1], lipN = 3) {
  const seg = Math.max(8, nu);
  const rings = Math.max(3, nv);
  const body = { pos: [], col: [], idx: [] };
  const mouth = { pos: [], col: [], idx: [] };
  const push = (G, x, y, z, k) => { G.pos.push(x, y, z); G.col.push(tint[0] * k, tint[1] * k, tint[2] * k); };
  const ring = (G, r, y, k) => {
    const start = G.pos.length / 3;
    for (let s = 0; s < seg; s++) {
      const a = (TAU * s) / seg;
      push(G, r * Math.cos(a), y, r * Math.sin(a), k);
    }
    return start;
  };
  const strip = (G, r0, r1) => {
    for (let s = 0; s < seg; s++) {
      const n = (s + 1) % seg;
      G.idx.push(r0 + s, r0 + n, r1 + s, r0 + n, r1 + n, r1 + s);
    }
  };
  // 杯底极点（封死）
  push(body, 0, -0.5, 0, 0.8);
  // v12：杯身是圆鼓的管背（球面经线 0 → 0.7π），侧面看是一枚枚圆滚的小管子背面
  const rs = [];
  for (let j = 1; j <= rings; j++) {
    const t = 0.7 * Math.PI * (j / rings);
    rs.push(ring(body, 0.5 * Math.sin(t), -0.5 * Math.cos(t), 0.82 + 0.14 * (j / rings)));
  }
  for (let s = 0; s < seg; s++) body.idx.push(0, rs[0] + (s + 1) % seg, rs[0] + s);
  for (let j = 0; j + 1 < rs.length; j++) strip(body, rs[j], rs[j + 1]);
  // v12：杯沿是加厚的圆滚边（圆环截面，管半径 0.12，口径约 0.4 瓣宽），从杯背外侧卷过顶再卷进口里，任何角度都没有薄刃
  const rc = 0.31, yc = 0.33, rt = 0.12;
  let prev = rs[rs.length - 1];
  for (let k = 1; k <= lipN; k++) {
    const a = -Math.PI / 6 + (7 * Math.PI / 6) * (k / lipN);
    const r = ring(body, rc + rt * Math.cos(a), yc + rt * Math.sin(a), 1.02 + 0.1 * Math.sin(Math.max(0, a)));
    strip(body, prev, r);
    prev = r;
  }
  // 圆滚边内侧往下收一圈（仍属瓣身，略暗），口里交给单独的暗色杯口材质
  const in0 = ring(body, rc - rt * 0.9, yc - 0.06, 0.6);
  strip(body, prev, in0);
  const m0 = ring(mouth, rc - rt * 0.9, yc - 0.06, 1);
  const m1 = ring(mouth, 0.11, 0.14, 1);
  strip(mouth, m0, m1);
  const mc = mouth.pos.length / 3;
  push(mouth, 0, 0.1, 0, 1);
  for (let s = 0; s < seg; s++) mouth.idx.push(m1 + s, m1 + (s + 1) % seg, mc);
  const mk = (G, colors) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
    if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(G.col, 3));
    g.setIndex(G.idx);
    g.computeVertexNormals();
    return g;
  };
  return { body: mk(body, true), mouth: mk(mouth, false) };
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

function addHead(B, mat, mouthMat, H0, random, tier, color) {
  // 按黄金角 Vogel 螺旋排布，保持 140–160 枚短胖胶囊互相挤压。
  const N = tier === 'high' ? 140 : tier === 'medium' ? 110 : 90;
  const nu = tier === 'high' ? 14 : tier === 'medium' ? 12 : 8; // v12：高档 14 边（圆滚边多两圈，换回 140 枚）
  const nv = 3;
  const { out: tints, deep } = bandTints(color);
  // 花瓣形态抖动使用独立固定种子，避免随植株种子改变而改变花头结构。
  const shapeRng = rng(12345);
  // 花心整体再深一档
  // v7：花心 → 外圈约两档明度渐变（花心约 0.55，外圈 1.0）
  for (let b = 0; b < BANDS; b++) {
    const k = 0.55 + 0.45 * Math.pow(b / (BANDS - 1), 0.8);
    tints[b] = tints[b].map((x) => x * k);
  }
  const lipN = tier === 'low' ? 2 : 3;
  const geos = tints.map((t) => petalGeo(nu, nv, t, lipN));
  // v12：整朵花头按固定种子轻微偏斜约 2.5°，不做完美对称
  const tiltA = shapeRng() * TAU;
  const H = H0.clone().multiply(new THREE.Matrix4().makeRotationAxis(V3(Math.cos(tiltA), 0, Math.sin(tiltA)), 0.044));
  const Rs = tier === 'low' ? 4.08 : 4.03; // 低档 8 边瓣略小，花托半径补一点 // 花头外径约 9.7–9.9 cm
  const SQ = 1.11; // 花头保持近球形，侧面由一排排圆鼓瓣背填满
  const cy = 1.7;
  const center = V3(0, cy, 0);
  const TH = 2.78; // 外圈瓣基极角约 150°，底部收拢包住花托
  // v11：瓣径按序号平滑 0.8 → 2.4 cm；瓣基按「累计瓣面积」分配球冠面积（√i 的面积加权推广），
  // 小瓣在花心排得密、大瓣在外圈排得疏，相邻瓣始终互压约 30%
  const Ws = [];
  for (let i = 0; i < N; i++) Ws.push((0.8 + 1.6 * smooth(0, 1, (i + 0.5) / N)) * (0.92 + shapeRng() * 0.16));
  const cum = [];
  let acc = 0;
  for (let i = 0; i < N; i++) { cum.push(acc + 0.5 * Ws[i] * Ws[i]); acc += Ws[i] * Ws[i]; }
  const capTH = 1 - Math.cos(TH);
  let petals = 0;
  for (let i = 0; i < N; i++) {
    const phi = i * GOLDEN + (shapeRng() - 0.5) * 0.12;
    let th = Math.acos(1 - capTH * (cum[i] / acc));
    th += (shapeRng() - 0.5) * 0.06;
    // 外圈少数瓣前后错开 2–3 mm，打散整齐的瓶盖边缘。
    const outerOffset = i >= N - 12 && i % 4 === 0 ? (shapeRng() < 0.5 ? -1 : 1) * 0.055 : 0;
    th = Math.max(0.02, Math.min(TH, th + outerOffset / Rs));
    const st = Math.sin(th), ct = Math.cos(th);
    const radial = V3(Math.cos(phi), 0, Math.sin(phi));
    const tang = V3(-Math.sin(phi), 0, Math.cos(phi));
    const nrm = radial.clone().multiplyScalar(st).addScaledVector(V3(0, 1, 0), ct / SQ).normalize();
    const away = new THREE.Vector3().crossVectors(nrm, tang).normalize();
    const g = Math.min(1, th / TH);
    // 勺口方向：花心 2–3 圈沿球面法线朝前（正面看到整个圆口），往外连续转向花心（-away），
    // 外圈转到约 80°，只露出越来越窄的月牙
    const gam = (80 * smooth(0.06, 0.75, g)) * (Math.PI / 180);
    const dir = nrm.clone().multiplyScalar(Math.cos(gam)).addScaledVector(away, -Math.sin(gam)).normalize();
    const inner = away.clone();
    const W = Ws[i];
    const L = W * 0.9;
    const sink = 0.12 * W; // 瓣基只略埋进花托（随瓣径缩放，花心小杯不被埋掉）
    const base = V3(radial.x * st * Rs * (1 - sink / Rs), cy + ct * Rs * SQ - nrm.y * sink, radial.z * st * Rs * (1 - sink / Rs));
    // v7：色段按瓣基极角分（正面可见范围 0–90° 内走完两档明度），花心最深
    const bi = Math.min(BANDS - 1, Math.floor((th / 1.65) * (BANDS - 1) + 0.5));
    const M = basis(base, dir, inner, 1);
    // 局部 Z 是花瓣厚度方向；略加厚卷背，三档侧面都保持圆球比例。
    M.multiply(new THREE.Matrix4().makeScale(W, L, W * 1.1));
    const HM = H.clone().multiply(M);
    B.add(geos[bi].body, mat, HM);
    B.add(geos[bi].mouth, mouthMat, HM);
    petals++;
  }
  // 花托：压扁球，深色，藏在瓣下挡缝
  const core = new THREE.SphereGeometry(Rs - 0.25, tier === 'low' ? 12 : 10, tier === 'low' ? 8 : 12);
  core.scale(1, SQ, 1);
  const cc = new Float32Array(core.attributes.position.count * 3);
  for (let i = 0; i < core.attributes.position.count; i++) cc.set(deep.map((d) => d * 0.52), i * 3);
  // 花托恢复深色，作为瓣缝中的暗部。
  for (let i = 0; i < core.attributes.position.count; i++) {
    cc.set(deep.map((d) => d * 0.52), i * 3);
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
  return { petals, center, R: 4.9 };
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
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.015,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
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
  // v12：杯口单独一个暗色材质：无自发光 / 绒面 / 背光，偏玫红的深影，亮度约 0.1（< 25%），不偏棕
  const mouthMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x2c171c),
    roughness: 0.95,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  mouthMat.userData.role = 'petal-mouth';
  mouthMat.userData.owned = true;
  const head = addHead(B, petalMat, mouthMat, H, random, tier, color);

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
